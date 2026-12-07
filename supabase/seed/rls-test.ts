/**
 * Phase 1 acceptance checks: RLS + core RPCs, run against the configured Supabase project.
 *   npm --prefix supabase/seed run test:rls
 * Creates a temporary second customer (deleted at the end).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readFileSync, existsSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const envPath = join(repo, "apps", "web", ".env.local");
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };

const service = createClient(URL, SERVICE, opts);
let failures = 0;
function check(name: string, ok: boolean, info?: unknown): void {
  console.log(`${ok ? "✓" : "✗"} ${name}${ok || info === undefined ? "" : "  → " + JSON.stringify(info)}`);
  if (!ok) failures++;
}

async function login(email: string, password: string): Promise<SupabaseClient> {
  const c = createClient(URL, ANON, opts);
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`login ${email}: ${error.message}`);
  return c;
}

async function main(): Promise<void> {
  const anon = createClient(URL, ANON, opts);
  const customer = await login("123456@customer.marawadekar.app", "123456");
  const admin = await login("123456@admin.marawadekar.app", "123456");
  const { data: me } = await customer.auth.getUser();
  const customerId = me.user!.id;

  // Temporary second customer with one order
  const otherEmail = `rls-test-${Date.now()}@customer.marawadekar.app`;
  const { data: other, error: oErr } = await service.auth.admin.createUser({
    email: otherEmail, password: "test-pass-123", email_confirm: true,
  });
  if (oErr) throw oErr;
  const otherId = other.user.id;
  const { data: otherOrder, error: ooErr } = await service.from("orders").insert({
    user_id: otherId, address: { line1: "x" }, status: "placed", payment_method: "cod",
    payment_status: "cod_pending", subtotal_paise: 1000, mrp_total_paise: 1000, total_paise: 1000,
  }).select("id").single();
  if (ooErr) throw ooErr;

  try {
    // --- Public reads
    const { data: prods } = await anon.from("products").select("id").limit(5);
    check("anon can read active products", (prods?.length ?? 0) > 0);
    const { data: settings } = await anon.from("app_settings").select("store_name, theme").single();
    check("anon can read app_settings", settings?.store_name === "Marawadekar Mall");
    const { data: anonOrders } = await anon.from("orders").select("id");
    check("anon cannot read orders", (anonOrders?.length ?? 0) === 0);

    // --- Customer isolation
    const { data: myOrders } = await customer.from("orders").select("id, user_id");
    check("customer sees only own orders", (myOrders ?? []).every((o) => o.user_id === customerId) && (myOrders?.length ?? 0) === 5,
      myOrders?.length);
    const { data: stolen } = await customer.from("orders").select("id").eq("id", otherOrder.id);
    check("customer cannot read another user's order", (stolen?.length ?? 0) === 0);
    const { data: stolenItems } = await customer.from("order_items").select("id").eq("order_id", otherOrder.id);
    check("customer cannot read another user's order items", (stolenItems?.length ?? 0) === 0);

    // --- Customer cannot write prices / orders / roles
    const { data: v } = await service.from("product_variants").select("id, price_paise").limit(1).single();
    const { data: upd } = await customer.from("product_variants").update({ price_paise: 100 }).eq("id", v!.id).select();
    const { data: vAfter } = await service.from("product_variants").select("price_paise").eq("id", v!.id).single();
    check("customer cannot update a price", (upd?.length ?? 0) === 0 && vAfter!.price_paise === v!.price_paise);

    const { error: insErr } = await customer.from("orders").insert({
      user_id: customerId, address: {}, status: "placed", payment_method: "cod", payment_status: "cod_pending",
      subtotal_paise: 1, mrp_total_paise: 1, total_paise: 1,
    });
    check("customer cannot insert an order directly", !!insErr);

    const { data: ordUpd } = await customer.from("orders").update({ status: "delivered" }).eq("user_id", customerId).select();
    check("customer cannot change order status", (ordUpd?.length ?? 0) === 0);

    const { error: roleErr } = await customer.from("profiles").update({ role: "admin" }).eq("id", customerId);
    const { data: prof } = await service.from("profiles").select("role").eq("id", customerId).single();
    check("customer cannot make themself admin", !!roleErr && prof!.role === "customer");

    const { error: rpcErr } = await customer.rpc("place_order", {
      p_user_id: customerId, p_items: [], p_address_id: null, p_delivery_type: "asap",
      p_slot_id: null, p_payment_method: "cod",
    });
    check("customer cannot call place_order directly", !!rpcErr);

    const { error: paidErr } = await customer.rpc("mark_order_paid", {
      p_razorpay_order_id: "x", p_razorpay_payment_id: "y", p_amount_paise: 1,
    });
    check("customer cannot call mark_order_paid", !!paidErr);

    const { data: audit } = await customer.from("audit_log").select("id").limit(1);
    check("customer cannot read audit_log", (audit?.length ?? 0) === 0);
    const { data: pays } = await customer.from("payments").select("id").limit(1);
    check("customer cannot read payments table", (pays?.length ?? 0) === 0);

    const { error: dashErr } = await customer.rpc("admin_dashboard", { p_days: 7 });
    check("customer cannot read admin dashboard", !!dashErr);

    // --- Admin
    const { data: allOrders } = await admin.from("orders").select("id");
    check("admin sees all orders", (allOrders?.length ?? 0) >= 6);
    const { data: adminUpd, error: adminUpdErr } = await admin.from("product_variants")
      .update({ price_paise: v!.price_paise }).eq("id", v!.id).select();
    check("admin can update a price", !adminUpdErr && adminUpd?.length === 1, adminUpdErr);
    const { data: dash, error: dashAdminErr } = await admin.rpc("admin_dashboard", { p_days: 7 });
    check("admin dashboard works", !dashAdminErr && Array.isArray(dash?.series), dashAdminErr);

    // --- RPCs used by the apps
    const { data: tur } = await service.from("products").select("id, product_variants(id, label, price_paise)")
      .eq("slug", "tur-dal").single();
    const kg = (tur!.product_variants as Array<{ id: string; label: string; price_paise: number }>).find((x) => x.label === "1 kg")!;
    const { data: q1 } = await customer.rpc("quote_cart", { p_items: [{ variant_id: kg.id, qty: 2 }], p_coupon_code: "WELCOME50" });
    check("quote_cart computes subtotal from DB prices", q1?.subtotal_paise === kg.price_paise * 2, q1?.subtotal_paise);
    check("WELCOME50 blocked for customer with past orders", q1?.coupon?.valid === false, q1?.coupon?.message);
    const { data: q2 } = await customer.rpc("quote_cart", { p_items: [{ variant_id: kg.id, qty: 4 }], p_coupon_code: "MALL10" });
    check("MALL10 gives 10% (cap ₹100)", q2?.discount_paise === Math.min(Math.floor(kg.price_paise * 4 * 0.1), 10000), q2?.discount_paise);
    check("free delivery above ₹499", q2?.delivery_fee_paise === 0, q2?.delivery_fee_paise);

    for (const term of ["daal", "डाळ", "tel", "agarbati"]) {
      const { data: hits } = await anon.rpc("search_products", { p_query: term, p_limit: 5 });
      check(`search "${term}" returns results`, (hits?.length ?? 0) > 0, (hits ?? []).map((h: { name_en: string }) => h.name_en));
    }
    const { data: st } = await anon.rpc("store_status");
    check("store_status returns", typeof st?.is_open === "boolean", st);
    const { data: slots } = await anon.rpc("available_slots", { p_days: 2 });
    check("available_slots returns", Array.isArray(slots), slots);
    const { data: svc } = await anon.rpc("check_serviceability", { p_pincode: "413304" });
    check("413304 is serviceable", svc?.serviceable === true, svc);
    const { data: svc2 } = await anon.rpc("check_serviceability", { p_pincode: "400001" });
    check("400001 is not serviceable", svc2?.serviceable === false, svc2);
  } finally {
    await service.from("orders").delete().eq("id", otherOrder.id);
    await service.auth.admin.deleteUser(otherId);
  }

  console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) FAILED.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
