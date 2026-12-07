-- Marawadekar Mall — tables
-- Conventions: uuid PKs, created_at/updated_at, is_active flags, money in integer paise.

-- ---------------------------------------------------------------------------
-- Users
-- ---------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  role        public.user_role not null default 'customer',
  full_name   text,
  phone       text,
  email       text,
  login_id    text,
  is_blocked  boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index profiles_role_idx on public.profiles (role);
create index profiles_phone_idx on public.profiles (phone);

-- Admin-only notes about a customer (kept out of profiles so customers can't read them).
create table public.customer_notes (
  user_id     uuid primary key references public.profiles (id) on delete cascade,
  notes       text not null default '',
  updated_by  uuid references public.profiles (id) on delete set null,
  updated_at  timestamptz not null default now()
);

create table public.staff_permissions (
  user_id        uuid primary key references public.profiles (id) on delete cascade,
  can_orders     boolean not null default true,
  can_catalogue  boolean not null default false,
  can_stock      boolean not null default false,
  can_offers     boolean not null default false,
  can_settings   boolean not null default false,
  can_reports    boolean not null default false,
  updated_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Store settings (single row, versioned)
-- ---------------------------------------------------------------------------
create table public.app_settings (
  id                              boolean primary key default true check (id),
  version                         integer not null default 1,
  store_name                      text not null default 'Marawadekar Mall',
  tagline                         text not null default '',
  logo_url                        text,
  theme                           jsonb not null default '{}'::jsonb,
  contact_phone                   text not null default '',
  whatsapp_number                 text not null default '',
  email                           text not null default '',
  address                         text not null default '',
  map_url                         text not null default '',
  store_lat                       double precision,
  store_lng                       double precision,
  timezone                        text not null default 'Asia/Kolkata',
  -- {"mon":{"open":"09:00","close":"21:00","closed":false}, ...}
  hours                           jsonb not null default '{}'::jsonb,
  holidays                        date[] not null default '{}',
  store_closed_manual             boolean not null default false,
  store_closed_message            text not null default '',
  maintenance_mode                boolean not null default false,
  maintenance_message             text not null default '',
  -- {"enabled":true,"text":"...","bg_color":"#...","text_color":"#...","link":"..."}
  announcement                    jsonb not null default '{"enabled":false}'::jsonb,
  delivery_promise                text not null default '',
  slot_mode                       boolean not null default true,
  asap_enabled                    boolean not null default true,
  min_order_paise                 integer not null default 0 check (min_order_paise >= 0),
  delivery_fee_paise              integer not null default 0 check (delivery_fee_paise >= 0),
  free_delivery_threshold_paise   integer check (free_delivery_threshold_paise >= 0),
  small_cart_fee_paise            integer not null default 0 check (small_cart_fee_paise >= 0),
  small_cart_threshold_paise      integer not null default 0 check (small_cart_threshold_paise >= 0),
  packaging_fee_paise             integer not null default 0 check (packaging_fee_paise >= 0),
  online_payment_enabled          boolean not null default true,
  cod_enabled                     boolean not null default true,
  cod_max_order_paise             integer check (cod_max_order_paise >= 0),
  prices_include_gst              boolean not null default true,
  min_app_version                 text not null default '1.0.0',
  force_update_message            text not null default '',
  -- {"about":"...","terms":"...","privacy":"...","refund":"...","delivery":"..."}
  policies                        jsonb not null default '{}'::jsonb,
  popular_searches                text[] not null default '{}',
  created_at                      timestamptz not null default now(),
  updated_at                      timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Catalogue
-- ---------------------------------------------------------------------------
create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  parent_id   uuid references public.categories (id) on delete cascade,
  name_en     text not null,
  name_mr     text,
  slug        text not null unique,
  image_url   text,
  icon        text,
  color       text,
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index categories_parent_idx on public.categories (parent_id, sort_order);

create table public.products (
  id                  uuid primary key default gen_random_uuid(),
  category_id         uuid not null references public.categories (id) on delete restrict,
  subcategory_id      uuid references public.categories (id) on delete set null,
  name_en             text not null,
  name_mr             text,
  slug                text not null unique,
  description         text not null default '',
  brand               text,
  tags                text[] not null default '{}',
  search_keywords     text not null default '',
  is_veg              boolean,
  is_featured         boolean not null default false,
  max_qty_per_order   integer not null default 10 check (max_qty_per_order > 0),
  is_active           boolean not null default true,
  -- Denormalised from variants/images by triggers, for fast listing + sorting.
  thumbnail_url       text,
  min_price_paise     integer,
  min_mrp_paise       integer,
  max_discount_pct    integer not null default 0,
  in_stock            boolean not null default false,
  search_text         text not null default '',
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index products_category_idx on public.products (category_id) where is_active;
create index products_subcategory_idx on public.products (subcategory_id) where is_active;
create index products_featured_idx on public.products (is_featured) where is_active;
create index products_search_trgm_idx on public.products using gin (search_text extensions.gin_trgm_ops);

create table public.product_images (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references public.products (id) on delete cascade,
  url         text not null,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);
create index product_images_product_idx on public.product_images (product_id, sort_order);

create table public.product_variants (
  id                    uuid primary key default gen_random_uuid(),
  product_id            uuid not null references public.products (id) on delete cascade,
  label                 text not null,
  sku                   text unique,
  barcode               text,
  mrp_paise             integer not null check (mrp_paise >= 0),
  price_paise           integer not null check (price_paise >= 0),
  stock_qty             integer not null default 0 check (stock_qty >= 0),
  low_stock_threshold   integer not null default 5 check (low_stock_threshold >= 0),
  manual_out_of_stock   boolean not null default false,
  sort_order            integer not null default 0,
  is_active             boolean not null default true,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  check (price_paise <= mrp_paise)
);
create index product_variants_product_idx on public.product_variants (product_id, sort_order);
create index product_variants_barcode_idx on public.product_variants (barcode);

create table public.collections (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  slug         text not null unique,
  description  text not null default '',
  image_url    text,
  sort_order   integer not null default 0,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.collection_products (
  collection_id  uuid not null references public.collections (id) on delete cascade,
  product_id     uuid not null references public.products (id) on delete cascade,
  sort_order     integer not null default 0,
  primary key (collection_id, product_id)
);
create index collection_products_product_idx on public.collection_products (product_id);

create table public.search_synonyms (
  id          uuid primary key default gen_random_uuid(),
  term        text not null unique,          -- canonical term, e.g. 'dal'
  synonyms    text[] not null default '{}',  -- e.g. {'daal','dhal','डाळ','दाल'}
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Home screen (server-driven UI)
-- ---------------------------------------------------------------------------
create table public.banners (
  id          uuid primary key default gen_random_uuid(),
  title       text not null default '',
  image_url   text not null,
  link_type   public.link_type not null default 'none',
  link_value  text,
  platform    public.platform_target not null default 'both',
  sort_order  integer not null default 0,
  starts_at   timestamptz,
  ends_at     timestamptz,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- config examples:
--   banner_carousel: {"banner_ids":[...]}  (empty = all active banners)
--   category_grid:   {"category_ids":[...], "columns":4}
--   product_rail:    {"source":"manual|collection|best_sellers|new_arrivals|on_offer|buy_again|featured|category",
--                     "product_ids":[...], "collection_id":"...", "category_id":"...", "limit":12}
--   offer_strip:     {"image_url":"...", "link_type":"...", "link_value":"..."}
--   brand_rail:      {"brands":["..."]}
--   text_notice:     {"text":"...", "bg_color":"#...", "text_color":"#..."}
create table public.home_sections (
  id          uuid primary key default gen_random_uuid(),
  type        public.home_section_type not null,
  title       text not null default '',
  subtitle    text not null default '',
  config      jsonb not null default '{}'::jsonb,
  platform    public.platform_target not null default 'both',
  sort_order  integer not null default 0,
  starts_at   timestamptz,
  ends_at     timestamptz,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index home_sections_sort_idx on public.home_sections (sort_order);

-- ---------------------------------------------------------------------------
-- Offers
-- ---------------------------------------------------------------------------
create table public.coupons (
  id                    uuid primary key default gen_random_uuid(),
  code                  text not null unique check (code = upper(code)),
  description           text not null default '',
  type                  public.coupon_type not null,
  value                 integer not null check (value > 0),  -- percent (1-100) or flat paise
  min_order_paise       integer not null default 0,
  max_discount_paise    integer,
  first_order_only      boolean not null default false,
  per_user_limit        integer,
  total_usage_limit     integer,
  used_count            integer not null default 0,
  valid_from            timestamptz,
  valid_to              timestamptz,
  is_visible            boolean not null default true,
  is_active             boolean not null default true,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  check (type <> 'percent' or value <= 100)
);

-- ---------------------------------------------------------------------------
-- Delivery
-- ---------------------------------------------------------------------------
create table public.delivery_zones (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  pincodes         text[] not null default '{}',
  radius_km        numeric(6, 2),
  fee_paise        integer,          -- null = use app_settings.delivery_fee_paise
  min_order_paise  integer,          -- null = use app_settings.min_order_paise
  sort_order       integer not null default 0,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table public.addresses (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  label       text not null default 'Home' check (label in ('Home', 'Work', 'Other')),
  name        text not null,
  phone       text not null,
  line1       text not null,
  line2       text,
  landmark    text,
  area        text,
  pincode     text not null,
  lat         double precision,
  lng         double precision,
  zone_id     uuid references public.delivery_zones (id) on delete set null,
  is_default  boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index addresses_user_idx on public.addresses (user_id);

create table public.slot_templates (
  id              uuid primary key default gen_random_uuid(),
  label           text not null,
  start_time      time not null,
  end_time        time not null,
  capacity        integer not null default 20 check (capacity >= 0),
  cutoff_minutes  integer not null default 60 check (cutoff_minutes >= 0),
  weekdays        integer[] not null default '{0,1,2,3,4,5,6}',  -- 0 = Sunday
  sort_order      integer not null default 0,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (end_time > start_time)
);

create table public.delivery_slots (
  id              uuid primary key default gen_random_uuid(),
  template_id     uuid references public.slot_templates (id) on delete set null,
  slot_date       date not null,
  start_time      time not null,
  end_time        time not null,
  label           text not null,
  capacity        integer not null check (capacity >= 0),
  booked_count    integer not null default 0 check (booked_count >= 0),
  cutoff_minutes  integer not null default 60,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (slot_date, start_time)
);
create index delivery_slots_date_idx on public.delivery_slots (slot_date);

-- ---------------------------------------------------------------------------
-- Cart (server-side for logged-in users; guests keep a local cart that merges on login)
-- ---------------------------------------------------------------------------
create table public.carts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null unique references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.cart_items (
  id          uuid primary key default gen_random_uuid(),
  cart_id     uuid not null references public.carts (id) on delete cascade,
  variant_id  uuid not null references public.product_variants (id) on delete cascade,
  qty         integer not null check (qty > 0 and qty <= 100),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (cart_id, variant_id)
);

-- ---------------------------------------------------------------------------
-- Orders and payments
-- ---------------------------------------------------------------------------
create sequence public.order_no_seq start 1001;

create table public.orders (
  id                   uuid primary key default gen_random_uuid(),
  order_no             text not null unique
                       default ('MM-' || lpad(nextval('public.order_no_seq')::text, 6, '0')),
  user_id              uuid not null references public.profiles (id) on delete restrict,
  customer_name        text not null default '',
  customer_phone       text not null default '',
  address              jsonb not null,             -- snapshot at order time
  zone_id              uuid references public.delivery_zones (id) on delete set null,
  delivery_type        public.delivery_type not null default 'asap',
  slot_id              uuid references public.delivery_slots (id) on delete set null,
  slot_label           text,                        -- snapshot, e.g. "Mon 8 Dec, 9–11 AM"
  status               public.order_status not null,
  payment_method       public.payment_method not null,
  payment_status       public.payment_status not null,
  subtotal_paise       integer not null,            -- sum of selling prices
  mrp_total_paise      integer not null,
  discount_paise       integer not null default 0,  -- coupon discount
  delivery_fee_paise   integer not null default 0,
  small_cart_fee_paise integer not null default 0,
  packaging_fee_paise  integer not null default 0,
  total_paise          integer not null check (total_paise >= 0),
  coupon_id            uuid references public.coupons (id) on delete set null,
  coupon_code          text,
  notes                text,
  platform             text not null default 'web' check (platform in ('web', 'app', 'admin')),
  razorpay_order_id    text unique,
  razorpay_payment_id  text unique,
  stock_reserved       boolean not null default false,
  cancel_reason        text,
  assigned_to          uuid references public.profiles (id) on delete set null,
  placed_at            timestamptz,
  delivered_at         timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index orders_user_idx on public.orders (user_id, created_at desc);
create index orders_status_idx on public.orders (status, created_at desc);
create index orders_created_idx on public.orders (created_at desc);
create index orders_phone_idx on public.orders (customer_phone);

create table public.order_items (
  id                uuid primary key default gen_random_uuid(),
  order_id          uuid not null references public.orders (id) on delete cascade,
  product_id        uuid references public.products (id) on delete set null,
  variant_id        uuid references public.product_variants (id) on delete set null,
  product_name      text not null,
  variant_label     text not null,
  image_url         text,
  mrp_paise         integer not null,
  price_paise       integer not null,
  qty               integer not null check (qty > 0),
  line_total_paise  integer not null,
  created_at        timestamptz not null default now()
);
create index order_items_order_idx on public.order_items (order_id);
create index order_items_product_idx on public.order_items (product_id);

create table public.order_status_history (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.orders (id) on delete cascade,
  status      public.order_status not null,
  changed_by  uuid references public.profiles (id) on delete set null,
  note        text,
  created_at  timestamptz not null default now()
);
create index order_status_history_order_idx on public.order_status_history (order_id, created_at);

create table public.payments (
  id                    uuid primary key default gen_random_uuid(),
  order_id              uuid not null references public.orders (id) on delete cascade,
  provider              text not null default 'razorpay',
  provider_order_id     text,
  provider_payment_id   text unique,
  amount_paise          integer not null,
  status                text not null default 'created',  -- created | paid | failed | refunded
  raw                   jsonb not null default '{}'::jsonb,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index payments_order_idx on public.payments (order_id);
create index payments_provider_order_idx on public.payments (provider_order_id);

create table public.coupon_redemptions (
  id              uuid primary key default gen_random_uuid(),
  coupon_id       uuid not null references public.coupons (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  order_id        uuid not null unique references public.orders (id) on delete cascade,
  discount_paise  integer not null,
  created_at      timestamptz not null default now()
);
create index coupon_redemptions_user_idx on public.coupon_redemptions (coupon_id, user_id);

-- ---------------------------------------------------------------------------
-- Engagement
-- ---------------------------------------------------------------------------
create table public.wishlists (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  product_id  uuid not null references public.products (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, product_id)
);

create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  body        text not null default '',
  image_url   text,
  link_type   public.link_type not null default 'none',
  link_value  text,
  user_id     uuid references public.profiles (id) on delete cascade,  -- null = everyone
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.notification_reads (
  notification_id  uuid not null references public.notifications (id) on delete cascade,
  user_id          uuid not null references public.profiles (id) on delete cascade,
  read_at          timestamptz not null default now(),
  primary key (notification_id, user_id)
);

create table public.product_requests (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references public.profiles (id) on delete set null,
  query       text not null check (char_length(query) between 1 and 200),
  note        text check (note is null or char_length(note) <= 500),
  status      text not null default 'open' check (status in ('open', 'added', 'dismissed')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.account_deletion_requests (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  reason      text,
  status      text not null default 'open' check (status in ('open', 'done', 'rejected')),
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Audit
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id          bigint generated always as identity primary key,
  actor_id    uuid,
  table_name  text not null,
  record_id   text,
  action      text not null,
  old_data    jsonb,
  new_data    jsonb,
  created_at  timestamptz not null default now()
);
create index audit_log_table_idx on public.audit_log (table_name, created_at desc);
