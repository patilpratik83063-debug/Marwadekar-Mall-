# PRD — Marawadekar Mall Online Grocery Platform (Demo → v1)

> **For Claude Code.** Read this whole file before writing any code. Build in the phases in §17, in order. At the end of each phase, run the app(s), check the acceptance criteria for that phase, and report what works and what does not before moving on. If something in this PRD conflicts with what you find in the repo, stop and ask.

---

## 0. Ground rules for the build

1. **Look before you build.** First list the repo. The client logo and the Razorpay **test** keys are already provided: find the logo in the `assets/` folder and the keys in an existing `.env` / `.env.local` file (or ask where they are). Do not invent a logo or keys.
2. **Never hardcode secrets.** Keys come from environment variables only. The Razorpay **key secret** and the Supabase **service-role key** must never reach the Flutter app or any browser code. They live only in Supabase Edge Function secrets and server-only Next.js env vars.
3. **Never commit secrets.** Make sure `.env*`, `*.keystore`, `key.properties` and `google-services.json` are in `.gitignore` before the first commit.
4. **Test mode only.** This is a demo: Razorpay test keys, test payments, seed data. No live keys anywhere.
5. **Original design.** The UX goal is "faster and cleaner than Blinkit", but do **not** copy Blinkit's (or any other company's) branding, colours, icons, illustrations or screenshots. Use Marawadekar Mall's own logo and colours.
6. **No scraped images.** Do not download brand product photos or logos from the web. Seed products use neutral placeholder images (see §15); the admin uploads real photos later.
7. **Everything the customer sees comes from the database.** No store name, price, banner, category, fee, timing or text that the admin could want to change may be hardcoded in the app or website (see §6).
8. Write clean, typed code: TypeScript `strict` in Next.js, null-safe Dart in Flutter. Add a README in each app explaining how to run it.

---

## 1. Context and goal

**Client:** Marawadekar Mall — a supermarket on Station Road, Pandharpur, Maharashtra (groceries + home essentials). They already take phone/WhatsApp orders and deliver locally.

**Agency:** Spectraon (spectraon.com).

**What we are building now:** a **working demo** to show the owner in a meeting, which then becomes v1 after the deal closes.

**Scope sold to the client:** **Android app (Flutter) + website (Next.js) + admin panel.** iOS is **not** in scope (the Flutter code should stay iOS-ready, but do not set up iOS builds).

**The demo must make the owner say "this is exactly what I want":**
- It looks like *their* store (logo, colours, their categories).
- A customer can find a product, add it, and pay in under 30 seconds.
- When the order is placed, it appears **live** on the admin dashboard with a sound + alert — no refresh.
- When the admin changes a banner, price, stock, fee or store timing, the app and website update **live**.

---

## 2. Users and roles

| Role | Where | What they do |
|---|---|---|
| **Customer** | Flutter Android app + Next.js website | Browse, search, cart, checkout, pay, track, reorder |
| **Admin (owner)** | Next.js `/admin` | Controls everything: catalogue, prices, stock, home screen, banners, offers, fees, timings, orders, customers, staff, settings |
| **Staff** (v1, schema now) | Next.js `/admin` with limited permissions | Accept/pack orders, update stock |
| **Delivery partner** (v1, schema now) | Next.js `/admin` mobile view | See assigned orders, mark picked up / delivered, collect COD |

Roles live in a `profiles.role` column: `customer | admin | staff | delivery`. Admin can create staff/delivery accounts and choose their permissions.

---

## 3. Demo login (demo only)

The client asked for simple ID + password login for the demo.

| Account | Login ID | Password | Where |
|---|---|---|---|
| Demo customer | `123456` | `123456` | App + website |
| Demo admin | `123456` | `123456` | Website `/admin` |

**How to implement it with Supabase Auth (email + password under the hood):**
- The login screen shows **"Login ID"** and **"Password"** fields (not "email").
- Map the ID to a synthetic email per surface:
  - customer: `{loginId}@customer.marawadekar.app`
  - admin: `{loginId}@admin.marawadekar.app`
- So the same `123456 / 123456` works on both, but they are **two different accounts** with different roles.
- Create both accounts in a **seed script that runs server-side with the service-role key** (`supabase/seed/create-demo-users.ts` or SQL via the admin API). Never create users from the client with the service key.
- `/admin` must reject any account whose `profiles.role` is not `admin`/`staff`/`delivery`, even if the password is right.
- Supabase's default minimum password length is 6, so `123456` is allowed. If the project has leaked-password protection or a stronger password policy on, turn it off **for the demo project only** and note it in the README.
- Add a visible but subtle "Demo mode" tag on login screens.
- **Before production:** replace demo login with phone OTP (see §16) and delete the demo accounts. Put this in the README's pre-launch checklist.

Also include a **"Continue as guest"** browse mode (login is only required at checkout).

---

## 4. Repo structure and tech stack

```
/
├─ assets/                  # existing: client logo etc. (reuse; copy into apps as needed)
├─ apps/
│  ├─ mobile/               # Flutter Android app
│  └─ web/                  # Next.js: storefront + /admin
├─ supabase/
│  ├─ migrations/           # SQL: tables, enums, RLS, functions, triggers
│  ├─ functions/            # Edge Functions (Deno): razorpay-create-order, razorpay-verify, razorpay-webhook, place-order
│  └─ seed/                 # seed SQL + demo users + demo catalogue
└─ README.md
```

If the repo already has a different structure, follow the existing one and tell me.

**Mobile (Flutter, latest stable):**
- State: Riverpod · Routing: go_router · Backend: `supabase_flutter` · Payments: `razorpay_flutter` · Images: `cached_network_image` · Animations: Flutter built-ins + `lottie` (optional, small files only) · Local cache: `shared_preferences` or `hive` for cart and recent searches.
- Target: Android 7.0+ (minSdk 24). Must feel fast on a ₹8–10k phone on 4G.

**Web (Next.js, latest stable, App Router):**
- TypeScript strict · Tailwind CSS · shadcn/ui for admin components · `@supabase/ssr` for auth · Razorpay Checkout.js · zod for validation · React Hook Form for admin forms · a charts library (e.g. Recharts) for the admin dashboard.
- Storefront pages are server-rendered for SEO (product and category pages get proper titles/meta, e.g. "Buy Tur Dal 1kg online in Pandharpur – Marawadekar Mall").

**Backend (Supabase):**
- Postgres + RLS · Auth · Storage (product/banner images) · Realtime (orders, settings, stock, home sections) · Edge Functions for anything that needs a secret or must be trusted (payments, price calculation, order placement).

---

## 5. UI/UX — "better than Blinkit" principles

**Brand.** Read the logo in `assets/` and derive the palette (primary, secondary, accent) from it. Store the palette in `app_settings` (§6) so the admin can tweak it; both apps read it at startup. Provide a light theme (dark theme optional for v1). Use one clean sans font with good Devanagari support (e.g. Noto Sans + Noto Sans Devanagari / Mukta) so Marathi works later.

**Speed principles (this is where we beat Blinkit):**
1. **2 taps to add, 1 tap to adjust.** "ADD" button on every product card turns into a − qty + stepper in place. No page change.
2. **Sticky cart bar** at the bottom whenever the cart is not empty: item count, total, "View cart →". Animates when an item is added.
3. **Instant search:** search bar always at the top of Home; results update as you type (debounced ~250 ms), with recent searches, popular searches (admin-set) and "did you mean" for common Marathi/Hindi/English spellings (e.g. "dal/daal/डाळ", "tel/oil/तेल") via a `search_synonyms` table.
4. **Skeleton loaders, never spinners** on lists; optimistic updates for cart.
5. **Reorder in one tap** from order history and a "Buy again" rail on Home.
6. **Clear delivery promise** at the top of Home: "Delivery in 45–60 min" or the next slot, from admin settings, plus "Store closed — order now for tomorrow 9 AM" when closed.
7. **Budget-phone friendly:** compressed images (WebP, sized thumbnails via Supabase image transforms or pre-generated sizes), lazy loading, no heavy animations, works on slow 4G, graceful offline message with retry.
8. **Big, clear text and tap targets** (min 44 px); prices always visible; MRP struck through + "₹X off" when discounted.
9. **Trust:** store address, phone, WhatsApp button, return/refund policy visible in profile and website footer.
10. **Delight, lightly:** a short success animation after order placed; subtle haptic on add-to-cart (Android).

**Must-have screens (customer):** Splash → (optional) Onboarding 2 slides → Location/area select → Home → Category → Sub-category product list → Product detail → Search → Cart → Coupons → Checkout (address, slot, payment) → Payment → Order success → Order tracking → Orders list → Order detail / reorder → Profile (addresses, wishlist, notifications, help, policies, logout) → Store-closed state → Maintenance state → Empty states for every list.

**Website** mirrors the app (same flows, responsive). Desktop layout: left category rail, product grid, right-side cart drawer.

---

## 6. Admin controls everything (server-driven UI)

The app and website are **shells** that render what the database says. Admin changes appear live (Supabase Realtime subscription + cache invalidation; fall back to refetch on app resume).

### 6.1 Store settings (`app_settings`, single row, versioned)
- Store name, tagline, logo, colours (primary/secondary/accent)
- Contact phone, WhatsApp number, email, address, map link
- Open/close hours per weekday, holiday dates, "store closed" manual switch with message
- **Maintenance mode** switch with message (app shows a friendly screen)
- Announcement bar text + colour + on/off + optional link
- Delivery promise text (e.g. "45–60 min"), slot mode on/off
- Minimum order value, delivery fee, free-delivery threshold, small-cart fee (optional), packaging fee (optional)
- Payment methods: Online (Razorpay) on/off, COD on/off, COD maximum order value
- Tax display setting (prices inclusive of GST: yes/no, informational)
- Min app version + "update required" message (force-update for the Android app)
- Policy pages (About, Terms, Privacy, Refund/Return, Delivery) — rich text
- Popular searches list, search synonyms

### 6.2 Home screen builder (`home_sections`)
Admin builds the Home screen from ordered sections (drag to reorder, toggle on/off, schedule start/end date-time, choose platform: app / web / both):
- `banner_carousel` (images + link to category/product/collection/URL)
- `category_grid` (which categories, how many columns)
- `product_rail` (manual products, a collection, "best sellers", "new arrivals", "on offer", "buy again")
- `offer_strip` (single wide banner)
- `brand_rail` (optional)
- `text_notice` (e.g. "Free delivery above ₹499")

### 6.3 Catalogue
- **Categories:** unlimited nesting is not needed — 2 levels (category → sub-category). Name (English + Marathi), icon/image, colour, sort order, active toggle.
- **Products:** name (EN + MR), description, brand, images (multiple), category + sub-category, tags, unit/variant options (e.g. 500 g / 1 kg / 5 kg, each with its own MRP, selling price, SKU, barcode, stock), max qty per order, veg/non-veg flag (where relevant), active toggle, "featured" toggle, search keywords.
- **Stock:** quantity per variant, low-stock threshold, auto "Out of stock" when 0 (shows "Notify me"), manual in/out toggle.
- **Bulk tools:** CSV/Excel import and export for products, prices and stock (with a downloadable template and a dry-run preview showing errors before saving). Bulk price edit, bulk activate/deactivate.
- **Collections:** named product groups for rails and offers (e.g. "Diwali essentials").

### 6.4 Offers
- Coupons: code, % or flat, min order, max discount, first-order only, per-user limit, total usage limit, valid from/to, active. Visible list vs hidden codes.
- Product discounts via selling price vs MRP; scheduled price changes (optional v1).

### 6.5 Delivery
- **Delivery zones:** list of serviceable areas/pincodes and/or a radius (km) from the store's lat/long; per-zone delivery fee and min order override.
- **Slots:** daily slot templates (e.g. 9–11, 11–1 …), capacity per slot, cut-off time, auto-close when full.
- Assign orders to delivery partners (v1).

### 6.6 Orders (live)
- Real-time list with sound + browser notification for every new order; tabs by status; search by order no./phone; filters by date, payment method, status.
- Order detail: items, customer, address (with map link), slot, payment status (Razorpay IDs), notes; actions: accept, mark packed, out for delivery, delivered, cancel (with reason), refund (manual note in demo), edit items (remove out-of-stock item and recalc; v1), print invoice / packing slip (PDF or print view).
- Status changes push to the customer's tracking screen live.

### 6.7 Customers
- List, search, view orders, total spent, block/unblock, notes.

### 6.8 Notifications (v1; build the admin UI + in-app inbox in the demo)
- Compose a message (title, body, image, link) → in-app notification inbox for all or a segment. Push via FCM is v1.

### 6.9 Reports dashboard (Admin home)
- Today: orders, revenue, average order value, pending orders.
- Charts: last 7/30 days revenue & orders; top products; top categories; payment-method split; new vs repeat customers.
- Low-stock list.

### 6.10 Staff & permissions (v1; schema now)
- Create staff/delivery logins, permission checkboxes (orders, catalogue, stock, offers, settings, reports).

### 6.11 Audit log
- Who changed what and when for settings, prices, stock, orders (simple `audit_log` table written by triggers).

---

## 7. Categories (seed all of these)

Seed with English + Marathi names and a sub-category list. Admin can edit/reorder/hide any of them.

1. **Fruits & Vegetables** — Fresh vegetables, Fresh fruits, Leafy & herbs, Exotic, Cut & sprouts
2. **Dairy, Bread & Eggs** — Milk, Curd & paneer, Butter & cheese, Bread & pav, Eggs
3. **Atta, Rice & Dal** — Atta & flours, Rice, Dals & pulses, Poha & rava, Jowar/bajri/millets
4. **Oil, Ghee & Masala** — Cooking oil, Ghee & vanaspati, Whole spices, Powdered masala, Salt, sugar & jaggery
5. **Dry Fruits & Seeds** — Almonds & cashews, Raisins & dates, Seeds, Mukhwas
6. **Snacks & Namkeen** — Chips, Namkeen & farsan, Popcorn & nachos
7. **Biscuits & Bakery** — Biscuits, Cookies & rusk, Cakes
8. **Sweets & Chocolates** — Chocolates, Indian sweets, Candies & mints
9. **Breakfast & Sauces** — Cereals & oats, Jam & honey, Ketchup & sauces, Pickles & papad
10. **Instant & Frozen Food** — Noodles & pasta, Ready to cook/eat, Frozen snacks, Ice cream
11. **Tea, Coffee & Beverages** — Tea, Coffee, Health drinks, Juices & soft drinks, Water & soda
12. **Pooja & Festive** — Agarbatti & dhoop, Camphor & diyas, Pooja samagri, Rangoli & decor *(important for Pandharpur)*
13. **Personal Care** — Bath & soap, Hair care, Oral care, Skin & face, Men's grooming, Feminine hygiene
14. **Baby Care** — Diapers & wipes, Baby food, Baby bath & skin
15. **Health & Wellness** — Health supplements, First-aid basics, Hygiene essentials *(no prescription medicines)*
16. **Cleaning & Household** — Detergents, Dishwash, Floor & toilet cleaners, Fresheners & repellents, Garbage bags & tissues
17. **Home & Kitchen** — Plasticware & storage, Kitchen tools, Steel utensils, Disposables
18. **Stationery & Office** — Notebooks & pens, School supplies
19. **Electricals & Batteries** — Bulbs, Batteries, Extension boards
20. **Pet Care** — Dog & cat food, Pet accessories
21. **Gifting & Combos** — Gift packs, Festive combos, Store specials

---

## 8. Customer features (detailed)

- **Location/area:** on first open, pick area from admin's zone list or use GPS; check serviceability; show "We don't deliver here yet" with WhatsApp contact if outside.
- **Home:** announcement bar, delivery promise, search, then admin-built sections (§6.2).
- **Category & listing:** sub-category tabs/rail; sort (relevance, price low–high, high–low, discount); filters (brand, price range, veg, in stock); infinite scroll with pagination.
- **Product detail:** image gallery, variant chips with price per variant, MRP/offer, stock state, qty stepper, description, "similar products" rail, share link (deep link to web URL).
- **Search:** instant results, synonyms, recent & popular searches, empty state with "Request this product" (writes to `product_requests`, visible to admin).
- **Cart:** live price & stock re-validation when opened; line items with steppers; coupon apply/remove with clear error messages; bill summary (items, discount, delivery fee, fees, total); "Add ₹X more for free delivery" progress bar; min-order warning.
- **Checkout:** address (add/edit/select, label Home/Work/Other, landmark, map pin optional), delivery slot or "ASAP", payment method (Online/COD per settings), order notes, place order.
- **Payment:** Razorpay checkout (UPI, cards, netbanking, wallets) in test mode; failure → retry or switch to COD.
- **Order success → Tracking:** status timeline (Placed → Accepted → Packed → Out for delivery → Delivered; or Cancelled), live via Realtime; call store / WhatsApp buttons.
- **Orders:** history, detail, invoice view, **reorder** (adds available items to cart, tells user what is unavailable).
- **Profile:** name, phone, addresses, wishlist, notification inbox, help & support (WhatsApp, call), policies, app version, logout, delete account request.
- **Store closed / maintenance / force-update** states per §6.1.
- **Language:** English now; all customer strings in a localisation file with Marathi keys ready (Marathi translation is v1).

---

## 9. Data model (Supabase Postgres)

Use UUID primary keys, `created_at`/`updated_at` timestamps, and `is_active` flags where relevant. Money in **integer paise**. Suggested tables (adjust if you have a better design, and explain):

- `profiles` (id = auth.users.id, role, full_name, phone, login_id, is_blocked)
- `addresses` (user_id, label, name, phone, line1, line2, landmark, area, pincode, lat, lng, zone_id, is_default)
- `app_settings` (single row; JSON columns allowed for theme/hours/policies)
- `home_sections` (type, title, config jsonb, platform, sort_order, starts_at, ends_at, is_active)
- `banners` (image_url, link_type, link_value, sort_order, starts_at, ends_at, is_active)
- `categories` (parent_id nullable, name_en, name_mr, slug, image_url, color, sort_order, is_active)
- `products` (category_id, subcategory_id, name_en, name_mr, slug, description, brand, tags[], search_keywords, is_veg, is_featured, max_qty_per_order, is_active)
- `product_images` (product_id, url, sort_order)
- `product_variants` (product_id, label e.g. "1 kg", sku, barcode, mrp_paise, price_paise, stock_qty, low_stock_threshold, is_active)
- `collections`, `collection_products`
- `coupons`, `coupon_redemptions`
- `delivery_zones` (name, pincodes[], radius_km, fee_paise, min_order_paise, is_active)
- `delivery_slots` (date, start_time, end_time, capacity, booked_count, is_active) + `slot_templates`
- `carts`, `cart_items` (server-side cart for logged-in users; local cart for guests, merged on login)
- `orders` (order_no human-friendly e.g. MM-000123, user_id, address snapshot jsonb, slot, status, payment_method, payment_status, subtotal/discount/delivery_fee/fees/total in paise, coupon_code, notes, razorpay_order_id, razorpay_payment_id, cancel_reason, assigned_to)
- `order_items` (order_id, variant_id, product snapshot: name, label, price, qty, line_total)
- `order_status_history` (order_id, status, changed_by, note, created_at)
- `payments` (order_id, provider, provider_order_id, provider_payment_id, amount_paise, status, raw jsonb)
- `wishlists`, `notifications`, `notification_reads`, `product_requests`, `search_synonyms`, `audit_log`, `staff_permissions`

**RLS (must be on for every table):**
- Customers: read active catalogue/settings/home content; read/write **only their own** profile, addresses, cart, wishlist; read only their own orders. Customers can **never** insert orders directly or change prices/status.
- Admin: full access. Staff/delivery: per `staff_permissions` (v1; demo can be admin-only).
- Use a `is_admin()` SQL helper (security definer) reading `profiles.role`.
- Storage buckets: `public-media` (public read; admin write) for product/banner images.

---

## 10. Order placement and payment flow (security-critical)

The client never decides the price. All money math happens on the server.

```
App/Web → Edge Function `place-order` (auth required)
  1. Load cart items + current prices/stock from DB (ignore any prices sent by client)
  2. Validate: store open (or slot valid), zone serviceable, min order, stock, max qty, coupon rules
  3. Compute subtotal, discount, delivery fee, fees, total (paise)
  4. Create `orders` row with status 'pending_payment' (online) or 'placed' (COD); reserve stock
  5. If online: create Razorpay order (amount = total, receipt = order_no) using KEY SECRET (server only);
     save razorpay_order_id; return {order_id, razorpay_order_id, amount, key_id}
App/Web → open Razorpay Checkout with key_id + razorpay_order_id
App/Web → Edge Function `razorpay-verify` with {razorpay_order_id, razorpay_payment_id, razorpay_signature}
  6. Verify HMAC-SHA256 signature with key secret; on success mark payment 'paid', order 'placed'
Razorpay → Edge Function `razorpay-webhook` (payment.captured / payment.failed)
  7. Verify webhook signature; idempotently update payment/order (handles app closed mid-payment)
Timeout job (pg_cron or scheduled function): 'pending_payment' orders older than ~15 min → 'cancelled', release stock
```

- Idempotency: never double-mark an order paid; use the Razorpay payment ID as a unique key.
- On payment failure: order stays `pending_payment`; user can retry or switch to COD.
- COD: order goes straight to `placed`, payment_status `cod_pending` → `cod_collected` on delivery.
- Show the admin the Razorpay IDs on the order.

---

## 11. Order status machine

`pending_payment → placed → accepted → packed → out_for_delivery → delivered`
Any state before `out_for_delivery` → `cancelled` (with reason; restock items).
Every change writes `order_status_history` and broadcasts via Realtime to the customer and admin.

---

## 12. Realtime and alerts

- Admin dashboard subscribes to new `orders` inserts → plays a sound, shows a toast and a browser notification, increments the "New" badge.
- Customer tracking screen subscribes to their order's status.
- App + web subscribe to `app_settings`, `home_sections`, `banners`, and stock changes for visible products → refresh UI without restart.
- If Realtime disconnects, fall back to refetch on resume/focus.

---

## 13. Non-functional requirements

- **Performance:** Home usable in < 2 s on 4G on a mid-range Android phone; list scrolling at 60 fps; images ≤ 100 KB for thumbnails.
- **Reliability:** every network call has loading, empty, error + retry states; no crash on bad data (null-safe parsing).
- **Security:** RLS everywhere; secrets server-only; input validation (zod on web, server-side checks in Edge Functions); rate-limit order placement per user.
- **Accessibility:** readable contrast, scalable text, labels on icons.
- **SEO (web):** server-rendered product/category pages, sitemap.xml, robots.txt, Open Graph images, local SEO text ("Online grocery delivery in Pandharpur").
- **Code quality:** lint + format configured; no dead code; small reusable components; README with setup, env vars and demo steps.

---

## 14. Environment variables

**Next.js (`apps/web/.env.local`):**
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_RAZORPAY_KEY_ID` (test key id — public by design)
- `SUPABASE_SERVICE_ROLE_KEY` (server-only, never `NEXT_PUBLIC_`)

**Supabase Edge Function secrets:**
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`

**Flutter:** pass `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `RAZORPAY_KEY_ID` via `--dart-define` (or a gitignored env file). **No secret key in the app.**

Provide `.env.example` files with placeholder values.

---

## 15. Demo seed data

- All 21 categories + sub-categories from §7.
- **~8 products per main category (~170 total)** with realistic generic Indian grocery names, variants, MRP and selling prices in INR, stock levels (a few low/out of stock to show those states). Use generic names (e.g. "Tur Dal", "Sunflower Oil 1 L", "Agarbatti – Sandal 100 g") rather than real brand trademarks where possible.
- **Images:** generate clean placeholder images (e.g. category-coloured tiles with the product name or a simple icon). No downloaded brand photos.
- 3 banners, a sample Home layout (carousel, category grid, "Daily essentials" rail, "On offer" rail, "Pooja essentials" rail, offer strip).
- 2 coupons: `WELCOME50` (₹50 off above ₹299, first order) and `MALL10` (10% off up to ₹100 above ₹499).
- Delivery zones: a few Pandharpur areas/pincodes (`413304` etc.) + radius 5 km; fee ₹20, free above ₹499, min order ₹199.
- Slots: today/tomorrow 9–11, 11–1, 4–6, 6–8.
- Store hours: 9 AM – 9 PM daily (admin-editable).
- 5 sample past orders for the demo customer (different statuses) so dashboards and order history are not empty.
- Demo users from §3.

---

## 16. Out of scope for the demo (v1 / later)

- iOS build and App Store publishing
- Phone OTP login (MSG91/Twilio) — replace demo login before launch
- Push notifications via FCM (in-app inbox only in demo)
- Billing/stock software sync (Marg/Busy etc.) — separate quote after checking their software
- Delivery partner live GPS tracking
- Marathi translations (keys ready, text later)
- Loyalty points, wallet, referral
- Play Store release build & listing (v1 deliverable)

---

## 17. Build phases and acceptance criteria

**Phase 1 — Foundation**
- Repo structure, Supabase project linked, migrations for all tables + RLS + helper functions, storage bucket, seed script (categories, products, settings, home sections, coupons, zones, slots, demo users).
- ✅ `supabase db reset` (or equivalent) recreates everything from scratch with seed data. RLS tested: demo customer cannot read another user's order or update a price.

**Phase 2 — Admin panel (web `/admin`)**
- Login (role-checked), dashboard, catalogue (categories, products, variants, images, bulk CSV import/export), stock, home builder, banners, coupons, delivery zones & slots, settings, orders (live), customers.
- ✅ Admin changes a price → it updates on the storefront without reload. New test order → sound + toast on dashboard within ~2 s.

**Phase 3 — Website storefront**
- Home (server-driven), category/listing, search, product detail, cart, checkout, Razorpay test payment, COD, order success, tracking, orders, profile.
- ✅ Full order with Razorpay test card/UPI works end to end; order shows as paid in admin with Razorpay IDs; tampering with prices in the browser does not change the charged amount.

**Phase 4 — Flutter Android app**
- All customer screens from §5/§8, same backend, Razorpay Flutter SDK, live updates, store-closed/maintenance/force-update states.
- ✅ Debug APK installs on a real Android phone; full order works; admin banner change appears on app Home within a few seconds; app stays smooth on a mid-range phone.

**Phase 5 — Polish for the client demo**
- Brand colours from logo applied everywhere, empty/error/skeleton states, success animation, app icon + splash with client logo, README with run steps.
- ✅ Run the **demo script** below end-to-end without errors.

---

## 18. Demo script (what we show the owner, ~5 minutes)

1. Open the Android app: their logo, colours and categories; delivery promise banner.
2. Search "dal" → add Tur Dal 1 kg with one tap → sticky cart bar appears.
3. Apply `WELCOME50` → see savings → checkout → pick slot → pay with Razorpay test UPI.
4. On the laptop admin dashboard: the order pops up live with a sound.
5. Admin marks it Accepted → Packed → Out for delivery → the phone's tracking screen updates live.
6. Admin changes a banner and marks a product out of stock → app and website update instantly.
7. Show the reports dashboard and the CSV product import.

---

## 19. Pre-launch checklist (after the deal — put in README)

- Remove demo accounts; switch to phone OTP; strong admin password + 2FA if available
- Razorpay **live** keys in the client's own Razorpay account (client KYC); live webhook secret
- Re-audit RLS policies; rotate all keys used during the demo
- Real product catalogue + photos from the client; real delivery zones, fees and hours
- Privacy policy, terms, refund policy reviewed by the client
- Play Store developer account in the client's name; release signing key stored safely; store listing
- Domain + hosting for the website; production Supabase project (not the demo one)
- Backups enabled; error monitoring (e.g. Sentry) on app and web
