/**
 * Catalogue import/export helpers (CSV + Excel). Accepts our template and common billing-software
 * export headers (Marg, Busy, Tally-style: "Item Name", "Sale Rate", "Closing Stock", "EAN" …).
 *
 * Matching an existing size/variant, in order: barcode → SKU → product slug + size → name + size.
 */
import type { Category } from "@/lib/types";

export const TEMPLATE_COLUMNS = [
  "product_slug", "name_en", "name_mr", "brand", "category", "subcategory", "variant_label",
  "barcode", "sku", "mrp", "price", "stock", "low_stock_threshold", "is_active", "is_veg",
  "description", "search_keywords",
] as const;
export type Column = (typeof TEMPLATE_COLUMNS)[number];
export type RawRow = Partial<Record<Column, string>>;

const ALIASES: Record<string, Column> = {
  productslug: "product_slug", slug: "product_slug",
  name: "name_en", nameen: "name_en", productname: "name_en", itemname: "name_en", item: "name_en", itemdescription: "name_en", product: "name_en",
  namemr: "name_mr", marathiname: "name_mr",
  brand: "brand", company: "brand", manufacturer: "brand", mfr: "brand",
  category: "category", group: "category", itemgroup: "category", department: "category",
  subcategory: "subcategory", subgroup: "subcategory",
  variantlabel: "variant_label", size: "variant_label", pack: "variant_label", packsize: "variant_label", unit: "variant_label", uom: "variant_label", weight: "variant_label",
  barcode: "barcode", ean: "barcode", ean13: "barcode", upc: "barcode", itemcode: "barcode", gtin: "barcode",
  sku: "sku", code: "sku", productcode: "sku",
  mrp: "mrp", maxretailprice: "mrp",
  price: "price", sellingprice: "price", salerate: "price", saleprice: "price", rate: "price", sp: "price", ourprice: "price",
  stock: "stock", qty: "stock", quantity: "stock", closingstock: "stock", currentstock: "stock", balanceqty: "stock", stockqty: "stock",
  lowstockthreshold: "low_stock_threshold", reorderlevel: "low_stock_threshold", minstock: "low_stock_threshold",
  isactive: "is_active", active: "is_active", status: "is_active",
  isveg: "is_veg", veg: "is_veg", vegnonveg: "is_veg",
  description: "description", details: "description",
  searchkeywords: "search_keywords", keywords: "search_keywords",
};

export function normaliseHeader(h: string): Column | null {
  const key = h.toLowerCase().replace(/[^a-z0-9]/g, "");
  return (TEMPLATE_COLUMNS as readonly string[]).includes(h.trim()) ? (h.trim() as Column) : (ALIASES[key] ?? null);
}

export function rowsFromTable(table: unknown[][]): { rows: RawRow[]; unknownHeaders: string[] } {
  const [header, ...body] = table;
  if (!header) return { rows: [], unknownHeaders: [] };
  const map = header.map((h) => normaliseHeader(String(h ?? "")));
  const unknownHeaders = header.filter((_, i) => !map[i]).map((h) => String(h ?? "")).filter(Boolean);
  const rows = body
    .filter((r) => r.some((c) => c !== null && c !== undefined && String(c).trim() !== ""))
    .map((r) => {
      const out: RawRow = {};
      map.forEach((col, i) => {
        if (col && r[i] !== null && r[i] !== undefined) out[col] = String(r[i]).trim();
      });
      return out;
    });
  return { rows, unknownHeaders };
}

function money(v: string | undefined): number | null {
  if (v === undefined || v === "") return null;
  const n = Number.parseFloat(v.replace(/[₹,\s]/g, ""));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : Number.NaN;
}
function int(v: string | undefined): number | null {
  if (v === undefined || v === "") return null;
  const n = Number.parseFloat(v.replace(/[,\s]/g, ""));
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : Number.NaN;
}
function bool(v: string | undefined): boolean | null {
  if (v === undefined || v === "") return null;
  return /^(1|y|yes|true|active|on)$/i.test(v.trim());
}
function veg(v: string | undefined): boolean | null | undefined {
  if (v === undefined || v === "") return undefined;
  if (/^(veg|v|yes|true|1)$/i.test(v.trim())) return true;
  if (/^(non-?veg|nv|no|false|0)$/i.test(v.trim())) return false;
  return null;
}

export type ExistingVariant = {
  id: string; product_id: string; label: string; barcode: string | null; sku: string | null;
  product_slug: string; product_name: string;
};

export type PlannedRow = {
  line: number;
  raw: RawRow;
  action: "create_product" | "add_variant" | "update" | "error";
  errors: string[];
  variantId?: string;
  productId?: string;
  productKey?: string;
  categoryId?: string;
  subcategoryId?: string | null;
  values: {
    name_en?: string; name_mr?: string | null; brand?: string | null; label?: string; barcode?: string | null; sku?: string | null;
    mrp_paise?: number | null; price_paise?: number | null; stock_qty?: number | null; low_stock_threshold?: number | null;
    is_active?: boolean | null; is_veg?: boolean | null; description?: string; search_keywords?: string; slug?: string;
  };
};

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

export function planImport(rows: RawRow[], categories: Category[], existing: ExistingVariant[]): PlannedRow[] {
  const top = categories.filter((c) => !c.parent_id);
  const findCat = (v: string | undefined, parentId?: string) => {
    if (!v) return undefined;
    const n = norm(v);
    const pool = parentId ? categories.filter((c) => c.parent_id === parentId) : top;
    return pool.find((c) => c.slug === n || norm(c.name_en) === n || c.slug.endsWith(`--${n}`) || norm(c.name_mr ?? "") === n);
  };
  const byBarcode = new Map(existing.filter((e) => e.barcode).map((e) => [e.barcode!, e]));
  const bySku = new Map(existing.filter((e) => e.sku).map((e) => [e.sku!.toLowerCase(), e]));
  const bySlugLabel = new Map(existing.map((e) => [`${e.product_slug}|${norm(e.label)}`, e]));
  const byNameLabel = new Map(existing.map((e) => [`${norm(e.product_name)}|${norm(e.label)}`, e]));
  const productBySlug = new Map(existing.map((e) => [e.product_slug, e.product_id]));
  const productByName = new Map(existing.map((e) => [norm(e.product_name), e.product_id]));
  const seenBarcodes = new Map<string, number>();
  const newProducts = new Set<string>();

  return rows.map((raw, idx) => {
    const line = idx + 2;
    const errors: string[] = [];
    const mrp = money(raw.mrp);
    const price = money(raw.price);
    const stock = int(raw.stock);
    const low = int(raw.low_stock_threshold);
    if (Number.isNaN(mrp)) errors.push("MRP is not a number");
    if (Number.isNaN(price)) errors.push("Price is not a number");
    if (Number.isNaN(stock)) errors.push("Stock is not a whole number");
    if (Number.isNaN(low)) errors.push("Low-stock threshold is not a whole number");
    const barcode = raw.barcode?.replace(/\s/g, "") || null;
    if (barcode && !/^[0-9A-Za-z\-.]{4,32}$/.test(barcode)) errors.push("Barcode has invalid characters");
    if (barcode) {
      if (seenBarcodes.has(barcode)) errors.push(`Same barcode as line ${seenBarcodes.get(barcode)}`);
      else seenBarcodes.set(barcode, line);
    }

    const match =
      (barcode && byBarcode.get(barcode)) ||
      (raw.sku && bySku.get(raw.sku.toLowerCase())) ||
      (raw.product_slug && raw.variant_label && bySlugLabel.get(`${raw.product_slug}|${norm(raw.variant_label)}`)) ||
      (raw.name_en && raw.variant_label && byNameLabel.get(`${norm(raw.name_en)}|${norm(raw.variant_label)}`)) ||
      undefined;

    const values: PlannedRow["values"] = {
      name_en: raw.name_en, name_mr: raw.name_mr || undefined, brand: raw.brand || undefined, label: raw.variant_label,
      barcode, sku: raw.sku || null, mrp_paise: mrp, price_paise: price, stock_qty: stock, low_stock_threshold: low,
      is_active: bool(raw.is_active), is_veg: veg(raw.is_veg), description: raw.description, search_keywords: raw.search_keywords,
    };

    if (match) {
      const effMrp = mrp ?? undefined;
      if (effMrp !== undefined && price !== null && !Number.isNaN(price) && price > effMrp) errors.push("Price is more than MRP");
      return { line, raw, action: errors.length ? "error" : "update", errors, variantId: match.id, productId: match.product_id, values };
    }

    // New size or new product
    if (!raw.name_en) errors.push("name_en (product name) is required for new products");
    if (!raw.variant_label) errors.push("variant_label (size, e.g. 1 kg) is required");
    if (mrp === null) errors.push("MRP is required for new products");
    if (price === null) errors.push("Price is required for new products");
    if (mrp !== null && price !== null && !Number.isNaN(mrp) && !Number.isNaN(price) && price > mrp) errors.push("Price is more than MRP");

    const existingProductId =
      (raw.product_slug && productBySlug.get(raw.product_slug)) || (raw.name_en && productByName.get(norm(raw.name_en))) || undefined;
    if (existingProductId) {
      return { line, raw, action: errors.length ? "error" : "add_variant", errors, productId: existingProductId, values };
    }

    const cat = findCat(raw.category);
    if (!cat) errors.push(raw.category ? `Category "${raw.category}" not found` : "category is required for new products");
    const sub = cat ? findCat(raw.subcategory, cat.id) : undefined;
    if (raw.subcategory && cat && !sub) errors.push(`Sub-category "${raw.subcategory}" not found under ${cat.name_en}`);
    const productKey = raw.product_slug || norm(raw.name_en ?? "");
    const action = newProducts.has(productKey) ? "add_variant" : "create_product";
    if (!errors.length) newProducts.add(productKey);
    return {
      line, raw, action: errors.length ? "error" : action, errors, productKey,
      categoryId: cat?.id, subcategoryId: sub?.id ?? null, values: { ...values, slug: raw.product_slug },
    };
  });
}
