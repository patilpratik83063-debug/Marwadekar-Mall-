const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const inr0 = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

/** 12345 paise → "₹123.45" (drops ".00"). */
export function rupees(paise: number | null | undefined): string {
  if (paise === null || paise === undefined) return "—";
  return paise % 100 === 0 ? inr0.format(paise / 100) : inr.format(paise / 100);
}

/** "123.45" → 12345 */
export function toPaise(rupeesValue: string | number): number {
  const n = typeof rupeesValue === "number" ? rupeesValue : Number.parseFloat(rupeesValue);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

export function paiseToInput(paise: number | null | undefined): string {
  if (paise === null || paise === undefined) return "";
  return (paise / 100).toString();
}

const dateTime = new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata",
});
const dateOnly = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

export function formatDateTime(iso: string | null | undefined): string {
  return iso ? dateTime.format(new Date(iso)) : "—";
}
export function formatDate(iso: string | null | undefined): string {
  return iso ? dateOnly.format(new Date(iso)) : "—";
}

export function timeAgo(iso: string): string {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/** Supabase/Postgres error → readable text (uses our `_fail` messages when present). */
export function errorMessage(e: unknown): string {
  if (!e) return "Something went wrong.";
  if (typeof e === "string") return e;
  if (typeof e === "object" && e !== null && "message" in e && typeof e.message === "string") {
    const msg = e.message;
    if (/duplicate key.*barcode/i.test(msg)) return "This barcode is already used by another product.";
    if (/duplicate key.*slug/i.test(msg)) return "That URL name (slug) is already used. Change the name slightly.";
    if (/duplicate key.*sku/i.test(msg)) return "That SKU is already used.";
    if (/violates row-level security|permission denied/i.test(msg)) return "You don't have permission to do that.";
    return msg;
  }
  return "Something went wrong.";
}
