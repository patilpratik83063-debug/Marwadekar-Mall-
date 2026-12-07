"use client";

import { useDeferredValue, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Boxes, ScanBarcode, Search } from "lucide-react";
import { toast } from "sonner";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/format";
import type { Variant } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { EmptyState, ErrorState, ListSkeleton, NativeSelect, PageHeader, Pill } from "@/components/admin/common";

type StockRow = Variant & { products: { id: string; name_en: string; thumbnail_url: string | null } };

export default function StockPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("low");
  const q = useDeferredValue(search.trim());

  const rows = useQuery({
    queryKey: ["products", "stock", q, filter],
    queryFn: async () => {
      const db = supabaseBrowser();
      let query = db
        .from("product_variants")
        .select("*, products!inner(id, name_en, thumbnail_url, search_text)")
        .order("stock_qty")
        .limit(200);
      if (q) {
        const safe = q.replace(/[%,()]/g, "").toLowerCase();
        query = /^\d{6,14}$/.test(safe) ? query.eq("barcode", safe) : query.ilike("products.search_text", `%${safe}%`);
      }
      if (filter === "out") query = query.or("stock_qty.eq.0,manual_out_of_stock.eq.true");
      const { data, error } = await query;
      if (error) throw error;
      let list = data as unknown as StockRow[];
      if (filter === "low") list = list.filter((v) => v.stock_qty <= v.low_stock_threshold);
      return list;
    },
  });

  const update = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<Variant> }) => {
      const { error } = await supabaseBrowser().from("product_variants").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Stock updated");
      void qc.invalidateQueries({ queryKey: ["products"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <>
      <PageHeader
        title="Stock"
        description="Type a new quantity and press Enter. Out-of-stock items show 'Notify me' in the app automatically."
        actions={
          <Button variant="outline" render={<Link href="/admin/scan" />}>
            <ScanBarcode /> Scan to restock
          </Button>
        }
      />
      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_200px]">
        <div className="relative">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search product or barcode" className="pl-8" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <NativeSelect value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="low">Low stock</option>
          <option value="out">Out of stock</option>
          <option value="all">All items</option>
        </NativeSelect>
      </div>

      {rows.error ? (
        <ErrorState error={rows.error} onRetry={() => rows.refetch()} />
      ) : !rows.data ? (
        <ListSkeleton />
      ) : rows.data.length === 0 ? (
        <EmptyState icon={<Boxes />} title={filter === "low" ? "Nothing is running low 🎉" : "No items found"} />
      ) : (
        <div className="divide-y rounded-xl border bg-card">
          {rows.data.map((v) => (
            <div key={v.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
              {v.products.thumbnail_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={v.products.thumbnail_url} alt="" className="size-10 rounded-lg border object-cover" loading="lazy" />
              ) : (
                <div className="size-10 rounded-lg bg-muted" />
              )}
              <Link href={`/admin/products/${v.products.id}`} className="min-w-0 flex-1 hover:underline">
                <p className="truncate text-sm font-medium">{v.products.name_en}</p>
                <p className="text-xs text-muted-foreground">
                  {v.label}
                  {v.barcode ? ` · ${v.barcode}` : ""}
                </p>
              </Link>
              {v.stock_qty === 0 || v.manual_out_of_stock ? (
                <Pill tone="red">Out</Pill>
              ) : v.stock_qty <= v.low_stock_threshold ? (
                <Pill tone="amber">Low</Pill>
              ) : null}
              <form
                className="flex items-center gap-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  const val = Number.parseInt(new FormData(e.currentTarget).get("qty") as string, 10);
                  if (Number.isFinite(val) && val >= 0 && val !== v.stock_qty) update.mutate({ id: v.id, patch: { stock_qty: val } });
                }}
              >
                <Input
                  name="qty"
                  key={v.stock_qty}
                  defaultValue={v.stock_qty}
                  inputMode="numeric"
                  className={cn("h-8 w-20 text-right tabular-nums", v.stock_qty === 0 && "border-destructive")}
                  aria-label={`Stock for ${v.products.name_en} ${v.label}`}
                />
                <Button type="submit" size="sm" variant="outline">
                  Set
                </Button>
              </form>
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <Switch
                  size="sm"
                  checked={!v.manual_out_of_stock}
                  onCheckedChange={(on) => update.mutate({ id: v.id, patch: { manual_out_of_stock: !on } })}
                />
                Selling
              </label>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
