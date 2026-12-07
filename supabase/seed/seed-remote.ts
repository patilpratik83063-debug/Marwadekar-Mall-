/**
 * Server-side seed runner (uses the SERVICE ROLE key — never run this in a browser or app).
 *
 *   1. Uploads supabase/seed/images/** to the `public-media` bucket
 *   2. Rewrites seed image paths ("seed/...") in the DB to public URLs
 *   3. Creates the two demo accounts (customer + admin, Login ID 123456 / password 123456)
 *   4. Gives the demo customer an address and 5 past orders (different statuses)
 *
 * Idempotent: safe to run again after `supabase db reset`.
 *
 * Run from the repo root:
 *   npm --prefix supabase/seed install
 *   npm --prefix supabase/seed run seed
 *
 * Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from apps/web/.env.local
 * (or from the environment).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..");

function loadEnvFile(path: string): void {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
loadEnvFile(join(repo, "apps", "web", ".env.local"));

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY (apps/web/.env.local).");
  process.exit(1);
}

const db: SupabaseClient = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const BUCKET = "public-media";
const MEDIA_BASE = `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/`;

export const DEMO_LOGIN_ID = "123456";
export const DEMO_PASSWORD = "123456";
const DEMO_USERS = [
  {
    email: `${DEMO_LOGIN_ID}@customer.marawadekar.app`,
    role: "customer",
    full_name: "Demo Customer",
    phone: "9000000001",
  },
  {
    email: `${DEMO_LOGIN_ID}@admin.marawadekar.app`,
    role: "admin",
    full_name: "Store Admin",
    phone: "9000000002",
  },
] as const;

function must<T>(res: { data: T; error: unknown }, what: string): T {
  if (res.error) {
    console.error(`✗ ${what}:`, res.error);
    process.exit(1);
  }
  return res.data;
}

// ---------------------------------------------------------------------------
// 1. Upload images
// ---------------------------------------------------------------------------
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

async function uploadImages(): Promise<void> {
  const root = join(here, "images");
  const files = walk(root);
  let done = 0;
  const queue = [...files];
  const worker = async () => {
    for (let f = queue.shift(); f; f = queue.shift()) {
      const key = "seed/" + relative(root, f).split("\\").join("/");
      const { error } = await db.storage.from(BUCKET).upload(key, readFileSync(f), {
        contentType: "image/webp",
        cacheControl: "31536000",
        upsert: true,
      });
      if (error) throw new Error(`upload ${key}: ${error.message}`);
      done++;
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  console.log(`✓ uploaded ${done} images`);
}

// ---------------------------------------------------------------------------
// 2. Rewrite "seed/..." paths to public URLs
// ---------------------------------------------------------------------------
async function rewriteUrls(): Promise<void> {
  const targets: Array<[string, string]> = [
    ["categories", "image_url"],
    ["product_images", "url"],
    ["banners", "image_url"],
  ];
  for (const [table, col] of targets) {
    const rows = must(
      await db.from(table).select(`id, ${col}`).like(col, "seed/%"),
      `read ${table}`,
    ) as unknown as Array<Record<string, string>>;
    for (const row of rows) {
      must(await db.from(table).update({ [col]: MEDIA_BASE + row[col] }).eq("id", row.id), `update ${table}`);
    }
    console.log(`✓ ${table}: ${rows.length} urls`);
  }

  const settings = must(await db.from("app_settings").select("logo_url").single(), "read settings") as {
    logo_url: string | null;
  };
  if (settings.logo_url?.startsWith("seed/")) {
    must(await db.from("app_settings").update({ logo_url: MEDIA_BASE + settings.logo_url }).eq("id", true), "logo");
  }

  const sections = must(
    await db.from("home_sections").select("id, config").eq("type", "offer_strip"),
    "read offer strips",
  ) as Array<{ id: string; config: Record<string, unknown> }>;
  for (const s of sections) {
    const url = s.config.image_url;
    if (typeof url === "string" && url.startsWith("seed/")) {
      must(
        await db.from("home_sections").update({ config: { ...s.config, image_url: MEDIA_BASE + url } }).eq("id", s.id),
        "offer strip",
      );
    }
  }
  console.log("✓ settings + home section urls");
}

// ---------------------------------------------------------------------------
// 3. Demo users
// ---------------------------------------------------------------------------
async function findUserByEmail(email: string): Promise<string | null> {
  for (let page = 1; page < 50; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const u = data.users.find((x) => x.email === email);
    if (u) return u.id;
    if (data.users.length < 200) return null;
  }
  return null;
}

async function ensureDemoUsers(): Promise<Record<string, string>> {
  const ids: Record<string, string> = {};
  for (const u of DEMO_USERS) {
    let id = await findUserByEmail(u.email);
    if (!id) {
      const { data, error } = await db.auth.admin.createUser({
        email: u.email,
        password: DEMO_PASSWORD,
        email_confirm: true,
        app_metadata: { role: u.role },
        user_metadata: { login_id: DEMO_LOGIN_ID, full_name: u.full_name, phone: u.phone },
      });
      if (error) throw new Error(`create ${u.email}: ${error.message}`);
      id = data.user.id;
      console.log(`✓ created ${u.role} account`);
    } else {
      await db.auth.admin.updateUserById(id, { password: DEMO_PASSWORD, app_metadata: { role: u.role } });
      console.log(`✓ ${u.role} account exists (password reset to demo value)`);
    }
    // Profile row is created by trigger; make sure role/name are right (e.g. after a db reset).
    must(
      await db.from("profiles").upsert({
        id,
        role: u.role,
        full_name: u.full_name,
        phone: u.phone,
        email: u.email,
        login_id: DEMO_LOGIN_ID,
      }),
      "profile",
    );
    ids[u.role] = id;
  }
  return ids;
}

// ---------------------------------------------------------------------------
// 4. Demo customer address + past orders
// ---------------------------------------------------------------------------
type Variant = { id: string; label: string; mrp_paise: number; price_paise: number; product_id: string };
type Product = { id: string; name_en: string; thumbnail_url: string | null; slug: string };

async function seedDemoOrders(customerId: string, adminId: string): Promise<void> {
  const existing = must(
    await db.from("orders").select("id", { count: "exact", head: false }).eq("user_id", customerId),
    "orders",
  ) as unknown[];
  if (existing.length > 0) {
    console.log("✓ demo customer already has orders — skipping");
    return;
  }

  const zone = must(
    await db.from("delivery_zones").select("id").order("sort_order").limit(1).single(),
    "zone",
  ) as { id: string };

  const address = {
    user_id: customerId,
    label: "Home",
    name: "Demo Customer",
    phone: "9000000001",
    line1: "12, Vitthal Nagar",
    line2: "Near Shivaji Chowk",
    landmark: "Opposite Gajanan Temple",
    area: "Pandharpur City",
    pincode: "413304",
    lat: 17.6781,
    lng: 75.3312,
    zone_id: zone.id,
    is_default: true,
  };
  const addr = must(await db.from("addresses").insert(address).select().single(), "address") as { id: string };
  void addr;

  const slugs = [
    "tur-dal", "sunflower-oil", "toned-milk", "sandwich-bread", "whole-wheat-atta", "sugar",
    "agarbatti-sandal", "pure-cow-ghee", "onion", "potato", "premium-tea-powder", "farm-eggs",
    "kaju-katli", "thick-poha", "pedha-kandi",
  ];
  const products = must(
    await db.from("products").select("id, name_en, thumbnail_url, slug").in("slug", slugs),
    "products",
  ) as Product[];
  const variants = must(
    await db
      .from("product_variants")
      .select("id, label, mrp_paise, price_paise, product_id")
      .in("product_id", products.map((p) => p.id))
      .order("sort_order"),
    "variants",
  ) as Variant[];
  const bySlug = new Map(products.map((p) => [p.slug, p]));
  const firstVariant = (slug: string) => {
    const p = bySlug.get(slug)!;
    return { p, v: variants.find((v) => v.product_id === p.id)! };
  };

  const DAY = 86_400_000;
  const now = Date.now();
  const plans: Array<{
    daysAgo: number;
    status: string;
    payment_method: "online" | "cod";
    payment_status: string;
    items: Array<[string, number]>;
    trail: string[];
    cancel_reason?: string;
  }> = [
    {
      daysAgo: 6, status: "delivered", payment_method: "online", payment_status: "paid",
      items: [["tur-dal", 2], ["sunflower-oil", 1], ["whole-wheat-atta", 1], ["sugar", 1]],
      trail: ["placed", "accepted", "packed", "out_for_delivery", "delivered"],
    },
    {
      daysAgo: 4, status: "delivered", payment_method: "cod", payment_status: "cod_collected",
      items: [["toned-milk", 4], ["sandwich-bread", 1], ["farm-eggs", 1], ["onion", 1], ["potato", 1]],
      trail: ["placed", "accepted", "packed", "out_for_delivery", "delivered"],
    },
    {
      daysAgo: 3, status: "cancelled", payment_method: "cod", payment_status: "cod_pending",
      items: [["kaju-katli", 1], ["pedha-kandi", 2]],
      trail: ["placed", "cancelled"], cancel_reason: "Customer requested cancellation",
    },
    {
      daysAgo: 1, status: "delivered", payment_method: "online", payment_status: "paid",
      items: [["agarbatti-sandal", 2], ["pure-cow-ghee", 1], ["pedha-kandi", 1]],
      trail: ["placed", "accepted", "packed", "out_for_delivery", "delivered"],
    },
    {
      daysAgo: 0, status: "accepted", payment_method: "cod", payment_status: "cod_pending",
      items: [["premium-tea-powder", 1], ["thick-poha", 2], ["toned-milk", 2]],
      trail: ["placed", "accepted"],
    },
  ];

  const settings = must(
    await db.from("app_settings").select("delivery_fee_paise, free_delivery_threshold_paise").single(),
    "settings",
  ) as { delivery_fee_paise: number; free_delivery_threshold_paise: number | null };

  for (const plan of plans) {
    const created = new Date(now - plan.daysAgo * DAY - 2 * 3_600_000);
    const lines = plan.items.map(([slug, qty]) => {
      const { p, v } = firstVariant(slug);
      return {
        product_id: p.id, variant_id: v.id, product_name: p.name_en, variant_label: v.label,
        image_url: p.thumbnail_url, mrp_paise: v.mrp_paise, price_paise: v.price_paise, qty,
        line_total_paise: v.price_paise * qty,
      };
    });
    const subtotal = lines.reduce((s, l) => s + l.line_total_paise, 0);
    const mrpTotal = lines.reduce((s, l) => s + l.mrp_paise * l.qty, 0);
    const fee =
      settings.free_delivery_threshold_paise !== null && subtotal >= settings.free_delivery_threshold_paise
        ? 0
        : settings.delivery_fee_paise;

    const order = must(
      await db
        .from("orders")
        .insert({
          user_id: customerId,
          customer_name: address.name,
          customer_phone: address.phone,
          address: { ...address, user_id: undefined, zone_id: undefined, is_default: undefined },
          zone_id: zone.id,
          delivery_type: "asap",
          status: plan.status,
          payment_method: plan.payment_method,
          payment_status: plan.payment_status,
          subtotal_paise: subtotal,
          mrp_total_paise: mrpTotal,
          delivery_fee_paise: fee,
          total_paise: subtotal + fee,
          platform: "app",
          stock_reserved: false,
          cancel_reason: plan.cancel_reason ?? null,
          razorpay_order_id: plan.payment_method === "online" ? `order_demo_${plan.daysAgo}${created.getTime()}` : null,
          razorpay_payment_id: plan.payment_method === "online" ? `pay_demo_${plan.daysAgo}${created.getTime()}` : null,
          placed_at: created.toISOString(),
          delivered_at: plan.status === "delivered" ? new Date(created.getTime() + 55 * 60_000).toISOString() : null,
          created_at: created.toISOString(),
        })
        .select("id, order_no")
        .single(),
      "order",
    ) as { id: string; order_no: string };

    must(await db.from("order_items").insert(lines.map((l) => ({ ...l, order_id: order.id }))), "order items");

    // Replace the auto-logged history row with a realistic timeline.
    must(await db.from("order_status_history").delete().eq("order_id", order.id), "history reset");
    must(
      await db.from("order_status_history").insert(
        plan.trail.map((status, i) => ({
          order_id: order.id,
          status,
          changed_by: i === 0 ? customerId : adminId,
          note: status === "cancelled" ? plan.cancel_reason : null,
          created_at: new Date(created.getTime() + i * 12 * 60_000).toISOString(),
        })),
      ),
      "history",
    );

    if (plan.payment_method === "online") {
      must(
        await db.from("payments").insert({
          order_id: order.id, provider: "razorpay",
          provider_order_id: `order_demo_${plan.daysAgo}${created.getTime()}`,
          provider_payment_id: `pay_demo_${plan.daysAgo}${created.getTime()}`,
          amount_paise: subtotal + fee, status: "paid", raw: { demo: true },
          created_at: created.toISOString(),
        }),
        "payment",
      );
    }
    console.log(`✓ order ${order.order_no} (${plan.status})`);
  }

  // A welcome notification in the inbox
  must(
    await db.from("notifications").insert({
      title: "Welcome to Marawadekar Mall online! 🎉",
      body: "Use code WELCOME50 to get ₹50 off your first order above ₹299.",
      created_by: adminId,
    }),
    "notification",
  );
}

async function main(): Promise<void> {
  console.log(`Seeding ${SUPABASE_URL}`);
  await uploadImages();
  await rewriteUrls();
  const ids = await ensureDemoUsers();
  await seedDemoOrders(ids.customer, ids.admin);
  const slots = must(await db.rpc("generate_delivery_slots", { p_days: 3 }), "slots");
  console.log(`✓ delivery slots generated (${slots} new)`);
  console.log("Done.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
