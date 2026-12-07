# Marawadekar Mall — Online Grocery Platform (demo → v1)

Android app (Flutter) + website & admin panel (Next.js) on Supabase, for Marawadekar Mall,
Station Road, Pandharpur. Built by Spectraon. See `PRD.md` for the full spec.

```
assets/                 client logo (assets/logo_candidates/logo.png)
apps/mobile/            Flutter Android app            (Phase 4)
apps/web/               Next.js storefront + /admin    (Phases 2–3)
supabase/
  migrations/           tables, enums, RLS, functions, triggers, storage, realtime, cron
  functions/            Edge Functions (place-order, razorpay-*)   (Phase 3)
  seed/                 SQL seeds, placeholder images, seed + RLS test scripts
```

## Status

| Phase | What | Status |
|---|---|---|
| 1 | Supabase schema, RLS, seed data, demo users | ✅ done (hosted project) |
| 2 | Admin panel (`apps/web/admin`) incl. barcode Scan & Add | ✅ done — see `apps/web/README.md` |
| 3 | Website storefront + Razorpay | — |
| 4 | Flutter Android app | in progress |
| 5 | Demo polish | — |

## Environment

Secrets are only in gitignored files. Copy the examples and fill them in:

| File | Contains |
|---|---|
| `apps/web/.env.local` (from `.env.example`) | Supabase URL + anon key, **service-role key (server only)**, Razorpay **test key id** |
| `supabase/.env` (from `.env.example`) | project ref, DB password, Supabase access token (CLI), Razorpay key id/secret, webhook secret — pushed as Edge Function secrets |

The Razorpay **key secret** and Supabase **service-role key** never go into the Flutter app or any browser code.

## Backend setup (Phase 1)

Requires Node 20+ and Python 3 with Pillow (only to regenerate placeholder images).

```bash
# load CLI credentials
set -a; . supabase/.env; set +a

# link + apply schema
npx supabase link --project-ref "$SUPABASE_PROJECT_REF" -p "$SUPABASE_DB_PASSWORD"
npx supabase db push --remote "$SUPABASE_PROJECT_REF" --include-seed -p "$SUPABASE_DB_PASSWORD"

# images, demo users, sample orders (uses the service-role key from apps/web/.env.local)
npm --prefix supabase/seed install
npm --prefix supabase/seed run seed

# acceptance checks (RLS + pricing + search)
npm --prefix supabase/seed run test:rls
```

Rebuild everything from scratch (wipes the demo DB, then re-seeds):

```bash
npx supabase db reset --remote "$SUPABASE_PROJECT_REF" -p "$SUPABASE_DB_PASSWORD"
npm --prefix supabase/seed run seed
```

Regenerate the catalogue SQL + placeholder images after editing `supabase/seed/tools/catalogue_data.py`:

```bash
npm --prefix supabase/seed run build-assets
```

### Key design decisions

- **Money in integer paise** everywhere.
- **All pricing happens in Postgres** (`_build_quote`). The cart screen calls `quote_cart` and the
  `place-order` Edge Function calls `place_order` (service role only) — same code, so the bill shown
  is exactly the amount charged. Clients send only variant ids + quantities. `place_order` runs in one
  transaction with row locks: no overselling, no over-booked slots.
- **Order status machine** enforced by trigger: forward-only, cancel only before `out_for_delivery`;
  cancelling restocks items, frees the slot and releases the coupon. Every change is written to
  `order_status_history` and broadcast over Realtime.
- **Payments** are idempotent (`mark_order_paid` keyed on the Razorpay payment id). Unpaid online
  orders are auto-cancelled after 15 min by pg_cron (`mm-cancel-stale-orders`).
- **Search** uses trigram matching + `search_synonyms` (dal/daal/डाळ, tel/oil/तेल …).
- **Images** are stored as public URLs in the `public-media` bucket. Seed images are original
  placeholder tiles (category colour + icon + name); the admin uploads real photos later.

## Demo login (demo only)

| Account | Login ID | Password | Where |
|---|---|---|---|
| Demo customer | `123456` | `123456` | App + website |
| Demo admin | `123456` | `123456` | Website `/admin` |

Mapped to `123456@customer.marawadekar.app` / `123456@admin.marawadekar.app` in Supabase Auth.
Created by `supabase/seed/seed-remote.ts` with the service-role key. The project uses Supabase's
default 6-character minimum password; leaked-password protection is off for this demo project only.

## Pre-launch checklist (after the deal)

- [ ] Remove demo accounts; switch to phone OTP; strong admin password + 2FA if available
- [ ] **Rotate everything used during the demo**: Supabase access token, DB password, service-role key, Razorpay test keys (some were shared in chat)
- [ ] Razorpay **live** keys in the client's own Razorpay account (client KYC); live webhook secret
- [ ] Re-audit RLS policies
- [ ] Real product catalogue + photos from the client; real delivery zones, fees and hours
- [ ] Privacy policy, terms, refund policy reviewed by the client
- [ ] Play Store developer account in the client's name; release signing key stored safely; store listing
- [ ] Domain + hosting for the website; production Supabase project (not the demo one)
- [ ] Backups enabled; error monitoring (e.g. Sentry) on app and web
- [ ] High-resolution logo (1024 px PNG or SVG) for the app icon / splash

## Deploy the web app (Vercel)

Import this repo in Vercel and set **Root Directory = `apps/web`**, then add the env vars listed in
`apps/web/README.md`. Supabase migrations are applied separately with the CLI (see Backend setup).

## Demo script note

Step 3 of the demo script uses **`MALL10`** (10% off above ₹499) because `WELCOME50` is first-order-only
and the demo customer already has past orders. To demo `WELCOME50`, switch off "First order only" in
Admin → Coupons before the meeting.
