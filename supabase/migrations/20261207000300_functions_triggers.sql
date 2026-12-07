-- Marawadekar Mall — helper functions and triggers

-- ---------------------------------------------------------------------------
-- updated_at
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'staff_permissions', 'app_settings', 'categories', 'products', 'product_variants',
    'collections', 'search_synonyms', 'banners', 'home_sections', 'coupons', 'delivery_zones',
    'addresses', 'slot_templates', 'delivery_slots', 'carts', 'cart_items', 'orders', 'payments',
    'product_requests'
  ]
  loop
    execute format(
      'create trigger set_updated_at before update on public.%I
         for each row execute function public.set_updated_at()', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Role helpers (security definer so they can read profiles regardless of RLS)
-- ---------------------------------------------------------------------------
create or replace function public.current_role_name()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role from public.profiles p where p.id = auth.uid() and not p.is_blocked;
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_role_name() = 'admin', false);
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_role_name() in ('admin', 'staff', 'delivery'), false);
$$;

-- perm: 'orders' | 'catalogue' | 'stock' | 'offers' | 'settings' | 'reports'
create or replace function public.has_permission(perm text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.current_role_name() = 'admin' then true
    when public.current_role_name() in ('staff', 'delivery') then coalesce((
      select case perm
        when 'orders' then sp.can_orders
        when 'catalogue' then sp.can_catalogue
        when 'stock' then sp.can_stock
        when 'offers' then sp.can_offers
        when 'settings' then sp.can_settings
        when 'reports' then sp.can_reports
        else false
      end
      from public.staff_permissions sp where sp.user_id = auth.uid()
    ), false)
    else false
  end;
$$;

-- ---------------------------------------------------------------------------
-- New auth user → profile. Role comes from app_metadata (only settable server-side).
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.user_role;
begin
  v_role := coalesce(nullif(new.raw_app_meta_data ->> 'role', '')::public.user_role, 'customer');
  insert into public.profiles (id, role, full_name, phone, email, login_id)
  values (
    new.id,
    v_role,
    new.raw_user_meta_data ->> 'full_name',
    coalesce(new.phone, new.raw_user_meta_data ->> 'phone'),
    new.email,
    new.raw_user_meta_data ->> 'login_id'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Non-admins may only edit their own name/phone; role, block flag and login id are admin-only.
create or replace function public.protect_profile_columns()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or public.is_admin() then
    return new;  -- service role / SQL editor / admin
  end if;
  if new.role is distinct from old.role
     or new.is_blocked is distinct from old.is_blocked
     or new.login_id is distinct from old.login_id
     or new.email is distinct from old.email
     or new.id is distinct from old.id then
    raise exception 'Not allowed to change these profile fields' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger protect_profile_columns
  before update on public.profiles
  for each row execute function public.protect_profile_columns();

-- ---------------------------------------------------------------------------
-- app_settings: bump version on every change
-- ---------------------------------------------------------------------------
create or replace function public.bump_settings_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.version := old.version + 1;
  return new;
end;
$$;

create trigger bump_settings_version
  before update on public.app_settings
  for each row execute function public.bump_settings_version();

-- ---------------------------------------------------------------------------
-- Product denormalised fields (prices, stock, thumbnail, search text)
-- ---------------------------------------------------------------------------
create or replace function public.product_search_text()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.search_text := lower(concat_ws(' ',
    new.name_en, new.name_mr, new.brand, new.search_keywords, array_to_string(new.tags, ' ')));
  return new;
end;
$$;

create trigger product_search_text
  before insert or update of name_en, name_mr, brand, search_keywords, tags on public.products
  for each row execute function public.product_search_text();

create or replace function public.refresh_product_cache(p_product_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.products p
  set
    min_price_paise = v.min_price,
    min_mrp_paise = v.min_mrp,
    max_discount_pct = coalesce(v.max_disc, 0),
    in_stock = coalesce(v.any_stock, false),
    thumbnail_url = (
      select i.url from public.product_images i
      where i.product_id = p.id order by i.sort_order, i.created_at limit 1
    )
  from (
    select
      min(pv.price_paise) as min_price,
      min(pv.mrp_paise) as min_mrp,
      max(case when pv.mrp_paise > 0
               then floor(100.0 * (pv.mrp_paise - pv.price_paise) / pv.mrp_paise)::int
               else 0 end) as max_disc,
      bool_or(pv.stock_qty > 0 and not pv.manual_out_of_stock) as any_stock
    from public.product_variants pv
    where pv.product_id = p_product_id and pv.is_active
  ) v
  where p.id = p_product_id;
end;
$$;

create or replace function public.on_variant_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform public.refresh_product_cache(old.product_id);
  end if;
  if tg_op in ('INSERT', 'UPDATE') and (tg_op = 'INSERT' or new.product_id <> old.product_id) then
    perform public.refresh_product_cache(new.product_id);
  end if;
  return null;
end;
$$;

create trigger on_variant_change
  after insert or update or delete on public.product_variants
  for each row execute function public.on_variant_change();

create or replace function public.on_product_image_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.refresh_product_cache(coalesce(new.product_id, old.product_id));
  return null;
end;
$$;

create trigger on_product_image_change
  after insert or update or delete on public.product_images
  for each row execute function public.on_product_image_change();

-- ---------------------------------------------------------------------------
-- Audit log. TG_ARGV = column names to ignore when diffing (noise such as caches).
-- ---------------------------------------------------------------------------
create or replace function public.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_ignore text[] := array['updated_at', 'created_at'] || coalesce(tg_argv::text[], '{}');
  k text;
begin
  foreach k in array v_ignore loop
    v_old := v_old - k;
    v_new := v_new - k;
  end loop;
  if tg_op = 'UPDATE' and v_old = v_new then
    return null;
  end if;
  insert into public.audit_log (actor_id, table_name, record_id, action, old_data, new_data)
  values (
    auth.uid(), tg_table_name,
    coalesce(v_new ->> 'id', v_old ->> 'id'),
    lower(tg_op), v_old, v_new
  );
  return null;
end;
$$;

create trigger audit_app_settings after update on public.app_settings
  for each row execute function public.write_audit_log('version');
create trigger audit_products after insert or update or delete on public.products
  for each row execute function public.write_audit_log(
    'thumbnail_url', 'min_price_paise', 'min_mrp_paise', 'max_discount_pct', 'in_stock', 'search_text');
create trigger audit_product_variants after insert or update or delete on public.product_variants
  for each row execute function public.write_audit_log();
create trigger audit_coupons after insert or update or delete on public.coupons
  for each row execute function public.write_audit_log('used_count');
create trigger audit_delivery_zones after insert or update or delete on public.delivery_zones
  for each row execute function public.write_audit_log();
create trigger audit_orders after update of status, payment_status, assigned_to, cancel_reason on public.orders
  for each row execute function public.write_audit_log();
create trigger audit_profiles after update of role, is_blocked on public.profiles
  for each row execute function public.write_audit_log();

-- ---------------------------------------------------------------------------
-- Store open/closed status (used by apps and by order placement)
-- ---------------------------------------------------------------------------
create or replace function public.store_status(p_at timestamptz default now())
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s public.app_settings;
  v_local timestamp;
  v_day text;
  v_h jsonb;
  v_open time;
  v_close time;
  i int;
  v_next timestamp;
begin
  select * into s from public.app_settings where id;
  if not found then
    return jsonb_build_object('is_open', false, 'reason', 'not_configured', 'message', '');
  end if;

  if s.maintenance_mode then
    return jsonb_build_object('is_open', false, 'reason', 'maintenance', 'message', s.maintenance_message);
  end if;

  v_local := p_at at time zone s.timezone;

  -- Find the next opening time (today or within 14 days) for the "order now for …" message.
  for i in 0..14 loop
    v_day := lower(to_char(v_local::date + i, 'dy'));
    v_h := s.hours -> v_day;
    continue when v_h is null or coalesce((v_h ->> 'closed')::boolean, false)
                  or (v_local::date + i) = any (s.holidays);
    v_open := (v_h ->> 'open')::time;
    v_close := (v_h ->> 'close')::time;
    if i = 0 then
      if v_local::time < v_open then
        v_next := v_local::date + v_open;
        exit;
      elsif v_local::time < v_close then
        if s.store_closed_manual then
          continue;
        end if;
        return jsonb_build_object(
          'is_open', true, 'reason', 'open', 'message', '',
          'closes_at', ((v_local::date + v_close) at time zone s.timezone));
      end if;
    else
      v_next := (v_local::date + i) + v_open;
      exit;
    end if;
  end loop;

  return jsonb_build_object(
    'is_open', false,
    'reason', case
      when s.store_closed_manual then 'manual'
      when v_local::date = any (s.holidays) then 'holiday'
      else 'closed_hours' end,
    'message', s.store_closed_message,
    'opens_at', case when v_next is not null then (v_next at time zone s.timezone) end);
end;
$$;

-- ---------------------------------------------------------------------------
-- Delivery slots from templates
-- ---------------------------------------------------------------------------
create or replace function public.generate_delivery_slots(p_days integer default 3)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone coalesce(
    (select timezone from public.app_settings where id), 'Asia/Kolkata'))::date;
  v_count integer;
begin
  if auth.uid() is not null and not public.has_permission('settings') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  insert into public.delivery_slots
    (template_id, slot_date, start_time, end_time, label, capacity, cutoff_minutes)
  select t.id, d::date, t.start_time, t.end_time, t.label, t.capacity, t.cutoff_minutes
  from public.slot_templates t
  cross join generate_series(v_today, v_today + (p_days - 1), interval '1 day') d
  where t.is_active and extract(dow from d)::int = any (t.weekdays)
  on conflict (slot_date, start_time) do nothing;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Bookable slots for customers (future, open, not full, before cut-off).
create or replace function public.available_slots(p_days integer default 2)
returns table (
  id uuid, slot_date date, start_time time, end_time time, label text,
  capacity integer, booked_count integer, is_full boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with tz as (select coalesce((select timezone from public.app_settings where id), 'Asia/Kolkata') as name)
  select s.id, s.slot_date, s.start_time, s.end_time, s.label, s.capacity, s.booked_count,
         s.booked_count >= s.capacity as is_full
  from public.delivery_slots s, tz
  where s.is_active
    and s.slot_date between (now() at time zone tz.name)::date
                        and (now() at time zone tz.name)::date + (p_days - 1)
    and (s.slot_date + s.start_time - make_interval(mins => s.cutoff_minutes))
        > (now() at time zone tz.name)
  order by s.slot_date, s.start_time;
$$;

-- ---------------------------------------------------------------------------
-- Search with synonyms (security invoker → RLS still applies)
-- ---------------------------------------------------------------------------
create or replace function public.resolve_search_terms(p_query text)
returns text[]
language sql
stable
set search_path = ''
as $$
  with q as (select lower(trim(p_query)) as v)
  select array(
    select distinct t from (
      select q.v as t from q
      union all
      select lower(s.term) from public.search_synonyms s, q
        where lower(s.term) = q.v or q.v = any (select lower(x) from unnest(s.synonyms) x)
      union all
      select lower(x) from public.search_synonyms s, q, unnest(s.synonyms) x
        where lower(s.term) = q.v or q.v = any (select lower(y) from unnest(s.synonyms) y)
    ) terms where t <> ''
  );
$$;

create or replace function public.search_products(
  p_query text,
  p_limit integer default 20,
  p_offset integer default 0
)
returns setof public.products
language sql
stable
set search_path = public, extensions
as $$
  with terms as (select public.resolve_search_terms(p_query) as t),
  q as (select lower(trim(p_query)) as v)
  select p.*
  from public.products p, terms, q
  where p.is_active
    and q.v <> ''
    and (
      p.search_text ilike any (select '%' || x || '%' from unnest(terms.t) x)
      or q.v <% p.search_text
    )
  order by
    (lower(p.name_en) like q.v || '%') desc,
    p.in_stock desc,
    word_similarity(q.v, p.search_text) desc,
    p.is_featured desc,
    p.name_en
  limit least(greatest(p_limit, 1), 50)
  offset greatest(p_offset, 0);
$$;
