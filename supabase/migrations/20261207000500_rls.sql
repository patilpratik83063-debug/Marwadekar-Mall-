-- Marawadekar Mall — Row Level Security
-- Customers: read active catalogue/content; read/write only their own data; never write orders/prices.
-- Staff: per staff_permissions (admin = everything).

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'customer_notes', 'staff_permissions', 'app_settings', 'categories', 'products',
    'product_images', 'product_variants', 'collections', 'collection_products', 'search_synonyms',
    'banners', 'home_sections', 'coupons', 'coupon_redemptions', 'delivery_zones', 'addresses',
    'slot_templates', 'delivery_slots', 'carts', 'cart_items', 'orders', 'order_items',
    'order_status_history', 'payments', 'wishlists', 'notifications', 'notification_reads',
    'product_requests', 'account_deletion_requests', 'audit_log'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end;
$$;

-- Visible-now helper for scheduled content.
create or replace function public.is_live(p_active boolean, p_starts timestamptz, p_ends timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_active and (p_starts is null or p_starts <= now()) and (p_ends is null or p_ends > now());
$$;

-- ---------------------------------------------------------------------------
-- Users
-- ---------------------------------------------------------------------------
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_staff());
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy profiles_admin_all on public.profiles for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy customer_notes_staff on public.customer_notes for all to authenticated
  using (public.has_permission('orders')) with check (public.has_permission('orders'));

create policy staff_permissions_select on public.staff_permissions for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());
create policy staff_permissions_admin on public.staff_permissions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------------
create policy app_settings_read on public.app_settings for select to anon, authenticated using (true);
create policy app_settings_write on public.app_settings for update to authenticated
  using (public.has_permission('settings')) with check (public.has_permission('settings'));

-- ---------------------------------------------------------------------------
-- Catalogue
-- ---------------------------------------------------------------------------
create policy categories_read on public.categories for select to anon, authenticated
  using (is_active or public.is_staff());
create policy categories_write on public.categories for all to authenticated
  using (public.has_permission('catalogue')) with check (public.has_permission('catalogue'));

create policy products_read on public.products for select to anon, authenticated
  using (is_active or public.is_staff());
create policy products_write on public.products for all to authenticated
  using (public.has_permission('catalogue')) with check (public.has_permission('catalogue'));

create policy product_images_read on public.product_images for select to anon, authenticated
  using (exists (select 1 from public.products p where p.id = product_id and (p.is_active or public.is_staff())));
create policy product_images_write on public.product_images for all to authenticated
  using (public.has_permission('catalogue')) with check (public.has_permission('catalogue'));

create policy product_variants_read on public.product_variants for select to anon, authenticated
  using (
    (is_active and exists (select 1 from public.products p where p.id = product_id and p.is_active))
    or public.is_staff());
create policy product_variants_write on public.product_variants for all to authenticated
  using (public.has_permission('catalogue')) with check (public.has_permission('catalogue'));
create policy product_variants_stock on public.product_variants for update to authenticated
  using (public.has_permission('stock')) with check (public.has_permission('stock'));

create policy collections_read on public.collections for select to anon, authenticated
  using (is_active or public.is_staff());
create policy collections_write on public.collections for all to authenticated
  using (public.has_permission('catalogue')) with check (public.has_permission('catalogue'));

create policy collection_products_read on public.collection_products for select to anon, authenticated
  using (true);
create policy collection_products_write on public.collection_products for all to authenticated
  using (public.has_permission('catalogue')) with check (public.has_permission('catalogue'));

create policy search_synonyms_read on public.search_synonyms for select to anon, authenticated using (true);
create policy search_synonyms_write on public.search_synonyms for all to authenticated
  using (public.has_permission('catalogue')) with check (public.has_permission('catalogue'));

-- ---------------------------------------------------------------------------
-- Home content
-- ---------------------------------------------------------------------------
create policy banners_read on public.banners for select to anon, authenticated
  using (public.is_live(is_active, starts_at, ends_at) or public.is_staff());
create policy banners_write on public.banners for all to authenticated
  using (public.has_permission('settings')) with check (public.has_permission('settings'));

create policy home_sections_read on public.home_sections for select to anon, authenticated
  using (public.is_live(is_active, starts_at, ends_at) or public.is_staff());
create policy home_sections_write on public.home_sections for all to authenticated
  using (public.has_permission('settings')) with check (public.has_permission('settings'));

-- ---------------------------------------------------------------------------
-- Offers (hidden coupon codes are validated server-side only)
-- ---------------------------------------------------------------------------
create policy coupons_read on public.coupons for select to anon, authenticated
  using ((is_active and is_visible and (valid_to is null or valid_to > now())) or public.has_permission('offers'));
create policy coupons_write on public.coupons for all to authenticated
  using (public.has_permission('offers')) with check (public.has_permission('offers'));

create policy coupon_redemptions_read on public.coupon_redemptions for select to authenticated
  using (user_id = (select auth.uid()) or public.has_permission('offers'));

-- ---------------------------------------------------------------------------
-- Delivery
-- ---------------------------------------------------------------------------
create policy delivery_zones_read on public.delivery_zones for select to anon, authenticated
  using (is_active or public.is_staff());
create policy delivery_zones_write on public.delivery_zones for all to authenticated
  using (public.has_permission('settings')) with check (public.has_permission('settings'));

create policy slot_templates_read on public.slot_templates for select to authenticated
  using (public.is_staff());
create policy slot_templates_write on public.slot_templates for all to authenticated
  using (public.has_permission('settings')) with check (public.has_permission('settings'));

create policy delivery_slots_read on public.delivery_slots for select to anon, authenticated
  using (is_active or public.is_staff());
create policy delivery_slots_write on public.delivery_slots for all to authenticated
  using (public.has_permission('settings')) with check (public.has_permission('settings'));

create policy addresses_own on public.addresses for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy addresses_staff_read on public.addresses for select to authenticated
  using (public.has_permission('orders'));

-- ---------------------------------------------------------------------------
-- Cart
-- ---------------------------------------------------------------------------
create policy carts_own on public.carts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy cart_items_own on public.cart_items for all to authenticated
  using (exists (select 1 from public.carts c where c.id = cart_id and c.user_id = (select auth.uid())))
  with check (exists (select 1 from public.carts c where c.id = cart_id and c.user_id = (select auth.uid())));

-- ---------------------------------------------------------------------------
-- Orders: customers read their own; only staff can update; nobody inserts from the client.
-- ---------------------------------------------------------------------------
create policy orders_read on public.orders for select to authenticated
  using (user_id = (select auth.uid()) or public.has_permission('orders'));
create policy orders_staff_update on public.orders for update to authenticated
  using (public.has_permission('orders')) with check (public.has_permission('orders'));

create policy order_items_read on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id
                 and (o.user_id = (select auth.uid()) or public.has_permission('orders'))));

create policy order_status_history_read on public.order_status_history for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id
                 and (o.user_id = (select auth.uid()) or public.has_permission('orders'))));

create policy payments_staff_read on public.payments for select to authenticated
  using (public.has_permission('orders'));

-- ---------------------------------------------------------------------------
-- Engagement
-- ---------------------------------------------------------------------------
create policy wishlists_own on public.wishlists for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy notifications_read on public.notifications for select to authenticated
  using (user_id is null or user_id = (select auth.uid()) or public.is_admin());
create policy notifications_admin on public.notifications for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy notification_reads_own on public.notification_reads for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy product_requests_insert on public.product_requests for insert to anon, authenticated
  with check (user_id is null or user_id = (select auth.uid()));
create policy product_requests_read on public.product_requests for select to authenticated
  using (user_id = (select auth.uid()) or public.has_permission('catalogue'));
create policy product_requests_staff on public.product_requests for update to authenticated
  using (public.has_permission('catalogue')) with check (public.has_permission('catalogue'));

create policy deletion_requests_insert on public.account_deletion_requests for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy deletion_requests_read on public.account_deletion_requests for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());
create policy deletion_requests_admin on public.account_deletion_requests for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy audit_log_admin on public.audit_log for select to authenticated
  using (public.is_admin());

-- Customers must never be able to write these, even with a crafted request.
revoke insert, update, delete on public.orders, public.order_items, public.order_status_history,
  public.payments, public.coupon_redemptions, public.audit_log from anon;
revoke insert, delete on public.orders, public.order_items, public.order_status_history,
  public.payments, public.coupon_redemptions, public.audit_log from authenticated;
revoke update on public.order_items, public.order_status_history, public.payments,
  public.coupon_redemptions, public.audit_log from authenticated;
