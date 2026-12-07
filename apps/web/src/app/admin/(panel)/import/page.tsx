"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import Papa from "papaparse";
import { Download, FileSpreadsheet, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useCategories } from "@/hooks/use-categories";
import { errorMessage, slugify } from "@/lib/format";
import {
  TEMPLATE_COLUMNS, planImport, rowsFromTable, type ExistingVariant, type PlannedRow,
} from "@/lib/catalogue-import";
import { cn } from "@/lib/utils";
import type { TablesUpdate } from "@/lib/supabase/database.types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader, Pill, Spinner } from "@/components/admin/common";

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function toXlsx(rows: (string | number)[][]): Promise<Blob> {
  const { default: writeXlsxFile } = await import("write-excel-file/universal-single-thread");
  return writeXlsxFile(rows.map((r) => r.map((v) => ({ value: v })))).toBlob();
}

async function loadExisting(): Promise<ExistingVariant[]> {
  const db = supabaseBrowser();
  const out: ExistingVariant[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("product_variants")
      .select("id, product_id, label, barcode, sku, products(slug, name_en)")
      .range(from, from + 999);
    if (error) throw error;
    for (const v of data as unknown as Array<{ id: string; product_id: string; label: string; barcode: string | null; sku: string | null; products: { slug: string; name_en: string } }>) {
      out.push({ id: v.id, product_id: v.product_id, label: v.label, barcode: v.barcode, sku: v.sku, product_slug: v.products.slug, product_name: v.products.name_en });
    }
    if (data.length < 1000) break;
  }
  return out;
}

export default function ImportPage() {
  const qc = useQueryClient();
  const cats = useCategories();
  const [fileName, setFileName] = useState<string | null>(null);
  const [plan, setPlan] = useState<PlannedRow[] | null>(null);
  const [unknown, setUnknown] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [exporting, setExporting] = useState(false);

  async function onFile(file: File | undefined) {
    if (!file || !cats.data) return;
    setBusy(true);
    setPlan(null);
    try {
      let table: unknown[][];
      if (/\.xlsx$/i.test(file.name)) {
        const { default: readXlsxFile } = await import("read-excel-file/universal-single-thread");
        const sheets = await readXlsxFile(file);
        table = (sheets[0]?.data ?? []) as unknown[][];
      } else {
        const text = await file.text();
        table = Papa.parse<string[]>(text, { skipEmptyLines: true }).data;
      }
      const { rows, unknownHeaders } = rowsFromTable(table);
      if (!rows.length) throw new Error("No rows found. The first row must be the column headers.");
      if (rows.length > 5000) throw new Error("Please import at most 5,000 rows at a time.");
      const existing = await loadExisting();
      setUnknown(unknownHeaders);
      setPlan(planImport(rows, cats.data.all, existing));
      setFileName(file.name);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function runImport() {
    if (!plan) return;
    const db = supabaseBrowser();
    const todo = plan.filter((r) => r.action !== "error");
    const createdProducts = new Map<string, string>();
    let done = 0;
    let failed = 0;
    setBusy(true);
    setProgress(0);
    for (const r of todo) {
      try {
        const v = r.values;
        if (r.action === "update") {
          const patch: TablesUpdate<"product_variants"> = {};
          if (v.mrp_paise != null) patch.mrp_paise = v.mrp_paise;
          if (v.price_paise != null) patch.price_paise = v.price_paise;
          if (v.stock_qty != null) patch.stock_qty = v.stock_qty;
          if (v.low_stock_threshold != null) patch.low_stock_threshold = v.low_stock_threshold;
          if (v.barcode) patch.barcode = v.barcode;
          if (v.sku) patch.sku = v.sku;
          if (v.is_active != null) patch.is_active = v.is_active;
          if (v.label) patch.label = v.label;
          if (Object.keys(patch).length) {
            const { error } = await db.from("product_variants").update(patch).eq("id", r.variantId!);
            if (error) throw error;
          }
        } else {
          let productId = r.productId ?? (r.productKey ? createdProducts.get(r.productKey) : undefined);
          if (!productId) {
            let slug = v.slug || slugify(`${v.brand ?? ""} ${v.name_en ?? ""}`.trim());
            const { data: clash } = await db.from("products").select("id").eq("slug", slug).maybeSingle();
            if (clash) slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
            const { data, error } = await db
              .from("products")
              .insert({
                name_en: v.name_en!,
                name_mr: v.name_mr ?? null,
                brand: v.brand ?? null,
                slug,
                category_id: r.categoryId!,
                subcategory_id: r.subcategoryId ?? null,
                description: v.description ?? "",
                search_keywords: v.search_keywords ?? "",
                is_veg: v.is_veg ?? null,
                is_active: v.is_active ?? true,
              })
              .select("id")
              .single();
            if (error) throw error;
            productId = data.id;
            if (r.productKey) createdProducts.set(r.productKey, productId);
          }
          const { error } = await db.from("product_variants").insert({
            product_id: productId,
            label: v.label!,
            barcode: v.barcode ?? null,
            sku: v.sku ?? null,
            mrp_paise: v.mrp_paise!,
            price_paise: v.price_paise!,
            stock_qty: v.stock_qty ?? 0,
            low_stock_threshold: v.low_stock_threshold ?? 5,
          });
          if (error) throw error;
        }
      } catch (e) {
        failed++;
        r.errors.push(errorMessage(e));
        r.action = "error";
      }
      done++;
      setProgress(Math.round((done / todo.length) * 100));
    }
    setBusy(false);
    setPlan([...plan]);
    void qc.invalidateQueries({ queryKey: ["products"] });
    if (failed) toast.warning(`Imported ${done - failed} rows. ${failed} failed — see the list.`);
    else toast.success(`Imported ${done} rows — live in the app now`);
  }

  async function exportCatalogue(kind: "csv" | "xlsx") {
    setExporting(true);
    try {
      const db = supabaseBrowser();
      const { data, error } = await db
        .from("product_variants")
        .select("label, barcode, sku, mrp_paise, price_paise, stock_qty, low_stock_threshold, is_active, products(slug, name_en, name_mr, brand, is_veg, description, search_keywords, category_id, subcategory_id)")
        .order("product_id")
        .limit(10000);
      if (error) throw error;
      const byId = cats.data?.byId;
      type P = { slug: string; name_en: string; name_mr: string | null; brand: string | null; is_veg: boolean | null; description: string; search_keywords: string; category_id: string; subcategory_id: string | null };
      const rows: (string | number)[][] = [
        [...TEMPLATE_COLUMNS],
        ...(data as unknown as Array<Record<string, unknown> & { products: P }>).map((v) => [
          v.products.slug, v.products.name_en, v.products.name_mr ?? "", v.products.brand ?? "",
          byId?.get(v.products.category_id)?.name_en ?? "", v.products.subcategory_id ? (byId?.get(v.products.subcategory_id)?.name_en ?? "") : "",
          String(v.label), String(v.barcode ?? ""), String(v.sku ?? ""), Number(v.mrp_paise) / 100, Number(v.price_paise) / 100,
          Number(v.stock_qty), Number(v.low_stock_threshold), v.is_active ? "yes" : "no",
          v.products.is_veg === true ? "veg" : v.products.is_veg === false ? "nonveg" : "", v.products.description, v.products.search_keywords,
        ]),
      ];
      const date = new Date().toISOString().slice(0, 10);
      if (kind === "csv") download(new Blob(["﻿" + Papa.unparse(rows)], { type: "text/csv;charset=utf-8" }), `catalogue-${date}.csv`);
      else download(await toXlsx(rows), `catalogue-${date}.xlsx`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setExporting(false);
    }
  }

  async function downloadTemplate(kind: "csv" | "xlsx") {
    const rows: (string | number)[][] = [
      [...TEMPLATE_COLUMNS],
      ["", "Tur Dal", "तूर डाळ", "", "Atta, Rice & Dal", "Dals & Pulses", "1 kg", "8901234567890", "", 185, 162, 50, 5, "yes", "veg", "", "toor arhar"],
      ["", "Tur Dal", "", "", "Atta, Rice & Dal", "Dals & Pulses", "5 kg", "", "", 900, 779, 10, 3, "yes", "veg", "", ""],
    ];
    if (kind === "csv") download(new Blob(["﻿" + Papa.unparse(rows)], { type: "text/csv;charset=utf-8" }), "catalogue-template.csv");
    else download(await toXlsx(rows), "catalogue-template.xlsx");
  }

  const counts = plan
    ? {
        create: plan.filter((r) => r.action === "create_product").length,
        add: plan.filter((r) => r.action === "add_variant").length,
        update: plan.filter((r) => r.action === "update").length,
        error: plan.filter((r) => r.action === "error").length,
      }
    : null;

  return (
    <>
      <PageHeader title="Import / Export" description="Add or update many products at once from a CSV or Excel file — including an export from your billing software." />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>1. Import products, prices & stock</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-muted-foreground">
              Rows are matched to existing items by <b>barcode</b>, then SKU, then name + size. Matched rows update price/stock; new rows create products. You&apos;ll see a preview before anything is saved.
            </p>
            <label className={cn("flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed p-6 text-center hover:bg-muted/50", busy && "pointer-events-none opacity-60")}>
              {busy && !plan ? <Spinner className="size-6" /> : <Upload className="size-6 text-muted-foreground" />}
              <span className="font-medium">Choose a .csv or .xlsx file</span>
              <span className="text-xs text-muted-foreground">Billing-software column names like “Item Name”, “Sale Rate”, “Closing Stock”, “EAN” are understood.</span>
              <input type="file" accept=".csv,.xlsx,text/csv" hidden onChange={(e) => onFile(e.target.files?.[0])} />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => downloadTemplate("xlsx")}>
                <FileSpreadsheet /> Template (Excel)
              </Button>
              <Button variant="outline" size="sm" onClick={() => downloadTemplate("csv")}>
                <Download /> Template (CSV)
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>2. Export your catalogue</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-muted-foreground">Download every product and size with prices and stock. Edit in Excel and import it back to update in bulk.</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" disabled={exporting} onClick={() => exportCatalogue("xlsx")}>
                {exporting ? <Spinner /> : <FileSpreadsheet />} Export Excel
              </Button>
              <Button variant="outline" disabled={exporting} onClick={() => exportCatalogue("csv")}>
                <Download /> Export CSV
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {plan && counts ? (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center gap-2">
              Preview — {fileName}
              <Pill tone="green">{counts.create} new products</Pill>
              <Pill tone="blue">{counts.add} new sizes</Pill>
              <Pill tone="zinc">{counts.update} updates</Pill>
              {counts.error ? <Pill tone="red">{counts.error} errors (will be skipped)</Pill> : null}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {unknown.length ? <p className="mb-2 text-xs text-muted-foreground">Ignored columns: {unknown.join(", ")}</p> : null}
            <div className="max-h-[420px] overflow-auto rounded-lg border">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-muted">
                  <tr className="text-left">
                    <th className="p-2">Line</th>
                    <th className="p-2">Result</th>
                    <th className="p-2">Product</th>
                    <th className="p-2">Size</th>
                    <th className="p-2">Barcode</th>
                    <th className="p-2 text-right">MRP</th>
                    <th className="p-2 text-right">Price</th>
                    <th className="p-2 text-right">Stock</th>
                    <th className="p-2">Problems</th>
                  </tr>
                </thead>
                <tbody>
                  {plan.map((r) => (
                    <tr key={r.line} className={cn("border-t", r.action === "error" && "bg-red-50")}>
                      <td className="p-2">{r.line}</td>
                      <td className="p-2 whitespace-nowrap">
                        {r.action === "create_product" ? "New product" : r.action === "add_variant" ? "New size" : r.action === "update" ? "Update" : "Error"}
                      </td>
                      <td className="p-2">{r.raw.name_en ?? r.raw.product_slug}</td>
                      <td className="p-2">{r.raw.variant_label}</td>
                      <td className="p-2 font-mono">{r.raw.barcode}</td>
                      <td className="p-2 text-right">{r.raw.mrp}</td>
                      <td className="p-2 text-right">{r.raw.price}</td>
                      <td className="p-2 text-right">{r.raw.stock}</td>
                      <td className="p-2 text-destructive">{r.errors.join("; ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3 flex items-center gap-3">
              <Button size="lg" disabled={busy || counts.create + counts.add + counts.update === 0} onClick={runImport}>
                {busy ? <Spinner /> : <Upload />} Import {counts.create + counts.add + counts.update} rows
              </Button>
              {busy && progress > 0 ? <span className="text-sm text-muted-foreground">{progress}%</span> : null}
              <Button variant="ghost" onClick={() => setPlan(null)} disabled={busy}>
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </>
  );
}
