-- Marawadekar Mall — pricing, cart quote, order placement, payments, status machine.
--
-- Design note: all money math lives in Postgres so it runs inside one transaction with row
-- locks (no overselling, no double-booked slots). The Edge Function `place-order` authenticates
-- the user and calls `place_order(...)` with the service role; customers cannot call it directly.
-- `quote_cart(...)` uses the same `_build_quote` so the bill a customer sees is exactly what the
-- server will charge. Clients only ever send variant ids + quantities, never prices.

-- ---------------------------------------------------------------------------
-- Errors: raise with detail = machine code, message = human text.
-- ---------------------------------------------------------------------------
create or replace function public._fail(p_code text, p_message text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = 'P0001', message = p_message, detail = p_code;
end;
$$;

-- ---------------------------------------------------------------------------
-- Delivery zone resolution
-- ---------------------------------------------------------------------------
create or replace function public.distance_km(lat1 double precision, lng1 double precision,
                                              lat2 double precision, lng2 double precision)
returns double precision
language sql
immutable
set search_path = ''
as $$
  select 6371 * 2 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)));
$$;

create or replace function public.resolve_zone(
  p_pincode text default null,
  p_lat double precision default null,
  p_lng double precision default null
)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  with s as (select store_lat, store_lng from public.app_settings where id)
  select z.id
  from public.delivery_zones z left join s on true
  where z.is_active and (
    (p_pincode is not null and trim(p_pincode) = any (z.pincodes))
    or (p_lat is not null and p_lng is not null and z.radius_km is not null
        and s.store_lat is not null
        and public.distance_km(s.store_lat, s.store_lng, p_lat, p_lng) <= z.radius_km)
  )
  order by (p_pincode is not null and trim(p_pincode) = any (z.pincodes)) desc, z.sort_order
  limit 1;
$$;

create or replace function public.check_serviceability(
  p_pincode text default null,
  p_lat double precision default null,
  p_lng double precision default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_zone public.delivery_zones;
  v_id uuid := public.resolve_zone(p_pincode, p_lat, p_lng);
begin
  if v_id is null then
    return jsonb_build_object('serviceable', false);
  end if;
  select * into v_zone from public.delivery_zones where id = v_id;
  return jsonb_build_object('serviceable', true, 'zone_id', v_zone.id, 'zone_name', v_zone.name);
end;
$$;

-- ---------------------------------------------------------------------------
-- Coupon validation
-- ---------------------------------------------------------------------------
create or replace function public._validate_coupon(
  p_user_id uuid,
  p_code text,
  p_subtotal integer
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c public.coupons;
  v_discount integer;
  v_used integer;
begin
  select * into c from public.coupons where code = upper(trim(p_code));
  if not found or not c.is_active then
    return jsonb_build_object('valid', false, 'code', upper(trim(p_code)),
      'message', 'This coupon code is not valid.');
  end if;
  if (c.valid_from is not null and now() < c.valid_from) or (c.valid_to is not null and now() > c.valid_to) then
    return jsonb_build_object('valid', false, 'code', c.code, 'message', 'This coupon has expired.');
  end if;
  if c.total_usage_limit is not null and c.used_count >= c.total_usage_limit then
    return jsonb_build_object('valid', false, 'code', c.code, 'message', 'This coupon is no longer available.');
  end if;
  if p_subtotal < c.min_order_paise then
    return jsonb_build_object('valid', false, 'code', c.code,
      'message', format('Add items worth ₹%s more to use this coupon.',
                        ceil((c.min_order_paise - p_subtotal) / 100.0)::int),
      'shortfall_paise', c.min_order_paise - p_subtotal);
  end if;
  if (c.first_order_only or c.per_user_limit is not null) and p_user_id is null then
    return jsonb_build_object('valid', false, 'code', c.code, 'message', 'Log in to use this coupon.');
  end if;
  if c.first_order_only and exists (
    select 1 from public.orders o
    where o.user_id = p_user_id and o.status not in ('cancelled', 'pending_payment')
  ) then
    return jsonb_build_object('valid', false, 'code', c.code, 'message', 'This coupon is for your first order only.');
  end if;
  if c.per_user_limit is not null then
    select count(*) into v_used from public.coupon_redemptions r
    where r.coupon_id = c.id and r.user_id = p_user_id;
    if v_used >= c.per_user_limit then
      return jsonb_build_object('valid', false, 'code', c.code, 'message', 'You have already used this coupon.');
    end if;
  end if;

  if c.type = 'percent' then
    v_discount := floor(p_subtotal * c.value / 100.0)::int;
    if c.max_discount_paise is not null then
      v_discount := least(v_discount, c.max_discount_paise);
    end if;
  else
    v_discount := c.value;
  end if;
  v_discount := least(v_discount, p_subtotal);

  return jsonb_build_object('valid', true, 'coupon_id', c.id, 'code', c.code,
    'discount_paise', v_discount, 'description', c.description,
    'message', format('You save ₹%s with %s', round(v_discount / 100.0, 2), c.code));
end;
$$;

-- ---------------------------------------------------------------------------
-- Quote builder. p_items = [{"variant_id": "...", "qty": 2}, ...]
-- ---------------------------------------------------------------------------
create or replace function public._build_quote(
  p_user_id uuid,
  p_items jsonb,
  p_coupon_code text,
  p_zone_id uuid,
  p_zone_known boolean
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s public.app_settings;
  z public.delivery_zones;
  v_lines jsonb := '[]'::jsonb;
  v_issues jsonb := '[]'::jsonb;
  v_subtotal integer := 0;
  v_mrp_total integer := 0;
  v_item_count integer := 0;
  v_coupon jsonb := null;
  v_discount integer := 0;
  v_delivery integer := 0;
  v_small integer := 0;
  v_packaging integer := 0;
  v_min_order integer;
  v_free_threshold integer;
  v_total integer;
  r record;
begin
  select * into s from public.app_settings where id;
  if p_zone_id is not null then
    select * into z from public.delivery_zones where id = p_zone_id and is_active;
  end if;

  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' then
    perform public._fail('BAD_ITEMS', 'Cart items are invalid.');
  end if;

  for r in
    with req as (
      select (e ->> 'variant_id')::uuid as variant_id, sum(greatest((e ->> 'qty')::int, 0))::int as qty
      from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) e
      where e ? 'variant_id'
      group by 1
    )
    select req.variant_id, req.qty,
           v.id is not null as found,
           v.label, v.mrp_paise, v.price_paise, v.stock_qty, v.manual_out_of_stock,
           coalesce(v.is_active and p.is_active, false) as active,
           p.id as product_id, p.name_en, p.slug, p.thumbnail_url, p.max_qty_per_order
    from req
    left join public.product_variants v on v.id = req.variant_id
    left join public.products p on p.id = v.product_id
    where req.qty > 0
  loop
    declare
      v_avail integer;
      v_qty integer;
      v_issue text := null;
    begin
      if not r.found or not r.active then
        v_issue := 'unavailable';
        v_qty := 0;
      else
        v_avail := case when r.manual_out_of_stock then 0 else r.stock_qty end;
        v_qty := least(r.qty, v_avail, r.max_qty_per_order);
        if v_avail = 0 then
          v_issue := 'out_of_stock';
        elsif r.qty > v_avail then
          v_issue := 'limited_stock';
        elsif r.qty > r.max_qty_per_order then
          v_issue := 'max_qty';
        end if;
      end if;

      if v_issue is not null then
        v_issues := v_issues || jsonb_build_object('variant_id', r.variant_id, 'issue', v_issue,
          'name', r.name_en, 'requested_qty', r.qty, 'allowed_qty', v_qty);
      end if;

      v_lines := v_lines || jsonb_build_object(
        'variant_id', r.variant_id,
        'product_id', r.product_id,
        'name', r.name_en,
        'slug', r.slug,
        'label', r.label,
        'image_url', r.thumbnail_url,
        'mrp_paise', r.mrp_paise,
        'price_paise', r.price_paise,
        'requested_qty', r.qty,
        'qty', v_qty,
        'max_qty', case when r.found and r.active
                        then least(r.max_qty_per_order,
                                   case when r.manual_out_of_stock then 0 else r.stock_qty end)
                        else 0 end,
        'issue', v_issue,
        'line_total_paise', coalesce(r.price_paise, 0) * v_qty);

      if v_qty > 0 then
        v_subtotal := v_subtotal + r.price_paise * v_qty;
        v_mrp_total := v_mrp_total + r.mrp_paise * v_qty;
        v_item_count := v_item_count + v_qty;
      end if;
    end;
  end loop;

  -- Coupon
  if nullif(trim(coalesce(p_coupon_code, '')), '') is not null then
    v_coupon := public._validate_coupon(p_user_id, p_coupon_code, v_subtotal);
    if (v_coupon ->> 'valid')::boolean then
      v_discount := (v_coupon ->> 'discount_paise')::int;
    end if;
  end if;

  -- Fees
  v_min_order := coalesce(z.min_order_paise, s.min_order_paise, 0);
  v_free_threshold := s.free_delivery_threshold_paise;
  if v_item_count > 0 then
    v_delivery := coalesce(z.fee_paise, s.delivery_fee_paise, 0);
    if v_free_threshold is not null and v_subtotal >= v_free_threshold then
      v_delivery := 0;
    end if;
    if s.small_cart_threshold_paise > 0 and v_subtotal < s.small_cart_threshold_paise then
      v_small := s.small_cart_fee_paise;
    end if;
    v_packaging := s.packaging_fee_paise;
  end if;

  v_total := greatest(v_subtotal - v_discount + v_delivery + v_small + v_packaging, 0);

  return jsonb_build_object(
    'lines', v_lines,
    'issues', v_issues,
    'item_count', v_item_count,
    'subtotal_paise', v_subtotal,
    'mrp_total_paise', v_mrp_total,
    'mrp_savings_paise', v_mrp_total - v_subtotal,
    'coupon', v_coupon,
    'discount_paise', v_discount,
    'delivery_fee_paise', v_delivery,
    'small_cart_fee_paise', v_small,
    'packaging_fee_paise', v_packaging,
    'total_paise', v_total,
    'total_savings_paise', (v_mrp_total - v_subtotal) + v_discount,
    'min_order_paise', v_min_order,
    'meets_min_order', v_subtotal >= v_min_order,
    'free_delivery_threshold_paise', v_free_threshold,
    'amount_to_free_delivery_paise',
      case when v_free_threshold is null then null else greatest(v_free_threshold - v_subtotal, 0) end,
    'zone', case
      when p_zone_id is not null and z.id is not null
        then jsonb_build_object('id', z.id, 'name', z.name, 'serviceable', true)
      when p_zone_known then jsonb_build_object('serviceable', false)
      else null end,
    'payment', jsonb_build_object(
      'online', s.online_payment_enabled,
      'cod', s.cod_enabled and (s.cod_max_order_paise is null or v_total <= s.cod_max_order_paise),
      'cod_max_order_paise', s.cod_max_order_paise),
    'can_checkout', v_item_count > 0
                    and v_subtotal >= v_min_order
                    and jsonb_array_length(v_issues) = 0
  );
end;
$$;

-- Public: the cart screen calls this (works for guests too; prices always come from the DB).
create or replace function public.quote_cart(
  p_items jsonb,
  p_coupon_code text default null,
  p_address_id uuid default null,
  p_pincode text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_zone uuid := null;
  v_known boolean := false;
  a public.addresses;
begin
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) > 100 then
    perform public._fail('TOO_MANY_ITEMS', 'Too many items in cart.');
  end if;
  if p_address_id is not null and v_uid is not null then
    select * into a from public.addresses where id = p_address_id and user_id = v_uid;
    if found then
      v_zone := coalesce(public.resolve_zone(a.pincode, a.lat, a.lng), null);
      v_known := true;
    end if;
  elsif p_pincode is not null then
    v_zone := public.resolve_zone(p_pincode, null, null);
    v_known := true;
  end if;
  return public._build_quote(v_uid, p_items, p_coupon_code, v_zone, v_known);
end;
$$;

-- ---------------------------------------------------------------------------
-- Place order (service role only — called by the `place-order` Edge Function)
-- ---------------------------------------------------------------------------
create or replace function public.place_order(
  p_user_id uuid,
  p_items jsonb,
  p_address_id uuid,
  p_delivery_type public.delivery_type,
  p_slot_id uuid,
  p_payment_method public.payment_method,
  p_coupon_code text default null,
  p_notes text default null,
  p_platform text default 'web'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.app_settings;
  prof public.profiles;
  a public.addresses;
  slot public.delivery_slots;
  v_zone uuid;
  v_quote jsonb;
  v_status jsonb;
  v_order public.orders;
  v_slot_label text := null;
  v_line jsonb;
  v_coupon_id uuid := null;
  v_recent integer;
begin
  select * into s from public.app_settings where id;
  select * into prof from public.profiles where id = p_user_id;
  if not found then
    perform public._fail('NO_PROFILE', 'Please log in again.');
  end if;
  if prof.is_blocked then
    perform public._fail('BLOCKED', 'Your account cannot place orders. Please contact the store.');
  end if;

  -- Rate limit: max 3 order attempts per minute per user.
  select count(*) into v_recent from public.orders
  where user_id = p_user_id and created_at > now() - interval '1 minute';
  if v_recent >= 3 then
    perform public._fail('RATE_LIMITED', 'Too many attempts. Please wait a minute and try again.');
  end if;

  if s.maintenance_mode then
    perform public._fail('MAINTENANCE', coalesce(nullif(s.maintenance_message, ''), 'We are under maintenance.'));
  end if;

  -- Address + zone
  select * into a from public.addresses where id = p_address_id and user_id = p_user_id;
  if not found then
    perform public._fail('BAD_ADDRESS', 'Please choose a delivery address.');
  end if;
  v_zone := public.resolve_zone(a.pincode, a.lat, a.lng);
  if v_zone is null then
    perform public._fail('NOT_SERVICEABLE', 'Sorry, we do not deliver to this address yet.');
  end if;

  -- Timing: ASAP needs the store open; slots need capacity and to be before cut-off.
  if p_delivery_type = 'asap' then
    v_status := public.store_status();
    if not s.asap_enabled then
      perform public._fail('ASAP_DISABLED', 'Please choose a delivery slot.');
    end if;
    if not (v_status ->> 'is_open')::boolean then
      perform public._fail('STORE_CLOSED', 'The store is closed right now. Please choose a delivery slot.');
    end if;
  else
    if not s.slot_mode then
      perform public._fail('SLOTS_DISABLED', 'Slot delivery is not available.');
    end if;
    select * into slot from public.delivery_slots where id = p_slot_id for update;
    if not found or not exists (select 1 from public.available_slots(7) av where av.id = p_slot_id) then
      perform public._fail('BAD_SLOT', 'That delivery slot is no longer available. Please pick another.');
    end if;
    if slot.booked_count >= slot.capacity then
      perform public._fail('SLOT_FULL', 'That delivery slot just filled up. Please pick another.');
    end if;
    v_slot_label := to_char(slot.slot_date, 'Dy DD Mon') || ', ' || slot.label;
  end if;

  -- Lock the variants being bought so concurrent orders can't oversell.
  perform 1 from public.product_variants
  where id in (select (e ->> 'variant_id')::uuid from jsonb_array_elements(p_items) e)
  order by id
  for update;

  v_quote := public._build_quote(p_user_id, p_items, p_coupon_code, v_zone, true);

  if (v_quote ->> 'item_count')::int = 0 then
    perform public._fail('EMPTY_CART', 'Your cart is empty.');
  end if;
  if jsonb_array_length(v_quote -> 'issues') > 0 then
    perform public._fail('CART_CHANGED', 'Some items in your cart changed (price or stock). Please review your cart.');
  end if;
  if not (v_quote ->> 'meets_min_order')::boolean then
    perform public._fail('MIN_ORDER', format('Minimum order is ₹%s.', ceil((v_quote ->> 'min_order_paise')::int / 100.0)::int));
  end if;
  if nullif(trim(coalesce(p_coupon_code, '')), '') is not null then
    if not coalesce((v_quote -> 'coupon' ->> 'valid')::boolean, false) then
      perform public._fail('BAD_COUPON', coalesce(v_quote -> 'coupon' ->> 'message', 'Coupon is not valid.'));
    end if;
    v_coupon_id := (v_quote -> 'coupon' ->> 'coupon_id')::uuid;
  end if;

  if p_payment_method = 'online' and not s.online_payment_enabled then
    perform public._fail('ONLINE_DISABLED', 'Online payment is not available right now.');
  end if;
  if p_payment_method = 'cod' and not coalesce((v_quote -> 'payment' ->> 'cod')::boolean, false) then
    perform public._fail('COD_DISABLED', 'Cash on delivery is not available for this order.');
  end if;

  insert into public.orders (
    user_id, customer_name, customer_phone, address, zone_id, delivery_type, slot_id, slot_label,
    status, payment_method, payment_status,
    subtotal_paise, mrp_total_paise, discount_paise, delivery_fee_paise, small_cart_fee_paise,
    packaging_fee_paise, total_paise, coupon_id, coupon_code, notes, platform, stock_reserved, placed_at
  ) values (
    p_user_id, coalesce(a.name, prof.full_name, ''), coalesce(a.phone, prof.phone, ''),
    jsonb_build_object('label', a.label, 'name', a.name, 'phone', a.phone, 'line1', a.line1,
      'line2', a.line2, 'landmark', a.landmark, 'area', a.area, 'pincode', a.pincode,
      'lat', a.lat, 'lng', a.lng),
    v_zone, p_delivery_type, case when p_delivery_type = 'slot' then p_slot_id end, v_slot_label,
    case when p_payment_method = 'cod' then 'placed' else 'pending_payment' end::public.order_status,
    p_payment_method,
    case when p_payment_method = 'cod' then 'cod_pending' else 'pending' end::public.payment_status,
    (v_quote ->> 'subtotal_paise')::int, (v_quote ->> 'mrp_total_paise')::int,
    (v_quote ->> 'discount_paise')::int, (v_quote ->> 'delivery_fee_paise')::int,
    (v_quote ->> 'small_cart_fee_paise')::int, (v_quote ->> 'packaging_fee_paise')::int,
    (v_quote ->> 'total_paise')::int,
    v_coupon_id, case when v_coupon_id is not null then v_quote -> 'coupon' ->> 'code' end,
    nullif(left(trim(coalesce(p_notes, '')), 500), ''),
    case when p_platform in ('web', 'app', 'admin') then p_platform else 'web' end,
    true,
    case when p_payment_method = 'cod' then now() end
  ) returning * into v_order;

  for v_line in select * from jsonb_array_elements(v_quote -> 'lines') loop
    continue when (v_line ->> 'qty')::int = 0;
    insert into public.order_items (order_id, product_id, variant_id, product_name, variant_label,
      image_url, mrp_paise, price_paise, qty, line_total_paise)
    values (v_order.id, (v_line ->> 'product_id')::uuid, (v_line ->> 'variant_id')::uuid,
      v_line ->> 'name', v_line ->> 'label', v_line ->> 'image_url',
      (v_line ->> 'mrp_paise')::int, (v_line ->> 'price_paise')::int,
      (v_line ->> 'qty')::int, (v_line ->> 'line_total_paise')::int);

    update public.product_variants
    set stock_qty = stock_qty - (v_line ->> 'qty')::int
    where id = (v_line ->> 'variant_id')::uuid;
  end loop;

  if p_delivery_type = 'slot' then
    update public.delivery_slots set booked_count = booked_count + 1 where id = p_slot_id;
  end if;

  if v_coupon_id is not null then
    insert into public.coupon_redemptions (coupon_id, user_id, order_id, discount_paise)
    values (v_coupon_id, p_user_id, v_order.id, (v_quote ->> 'discount_paise')::int);
    update public.coupons set used_count = used_count + 1 where id = v_coupon_id;
  end if;

  if p_payment_method = 'cod' then
    perform public._clear_cart_for_order(v_order.id);
  end if;

  return jsonb_build_object(
    'order_id', v_order.id,
    'order_no', v_order.order_no,
    'status', v_order.status,
    'payment_method', v_order.payment_method,
    'total_paise', v_order.total_paise);
end;
$$;

-- Remove the ordered variants from the user's server cart.
create or replace function public._clear_cart_for_order(p_order_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.cart_items ci
  using public.carts c, public.orders o
  where o.id = p_order_id and c.user_id = o.user_id and ci.cart_id = c.id
    and ci.variant_id in (select oi.variant_id from public.order_items oi where oi.order_id = p_order_id);
$$;

-- ---------------------------------------------------------------------------
-- Payments (service role only — called by razorpay-verify / razorpay-webhook)
-- Idempotent: the Razorpay payment id is unique.
-- ---------------------------------------------------------------------------
create or replace function public.mark_order_paid(
  p_razorpay_order_id text,
  p_razorpay_payment_id text,
  p_amount_paise integer,
  p_raw jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
begin
  select * into o from public.orders where razorpay_order_id = p_razorpay_order_id for update;
  if not found then
    perform public._fail('ORDER_NOT_FOUND', 'Order not found for this payment.');
  end if;

  insert into public.payments (order_id, provider, provider_order_id, provider_payment_id, amount_paise, status, raw)
  values (o.id, 'razorpay', p_razorpay_order_id, p_razorpay_payment_id, p_amount_paise, 'paid', coalesce(p_raw, '{}'))
  on conflict (provider_payment_id) do update set status = 'paid', raw = excluded.raw;

  if o.payment_status = 'paid' then
    return jsonb_build_object('order_id', o.id, 'order_no', o.order_no, 'already_paid', true, 'status', o.status);
  end if;

  if p_amount_paise <> o.total_paise then
    insert into public.order_status_history (order_id, status, note)
    values (o.id, o.status, format('Payment amount mismatch: got %s paise, expected %s', p_amount_paise, o.total_paise));
    perform public._fail('AMOUNT_MISMATCH', 'Payment amount does not match the order.');
  end if;

  if o.status = 'cancelled' then
    update public.orders set payment_status = 'paid', razorpay_payment_id = p_razorpay_payment_id where id = o.id;
    insert into public.order_status_history (order_id, status, note)
    values (o.id, 'cancelled', 'Payment received after the order was cancelled — refund needed.');
  else
    update public.orders
    set payment_status = 'paid',
        razorpay_payment_id = p_razorpay_payment_id,
        status = case when status = 'pending_payment' then 'placed'::public.order_status else status end,
        placed_at = coalesce(placed_at, now())
    where id = o.id;
    perform public._clear_cart_for_order(o.id);
  end if;

  select * into o from public.orders where id = o.id;
  return jsonb_build_object('order_id', o.id, 'order_no', o.order_no, 'already_paid', false, 'status', o.status);
end;
$$;

create or replace function public.mark_payment_failed(
  p_razorpay_order_id text,
  p_razorpay_payment_id text,
  p_raw jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
begin
  select * into o from public.orders where razorpay_order_id = p_razorpay_order_id for update;
  if not found then
    return;
  end if;
  insert into public.payments (order_id, provider, provider_order_id, provider_payment_id, amount_paise, status, raw)
  values (o.id, 'razorpay', p_razorpay_order_id, p_razorpay_payment_id, o.total_paise, 'failed', coalesce(p_raw, '{}'))
  on conflict (provider_payment_id) do nothing;
  if o.payment_status = 'pending' then
    update public.orders set payment_status = 'failed' where id = o.id;
  end if;
end;
$$;

-- Customer: switch a pending online order to cash on delivery after a failed payment.
create or replace function public.switch_order_to_cod(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
  s public.app_settings;
begin
  select * into s from public.app_settings where id;
  select * into o from public.orders where id = p_order_id and user_id = auth.uid() for update;
  if not found then
    perform public._fail('ORDER_NOT_FOUND', 'Order not found.');
  end if;
  if o.status <> 'pending_payment' or o.payment_status = 'paid' then
    perform public._fail('BAD_STATE', 'This order can no longer be changed.');
  end if;
  if not s.cod_enabled or (s.cod_max_order_paise is not null and o.total_paise > s.cod_max_order_paise) then
    perform public._fail('COD_DISABLED', 'Cash on delivery is not available for this order.');
  end if;
  update public.orders
  set payment_method = 'cod', payment_status = 'cod_pending', status = 'placed', placed_at = now()
  where id = o.id;
  perform public._clear_cart_for_order(o.id);
  return jsonb_build_object('order_id', o.id, 'order_no', o.order_no, 'status', 'placed');
end;
$$;

-- Customer: cancel own order while it is still pending payment or just placed.
create or replace function public.cancel_my_order(p_order_id uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
begin
  select * into o from public.orders where id = p_order_id and user_id = auth.uid() for update;
  if not found then
    perform public._fail('ORDER_NOT_FOUND', 'Order not found.');
  end if;
  if o.status not in ('pending_payment', 'placed') then
    perform public._fail('BAD_STATE', 'This order is already being prepared. Please call the store to cancel.');
  end if;
  update public.orders
  set status = 'cancelled',
      cancel_reason = coalesce(nullif(left(trim(coalesce(p_reason, '')), 300), ''), 'Cancelled by customer')
  where id = o.id;
end;
$$;

-- Timeout job: unpaid online orders older than 15 minutes are cancelled (stock released).
create or replace function public.cancel_stale_pending_orders(p_minutes integer default 15)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.orders
  set status = 'cancelled', cancel_reason = 'Payment not completed in time'
  where status = 'pending_payment'
    and payment_status <> 'paid'
    and created_at < now() - make_interval(mins => p_minutes);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Order status machine
--   pending_payment → placed → accepted → packed → out_for_delivery → delivered
--   anything before out_for_delivery → cancelled (restock, free slot, release coupon)
-- Forward skips (e.g. placed → packed) are allowed; going backwards is not.
-- ---------------------------------------------------------------------------
create or replace function public.enforce_order_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = old.status then
    return new;
  end if;

  if old.status in ('delivered', 'cancelled') then
    raise exception 'Order % is already %', old.order_no, old.status using errcode = 'P0001', detail = 'BAD_TRANSITION';
  end if;

  if new.status = 'cancelled' then
    if old.status in ('out_for_delivery') then
      raise exception 'Order % is out for delivery and cannot be cancelled', old.order_no
        using errcode = 'P0001', detail = 'BAD_TRANSITION';
    end if;
    if new.cancel_reason is null then
      new.cancel_reason := 'Cancelled by store';
    end if;
    -- Restock
    if old.stock_reserved then
      update public.product_variants v
      set stock_qty = v.stock_qty + oi.qty
      from public.order_items oi
      where oi.order_id = old.id and oi.variant_id = v.id;
      new.stock_reserved := false;
    end if;
    -- Free the slot
    if old.slot_id is not null then
      update public.delivery_slots set booked_count = greatest(booked_count - 1, 0) where id = old.slot_id;
    end if;
    -- Release coupon
    if old.coupon_id is not null then
      delete from public.coupon_redemptions where order_id = old.id;
      update public.coupons set used_count = greatest(used_count - 1, 0) where id = old.coupon_id;
    end if;
    return new;
  end if;

  if old.status = 'pending_payment' and new.status <> 'placed' then
    raise exception 'Order % has not been paid yet', old.order_no using errcode = 'P0001', detail = 'BAD_TRANSITION';
  end if;

  if new.status < old.status then
    raise exception 'Cannot move order % back from % to %', old.order_no, old.status, new.status
      using errcode = 'P0001', detail = 'BAD_TRANSITION';
  end if;

  if new.status = 'placed' then
    new.placed_at := coalesce(new.placed_at, now());
  end if;
  if new.status = 'delivered' then
    new.delivered_at := now();
    if new.payment_method = 'cod' and new.payment_status = 'cod_pending' then
      new.payment_status := 'cod_collected';
    end if;
  end if;
  return new;
end;
$$;

create trigger enforce_order_status
  before update of status on public.orders
  for each row execute function public.enforce_order_status();

create or replace function public.log_order_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.order_status_history (order_id, status, changed_by, note)
    values (new.id, new.status, auth.uid(),
            case when new.status = 'cancelled' then new.cancel_reason end);
  end if;
  return null;
end;
$$;

create trigger log_order_status
  after insert or update of status on public.orders
  for each row execute function public.log_order_status();

-- ---------------------------------------------------------------------------
-- Cart merge on login (guest local cart → server cart). Keeps the larger quantity.
-- ---------------------------------------------------------------------------
create or replace function public.merge_cart(p_items jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_cart uuid;
begin
  if v_uid is null then
    perform public._fail('AUTH', 'Please log in.');
  end if;
  insert into public.carts (user_id) values (v_uid)
  on conflict (user_id) do update set updated_at = now()
  returning id into v_cart;

  insert into public.cart_items (cart_id, variant_id, qty)
  select v_cart, (e ->> 'variant_id')::uuid, least(greatest((e ->> 'qty')::int, 1), 100)
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) e
  join public.product_variants v on v.id = (e ->> 'variant_id')::uuid
  where (e ->> 'qty')::int > 0
  on conflict (cart_id, variant_id) do update set qty = greatest(public.cart_items.qty, excluded.qty);
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin dashboard
-- ---------------------------------------------------------------------------
create or replace function public.admin_dashboard(p_days integer default 7)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tz text := coalesce((select timezone from public.app_settings where id), 'Asia/Kolkata');
  v_today date := (now() at time zone v_tz)::date;
  v_from date := v_today - (greatest(p_days, 1) - 1);
  v_result jsonb;
begin
  if not public.has_permission('reports') and not public.has_permission('orders') then
    perform public._fail('FORBIDDEN', 'Not allowed.');
  end if;

  with valid_orders as (
    select o.*, (o.created_at at time zone v_tz)::date as d
    from public.orders o
    where o.status not in ('cancelled', 'pending_payment')
  ),
  today as (
    select count(*) as orders, coalesce(sum(total_paise), 0) as revenue
    from valid_orders where d = v_today
  ),
  series as (
    select gs::date as d,
           count(vo.id) as orders,
           coalesce(sum(vo.total_paise), 0) as revenue
    from generate_series(v_from, v_today, interval '1 day') gs
    left join valid_orders vo on vo.d = gs::date
    group by gs order by gs
  ),
  top_products as (
    select oi.product_name as name, sum(oi.qty) as qty, sum(oi.line_total_paise) as revenue
    from public.order_items oi join valid_orders vo on vo.id = oi.order_id
    where vo.d >= v_from
    group by oi.product_name order by sum(oi.line_total_paise) desc limit 8
  ),
  top_categories as (
    select c.name_en as name, sum(oi.line_total_paise) as revenue
    from public.order_items oi
    join valid_orders vo on vo.id = oi.order_id
    join public.products p on p.id = oi.product_id
    join public.categories c on c.id = p.category_id
    where vo.d >= v_from
    group by c.name_en order by sum(oi.line_total_paise) desc limit 8
  ),
  pay_split as (
    select payment_method::text as method, count(*) as orders, sum(total_paise) as revenue
    from valid_orders where d >= v_from group by payment_method
  ),
  first_orders as (
    select user_id, min(created_at) as first_at from valid_orders group by user_id
  ),
  new_vs_repeat as (
    select
      count(*) filter (where (f.first_at at time zone v_tz)::date >= v_from) as new_customers,
      count(*) filter (where (f.first_at at time zone v_tz)::date < v_from) as repeat_customers
    from (select distinct user_id from valid_orders where d >= v_from) u
    join first_orders f using (user_id)
  ),
  low_stock as (
    select v.id as variant_id, p.id as product_id, p.name_en as name, v.label, v.stock_qty, v.low_stock_threshold
    from public.product_variants v join public.products p on p.id = v.product_id
    where v.is_active and p.is_active and v.stock_qty <= v.low_stock_threshold
    order by v.stock_qty, p.name_en limit 20
  )
  select jsonb_build_object(
    'today', (select jsonb_build_object(
        'orders', t.orders,
        'revenue_paise', t.revenue,
        'aov_paise', case when t.orders > 0 then (t.revenue / t.orders)::int else 0 end,
        'pending_orders', (select count(*) from public.orders where status in ('placed', 'accepted', 'packed', 'out_for_delivery'))
      ) from today t),
    'series', coalesce((select jsonb_agg(jsonb_build_object('date', d, 'orders', orders, 'revenue_paise', revenue)) from series), '[]'),
    'top_products', coalesce((select jsonb_agg(to_jsonb(tp)) from top_products tp), '[]'),
    'top_categories', coalesce((select jsonb_agg(to_jsonb(tc)) from top_categories tc), '[]'),
    'payment_split', coalesce((select jsonb_agg(to_jsonb(ps)) from pay_split ps), '[]'),
    'customers', (select to_jsonb(nr) from new_vs_repeat nr),
    'low_stock', coalesce((select jsonb_agg(to_jsonb(ls)) from low_stock ls), '[]')
  ) into v_result;

  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- Function privileges: internal + service-only functions are not callable by clients.
-- ---------------------------------------------------------------------------
revoke execute on function public._fail(text, text) from public, anon, authenticated;
revoke execute on function public._validate_coupon(uuid, text, integer) from public, anon, authenticated;
revoke execute on function public._build_quote(uuid, jsonb, text, uuid, boolean) from public, anon, authenticated;
revoke execute on function public._clear_cart_for_order(uuid) from public, anon, authenticated;
revoke execute on function public.place_order(uuid, jsonb, uuid, public.delivery_type, uuid, public.payment_method, text, text, text) from public, anon, authenticated;
revoke execute on function public.mark_order_paid(text, text, integer, jsonb) from public, anon, authenticated;
revoke execute on function public.mark_payment_failed(text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.cancel_stale_pending_orders(integer) from public, anon, authenticated;
revoke execute on function public.refresh_product_cache(uuid) from public, anon, authenticated;
revoke execute on function public.generate_delivery_slots(integer) from public, anon;
revoke execute on function public.switch_order_to_cod(uuid) from public, anon;
revoke execute on function public.cancel_my_order(uuid, text) from public, anon;
revoke execute on function public.merge_cart(jsonb) from public, anon;
revoke execute on function public.admin_dashboard(integer) from public, anon;
