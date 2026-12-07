-- Marawadekar Mall — extensions and enum types
-- Money is always stored as integer paise.

create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_trgm with schema extensions;

create type public.user_role as enum ('customer', 'admin', 'staff', 'delivery');

create type public.order_status as enum (
  'pending_payment', 'placed', 'accepted', 'packed', 'out_for_delivery', 'delivered', 'cancelled'
);

create type public.payment_method as enum ('online', 'cod');

create type public.payment_status as enum (
  'pending', 'paid', 'failed', 'refunded', 'cod_pending', 'cod_collected'
);

create type public.home_section_type as enum (
  'banner_carousel', 'category_grid', 'product_rail', 'offer_strip', 'brand_rail', 'text_notice'
);

create type public.platform_target as enum ('app', 'web', 'both');

create type public.link_type as enum ('none', 'category', 'product', 'collection', 'url', 'search');

create type public.coupon_type as enum ('percent', 'flat');

create type public.delivery_type as enum ('asap', 'slot');
