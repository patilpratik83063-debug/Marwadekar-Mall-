# Marawadekar Mall — Web (storefront + admin panel)

Next.js 16 (App Router, TypeScript strict, Tailwind v4, shadcn/ui on Base UI) on Supabase.

- `/admin` — admin panel (Phase 2, done)
- `/` — customer storefront (Phase 3)

## Run locally

```bash
cp .env.example .env.local   # fill in values (see below)
npm install
npm run dev                  # http://localhost:3000/admin
```

Demo admin login: **Login ID `123456` / password `123456`** (demo only — see the root README pre-launch checklist).

| Script | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript |

`predev`/`prebuild` copy the barcode-scanner WASM (`zxing_reader.wasm`) into `public/vendor/` so the scanner never loads code from a CDN.

## Environment variables

| Name | Where | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | browser + server | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | browser + server | anon/public key (RLS protects data) |
| `SUPABASE_SERVICE_ROLE_KEY` | **server only** | Used only by the "create staff login" server action. Never prefix with `NEXT_PUBLIC_`. |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | browser | Razorpay **test** key id (public by design) |

## Deploy to Vercel

1. Import the GitHub repo in Vercel.
2. **Root Directory: `apps/web`** (Framework preset: Next.js — detected automatically).
3. Add the four environment variables above (Production + Preview).
4. Deploy. Open `https://<your-app>.vercel.app/admin`.
5. In Supabase → Authentication → URL Configuration, set **Site URL** to your Vercel URL.

The camera barcode scanner needs HTTPS — Vercel provides it. Handheld USB/Bluetooth scanners work everywhere.

## Admin panel features

- **Live orders** — new orders appear instantly with a chime, toast and browser notification; status flow Accept → Packed → Out for delivery → Delivered; cancel with reason (auto-restock); printable invoice/packing slip.
- **Dashboard** — today's orders/revenue/AOV, 7/30-day revenue chart, top products & categories, payment split, new vs repeat customers, low stock.
- **Scan & Add** — scan with phone camera, handheld scanner or type: known products open instantly (stock top-up, price edit); new products are pre-filled from Open Food/Beauty/Products Facts when available (text only — no brand photos copied); continuous scan-to-restock mode.
- **Catalogue** — products with sizes/variants (MRP, price, stock, barcode, SKU), photos (auto-compressed WebP), categories (2 levels, EN + मराठी), collections, stock grid, bulk show/hide and bulk price change.
- **Import / Export** — CSV or Excel with dry-run preview; understands billing-software headers (Item Name, Sale Rate, Closing Stock, EAN…).
- **Storefront control** — home screen builder (ordered, scheduled sections), banners, coupons, delivery zones & slots, store settings (hours, holidays, closed/maintenance switches, fees, payment methods, policies, theme colours, force-update version).
- **People** — customers (orders, notes, block), staff logins with permissions, in-app notifications, product requests, audit log.

Permissions are enforced by Postgres RLS; the UI only hides what a role can't use.
