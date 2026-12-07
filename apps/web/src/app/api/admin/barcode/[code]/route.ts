import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { isStaffRole } from "@/lib/auth-ids";

/**
 * Barcode → product details from the free Open Food/Beauty/Products Facts databases.
 * Text fields only (name, brand, pack size, category hints). We deliberately do NOT copy
 * brand product photos — the admin takes a photo of the actual pack.
 * Staff-only. Coverage of Indian products is partial; callers must handle "not found".
 */

const SOURCES = [
  { name: "Open Food Facts", url: "https://world.openfoodfacts.org" },
  { name: "Open Beauty Facts", url: "https://world.openbeautyfacts.org" },
  { name: "Open Products Facts", url: "https://world.openproductsfacts.org" },
];

const FIELDS = "product_name,product_name_en,generic_name,brands,quantity,categories_tags";
// Generic client id — no personal or client details are sent to the external service.
const USER_AGENT = "MarawadekarMallAdmin/1.0 (grocery-admin-demo)";

// Very small mapping from Open*Facts category tags → our seeded category slugs.
const CATEGORY_HINTS: Array<[RegExp, string]> = [
  [/noodle|pasta|instant|frozen|ice-cream/, "instant-frozen"],
  [/biscuit|cookie|cake|bakery|rusk/, "biscuits-bakery"],
  [/chocolate|sweet|candy|confection/, "sweets-chocolates"],
  [/chip|crisp|snack|namkeen|popcorn/, "snacks-namkeen"],
  [/tea|coffee|beverage|drink|juice|water|soda/, "tea-coffee-beverages"],
  [/milk|dairy|cheese|butter|yogurt|curd|paneer|egg/, "dairy-bread-eggs"],
  [/oil|ghee|spice|masala|salt|sugar|condiment/, "oil-ghee-masala"],
  [/flour|atta|rice|lentil|pulse|dal|cereal-grain|semolina/, "atta-rice-dal"],
  [/nut|dried-fruit|seed|almond|cashew|raisin|date/, "dry-fruits-seeds"],
  [/sauce|ketchup|jam|honey|pickle|spread|breakfast-cereal|oat/, "breakfast-sauces"],
  [/baby/, "baby-care"],
  [/shampoo|soap|toothpaste|cosmetic|skin|hair|deodorant|shaving|hygiene/, "personal-care"],
  [/detergent|cleaner|dishwash|household/, "cleaning-household"],
  [/pet|dog|cat/, "pet-care"],
  [/fruit|vegetable/, "fruits-vegetables"],
];

type OffProduct = {
  product_name?: string;
  product_name_en?: string;
  generic_name?: string;
  brands?: string;
  quantity?: string;
  categories_tags?: string[];
};

async function lookup(source: (typeof SOURCES)[number], code: string) {
  const res = await fetch(`${source.url}/api/v2/product/${code}?fields=${FIELDS}`, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    signal: AbortSignal.timeout(5000),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { status?: number; product?: OffProduct };
  if (json.status !== 1 || !json.product) return null;
  const p = json.product;
  const name = (p.product_name_en || p.product_name || p.generic_name || "").trim();
  if (!name) return null;
  const tags = (p.categories_tags ?? []).join(" ");
  const categorySlug = CATEGORY_HINTS.find(([re]) => re.test(tags))?.[1] ?? null;
  return {
    source: source.name,
    name,
    brand: (p.brands ?? "").split(",")[0]?.trim() || null,
    quantity: (p.quantity ?? "").trim() || null,
    category_slug: categorySlug,
  };
}

export async function GET(_req: Request, ctx: RouteContext<"/api/admin/barcode/[code]">) {
  const { code } = await ctx.params;
  if (!/^[0-9]{8,14}$/.test(code)) {
    return NextResponse.json({ found: false, reason: "not_a_retail_barcode" });
  }

  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  const role = (data?.claims?.app_metadata as { role?: string } | undefined)?.role;
  if (!data?.claims || !isStaffRole(role)) {
    return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  }

  const results = await Promise.allSettled(SOURCES.map((s) => lookup(s, code)));
  const hit = results.find((r) => r.status === "fulfilled" && r.value)?.status === "fulfilled"
    ? (results.find((r) => r.status === "fulfilled" && r.value) as PromiseFulfilledResult<Awaited<ReturnType<typeof lookup>>>).value
    : null;

  return NextResponse.json(hit ? { found: true, ...hit } : { found: false });
}
