"use client";

import { useDeferredValue, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Package, Plus, ScanBarcode, Search } from "lucide-react";
import { toast } from "sonner";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useCategories } from "@/hooks/use-categories";
import { errorMessage, rupees } from "@/lib/format";
import type { Product, Variant } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, ErrorState, Field, ListSkeleton, NativeSelect, PageHeader, Pill } from "@/components/admin/common";
import { BarcodeScannerDialog, useKeyboardScanner } from "@/components/admin/barcode-scanner";

type ProductRow = Product & { product_variants: Pick<Variant, "id" | "label" | "stock_qty" | "barcode" | "price_paise" | "mrp_paise">[] };

const PAGE = 40;

export default function ProductsPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const cats = useCategories();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [stock, setStock] = useState("");
  const [status, setStatus] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [scanOpen, setScanOpen] = useState(false);
  const [bulkPriceOpen, setBulkPriceOpen] = useState(false);
  const q = useDeferredValue(search.trim());

  const products = useQuery({
    queryKey: ["products", "list", q, category, stock, status, limit],
    queryFn: async () => {
      const db = supabaseBrowser();
      let query = db
        .from("products")
        .select("*, product_variants(id, label, stock_qty, barcode, price_paise, mrp_paise)")
        .order("updated_at", { ascending: false })
        .limit(limit);
      if (q) {
        const safe = q.replace(/[%,()]/g, "");
        if (/^\d{6,14}$/.test(safe)) {
          const { data: v } = await db.from("product_variants").select("product_id").eq("barcode", safe);
          query = query.in("id", (v ?? []).map((x) => x.product_id).concat(["00000000-0000-0000-0000-000000000000"]));
        } else {
          query = query.ilike("search_text", `%${safe.toLowerCase()}%`);
        }
      }
      if (category) query = query.or(`category_id.eq.${category},subcategory_id.eq.${category}`);
      if (stock === "out") query = query.eq("in_stock", false);
      if (stock === "in") query = query.eq("in_stock", true);
      if (status === "active") query = query.eq("is_active", true);
      if (status === "hidden") query = query.eq("is_active", false);
      if (status === "featured") query = query.eq("is_featured", true);
      const { data, error } = await query;
      if (error) throw error;
      return data as unknown as ProductRow[];
    },
  });

  const toggleActive = useMutation({
    mutationFn: async ({ ids, active }: { ids: string[]; active: boolean }) => {
      const { error } = await supabaseBrowser().from("products").update({ is_active: active }).in("id", ids);
      if (error) throw error;
    },
    onSuccess: (_d, v) => {
      toast.success(v.active ? "Shown in store" : "Hidden from store");
      setSelected(new Set());
      void qc.invalidateQueries({ queryKey: ["products"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  async function openByBarcode(code: string) {
    const { data } = await supabaseBrowser().from("product_variants").select("product_id").eq("barcode", code).maybeSingle();
    if (data) router.push(`/admin/products/${data.product_id}`);
    else router.push(`/admin/scan?code=${encodeURIComponent(code)}`);
  }
  useKeyboardScanner(openByBarcode);

  const rows = products.data ?? [];
  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));

  return (
    <>
      <PageHeader
        title="Products"
        description="Tip: scan any barcode on this page with a handheld scanner to open that product."
        actions={
          <>
            <Button variant="outline" onClick={() => setScanOpen(true)}>
              <ScanBarcode /> Scan
            </Button>
            <Button render={<Link href="/admin/products/new" />}>
              <Plus /> Add product
            </Button>
          </>
        }
      />

      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_200px_140px_140px]">
        <div className="relative">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search name, brand, keyword or barcode" className="pl-8" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <NativeSelect value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
          <option value="">All categories</option>
          {cats.data?.tree.map((c) => (
            <optgroup key={c.id} label={c.name_en}>
              <option value={c.id}>All {c.name_en}</option>
              {c.children.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name_en}
                </option>
              ))}
            </optgroup>
          ))}
        </NativeSelect>
        <NativeSelect value={stock} onChange={(e) => setStock(e.target.value)} aria-label="Stock">
          <option value="">Any stock</option>
          <option value="in">In stock</option>
          <option value="out">Out of stock</option>
        </NativeSelect>
        <NativeSelect value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          <option value="">Any status</option>
          <option value="active">Shown in store</option>
          <option value="hidden">Hidden</option>
          <option value="featured">Featured</option>
        </NativeSelect>
      </div>

      {selected.size > 0 ? (
        <div className="sticky top-16 z-10 mb-3 flex flex-wrap items-center gap-2 rounded-xl border bg-brand-soft p-2 text-sm">
          <span className="px-2 font-medium">{selected.size} selected</span>
          <Button size="sm" variant="outline" onClick={() => toggleActive.mutate({ ids: [...selected], active: true })}>
            Show in store
          </Button>
          <Button size="sm" variant="outline" onClick={() => toggleActive.mutate({ ids: [...selected], active: false })}>
            Hide
          </Button>
          <Button size="sm" variant="outline" onClick={() => setBulkPriceOpen(true)}>
            Change prices
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
            Clear
          </Button>
        </div>
      ) : null}

      {products.error ? (
        <ErrorState error={products.error} onRetry={() => products.refetch()} />
      ) : !products.data ? (
        <ListSkeleton />
      ) : rows.length === 0 ? (
        <EmptyState icon={<Package />} title="No products found">
          <Link href="/admin/products/new" className="text-brand hover:underline">Add a product</Link> or{" "}
          <Link href="/admin/scan" className="text-brand hover:underline">scan a barcode</Link>.
        </EmptyState>
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="flex items-center gap-3 border-b bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground">
            <Checkbox
              checked={allSelected}
              onCheckedChange={(v) => setSelected(v ? new Set(rows.map((r) => r.id)) : new Set())}
              aria-label="Select all"
            />
            <span className="flex-1">Product</span>
            <span className="hidden w-28 sm:block">Price</span>
            <span className="hidden w-24 sm:block">Stock</span>
            <span className="w-14 text-right">Visible</span>
          </div>
          <ul className="divide-y">
            {rows.map((p) => {
              const total = p.product_variants.reduce((s, v) => s + v.stock_qty, 0);
              const cat = cats.data?.byId.get(p.subcategory_id ?? p.category_id);
              return (
                <li key={p.id} className={cn("flex items-center gap-3 px-4 py-2.5", !p.is_active && "opacity-60")}>
                  <Checkbox
                    checked={selected.has(p.id)}
                    onCheckedChange={(v) => {
                      const next = new Set(selected);
                      if (v) next.add(p.id);
                      else next.delete(p.id);
                      setSelected(next);
                    }}
                    aria-label={`Select ${p.name_en}`}
                  />
                  <Link href={`/admin/products/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                    {p.thumbnail_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.thumbnail_url} alt="" className="size-11 shrink-0 rounded-lg border object-cover" loading="lazy" />
                    ) : (
                      <div className="size-11 shrink-0 rounded-lg bg-muted" />
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {p.name_en} {p.is_featured ? <span className="text-amber-500">★</span> : null}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {cat?.name_en} · {p.product_variants.map((v) => v.label).join(", ")}
                        {p.product_variants.some((v) => v.barcode) ? " · ▮▯▮" : ""}
                      </p>
                    </div>
                  </Link>
                  <span className="hidden w-28 text-sm tabular-nums sm:block">
                    {rupees(p.min_price_paise)}
                    {p.max_discount_pct > 0 ? <span className="ml-1 text-xs text-emerald-700">{p.max_discount_pct}% off</span> : null}
                  </span>
                  <span className="hidden w-24 sm:block">
                    {!p.in_stock ? <Pill tone="red">Out of stock</Pill> : total <= 5 ? <Pill tone="amber">{total} left</Pill> : <span className="text-sm tabular-nums">{total}</span>}
                  </span>
                  <span className="flex w-14 justify-end">
                    <Switch
                      checked={p.is_active}
                      onCheckedChange={(v) => toggleActive.mutate({ ids: [p.id], active: v })}
                      aria-label="Visible in store"
                    />
                  </span>
                </li>
              );
            })}
          </ul>
          {rows.length >= limit ? (
            <div className="border-t p-3 text-center">
              <Button variant="outline" size="sm" onClick={() => setLimit((l) => l + PAGE)}>
                Load more
              </Button>
            </div>
          ) : null}
        </div>
      )}

      <BarcodeScannerDialog open={scanOpen} onOpenChange={setScanOpen} onDetected={openByBarcode} />
      <BulkPriceDialog
        open={bulkPriceOpen}
        onOpenChange={setBulkPriceOpen}
        productIds={[...selected]}
        onDone={() => {
          setSelected(new Set());
          void qc.invalidateQueries({ queryKey: ["products"] });
        }}
      />
    </>
  );
}

function BulkPriceDialog({
  open,
  onOpenChange,
  productIds,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  productIds: string[];
  onDone: () => void;
}) {
  const [mode, setMode] = useState<"pct_off_mrp" | "increase_pct" | "decrease_pct">("pct_off_mrp");
  const [value, setValue] = useState("5");
  const [busy, setBusy] = useState(false);

  async function apply() {
    const pct = Number.parseFloat(value);
    if (!Number.isFinite(pct) || pct < 0 || pct > 90) {
      toast.error("Enter a percentage between 0 and 90.");
      return;
    }
    setBusy(true);
    try {
      const db = supabaseBrowser();
      const { data: variants, error } = await db.from("product_variants").select("id, mrp_paise, price_paise").in("product_id", productIds);
      if (error) throw error;
      for (const v of variants ?? []) {
        let price =
          mode === "pct_off_mrp"
            ? v.mrp_paise * (1 - pct / 100)
            : mode === "increase_pct"
              ? v.price_paise * (1 + pct / 100)
              : v.price_paise * (1 - pct / 100);
        price = Math.min(v.mrp_paise, Math.max(0, Math.round(price / 100) * 100));
        const { error: upErr } = await db.from("product_variants").update({ price_paise: price }).eq("id", v.id);
        if (upErr) throw upErr;
      }
      toast.success(`Updated ${variants?.length ?? 0} prices`);
      onOpenChange(false);
      onDone();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change prices for {productIds.length} products</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-[1fr_100px] gap-3">
          <Field label="How">
            <NativeSelect value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
              <option value="pct_off_mrp">Set selling price = MRP minus %</option>
              <option value="increase_pct">Increase selling price by %</option>
              <option value="decrease_pct">Decrease selling price by %</option>
            </NativeSelect>
          </Field>
          <Field label="%">
            <Input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
          </Field>
        </div>
        <p className="text-xs text-muted-foreground">Prices are rounded to the nearest rupee and never go above MRP. Changes show in the app instantly.</p>
        <DialogFooter>
          <Button onClick={apply} disabled={busy}>
            Apply
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
