"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Camera, CheckCircle2, Globe, Minus, PackagePlus, PackageSearch, Plus, RotateCcw, ScanBarcode, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useCategories } from "@/hooks/use-categories";
import { errorMessage, rupees, slugify } from "@/lib/format";
import type { Product, Variant } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, ListSkeleton, MoneyInput, NativeSelect, PageHeader, Pill, Spinner } from "@/components/admin/common";
import { ImageUpload } from "@/components/admin/image-upload";
import { BarcodeScannerDialog, beep, isValidRetailBarcode, useKeyboardScanner } from "@/components/admin/barcode-scanner";

type Mode = "add" | "restock";
type Found = { variant: Variant; product: Pick<Product, "id" | "name_en" | "thumbnail_url" | "brand"> };
type Lookup = { found: false } | { found: true; source: string; name: string; brand: string | null; quantity: string | null; category_slug: string | null };
type LogEntry = { code: string; at: number; text: string; tone: "green" | "blue" | "amber" };

type ScanState =
  | { kind: "idle" }
  | { kind: "loading"; code: string }
  | { kind: "existing"; code: string; found: Found }
  | { kind: "new"; code: string; lookup: Lookup };

function ScanPageInner() {
  const params = useSearchParams();
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<Mode>("add");
  const [restockQty, setRestockQty] = useState(1);
  const [typed, setTyped] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [state, setState] = useState<ScanState>({ kind: "idle" });
  const [log, setLog] = useState<LogEntry[]>([]);
  const modeRef = useRef(mode);
  const qtyRef = useRef(restockQty);
  useEffect(() => {
    modeRef.current = mode;
    qtyRef.current = restockQty;
  }, [mode, restockQty]);

  const addLog = (e: Omit<LogEntry, "at">) => setLog((l) => [{ ...e, at: Date.now() }, ...l].slice(0, 50));
  const refocus = () => setTimeout(() => inputRef.current?.focus(), 50);

  const handleCode = useCallback(
    async (raw: string) => {
      const code = raw.trim();
      if (code.length < 4) return;
      setTyped("");
      setState({ kind: "loading", code });
      const db = supabaseBrowser();
      const { data } = await db
        .from("product_variants")
        .select("*, products(id, name_en, thumbnail_url, brand)")
        .eq("barcode", code)
        .maybeSingle();

      if (data) {
        const { products, ...variant } = data as Variant & { products: Found["product"] };
        const found: Found = { variant, product: products };
        if (modeRef.current === "restock") {
          const { data: newQty, error } = await db.rpc("adjust_stock", {
            p_variant_id: variant.id,
            p_delta: qtyRef.current,
            p_reason: "Scan restock",
          });
          if (error) {
            toast.error(errorMessage(error));
          } else {
            beep();
            addLog({ code, text: `+${qtyRef.current} ${products.name_en} (${variant.label}) → ${newQty} in stock`, tone: "green" });
            found.variant = { ...variant, stock_qty: newQty ?? variant.stock_qty };
            void qc.invalidateQueries({ queryKey: ["products"] });
          }
        }
        setState({ kind: "existing", code, found });
        refocus();
        return;
      }

      // Not in our catalogue — try the open product databases for name/brand/size.
      let lookup: Lookup = { found: false };
      try {
        const res = await fetch(`/api/admin/barcode/${encodeURIComponent(code)}`);
        if (res.ok) lookup = (await res.json()) as Lookup;
      } catch {
        /* offline / timeout → manual entry */
      }
      setState({ kind: "new", code, lookup });
      if (modeRef.current === "restock") toast.info("Not in your catalogue yet — add it first.");
    },
    [qc],
  );

  useKeyboardScanner(handleCode, !cameraOpen);

  const initial = params.get("code");
  useEffect(() => {
    // Opened from Products → "scan" with an unknown code.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (initial) void handleCode(initial);
  }, [initial, handleCode]);

  return (
    <>
      <PageHeader
        title="Scan & Add"
        description="Scan a product's barcode with the phone camera, a handheld scanner, or type it. Known products open instantly; new ones are filled in automatically when we can find them."
      />

      <Card className="mb-4">
        <CardContent className="space-y-4 pt-1">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["add", "Add / update products", <PackagePlus key="a" />],
                ["restock", "Restock (add quantity)", <PackageSearch key="r" />],
              ] as const
            ).map(([m, label, icon]) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMode(m);
                  refocus();
                }}
                className={cn(
                  "flex items-center gap-2 rounded-full border px-3.5 py-2 text-sm [&_svg]:size-4",
                  mode === m ? "border-brand bg-brand text-white" : "bg-background hover:bg-muted",
                )}
              >
                {icon} {label}
              </button>
            ))}
            {mode === "restock" ? (
              <div className="flex items-center gap-1 rounded-full border px-1.5">
                <span className="pl-1.5 text-sm text-muted-foreground">Qty per scan</span>
                <Button variant="ghost" size="icon-sm" onClick={() => setRestockQty((q) => Math.max(1, q - 1))} aria-label="Less">
                  <Minus />
                </Button>
                <Input
                  className="h-7 w-14 text-center"
                  inputMode="numeric"
                  value={restockQty}
                  onChange={(e) => setRestockQty(Math.max(1, Number.parseInt(e.target.value || "1", 10) || 1))}
                />
                <Button variant="ghost" size="icon-sm" onClick={() => setRestockQty((q) => q + 1)} aria-label="More">
                  <Plus />
                </Button>
              </div>
            ) : null}
          </div>

          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void handleCode(typed);
            }}
          >
            <div className="relative flex-1">
              <ScanBarcode className="absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
              <Input
                ref={inputRef}
                autoFocus
                data-scanner-target="true"
                inputMode="numeric"
                placeholder="Scan or type barcode, then Enter"
                className="h-12 pl-11 font-mono text-lg"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
              />
            </div>
            <Button type="button" size="lg" className="h-12" onClick={() => setCameraOpen(true)}>
              <Camera /> <span className="hidden sm:inline">Camera</span>
            </Button>
          </form>
          <p className="text-xs text-muted-foreground">
            Handheld USB/Bluetooth scanners work anywhere on this page. On a phone, tap <b>Camera</b>.{" "}
            {mode === "restock" ? "Each scan adds the quantity above to stock." : ""}
          </p>
        </CardContent>
      </Card>

      {state.kind === "loading" ? (
        <Card>
          <CardContent className="flex items-center gap-3 py-6">
            <Spinner /> Looking up <span className="font-mono">{state.code}</span>…
          </CardContent>
        </Card>
      ) : state.kind === "existing" ? (
        <ExistingProduct
          key={state.found.variant.id + state.found.variant.stock_qty}
          code={state.code}
          found={state.found}
          onChanged={(text) => {
            addLog({ code: state.code, text, tone: "blue" });
            void qc.invalidateQueries({ queryKey: ["products"] });
          }}
          onDone={() => {
            setState({ kind: "idle" });
            refocus();
          }}
        />
      ) : state.kind === "new" ? (
        <QuickAdd
          key={state.code}
          code={state.code}
          lookup={state.lookup}
          onSaved={(name) => {
            addLog({ code: state.code, text: `Added ${name}`, tone: "green" });
            void qc.invalidateQueries({ queryKey: ["products"] });
            setState({ kind: "idle" });
            refocus();
          }}
          onCancel={() => {
            setState({ kind: "idle" });
            refocus();
          }}
        />
      ) : null}

      {log.length > 0 ? (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              This session
              <Button variant="ghost" size="sm" onClick={() => setLog([])}>
                <RotateCcw /> Clear
              </Button>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1.5 text-sm">
              {log.map((l) => (
                <li key={l.at} className="flex items-center gap-2">
                  <CheckCircle2 className={cn("size-4 shrink-0", l.tone === "green" ? "text-emerald-600" : "text-blue-600")} />
                  <span className="font-mono text-xs text-muted-foreground">{l.code}</span>
                  <span className="truncate">{l.text}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <BarcodeScannerDialog
        open={cameraOpen}
        onOpenChange={(o) => {
          setCameraOpen(o);
          if (!o) refocus();
        }}
        continuous={mode === "restock"}
        onDetected={(code) => void handleCode(code)}
        title={mode === "restock" ? "Scan to restock" : "Scan product"}
      />
    </>
  );
}

function ExistingProduct({
  code,
  found,
  onChanged,
  onDone,
}: {
  code: string;
  found: Found;
  onChanged: (text: string) => void;
  onDone: () => void;
}) {
  const [stock, setStock] = useState(found.variant.stock_qty);
  const [mrp, setMrp] = useState<number | null>(found.variant.mrp_paise);
  const [price, setPrice] = useState<number | null>(found.variant.price_paise);
  const [busy, setBusy] = useState(false);
  const db = supabaseBrowser();

  async function add(delta: number) {
    setBusy(true);
    const { data, error } = await db.rpc("adjust_stock", { p_variant_id: found.variant.id, p_delta: delta, p_reason: "Scan page" });
    setBusy(false);
    if (error) return toast.error(errorMessage(error));
    setStock(data ?? stock);
    onChanged(`${delta > 0 ? "+" : ""}${delta} ${found.product.name_en} → ${data} in stock`);
  }

  async function savePrice() {
    if (mrp === null || price === null || price > mrp) return toast.error("Selling price must be ≤ MRP.");
    setBusy(true);
    const { error } = await db.from("product_variants").update({ mrp_paise: mrp, price_paise: price }).eq("id", found.variant.id);
    setBusy(false);
    if (error) return toast.error(errorMessage(error));
    toast.success("Price updated — live in the app");
    onChanged(`Price ${found.product.name_en} → ${rupees(price)} (MRP ${rupees(mrp)})`);
  }

  return (
    <Card className="border-emerald-300">
      <CardContent className="space-y-4 pt-1">
        <div className="flex items-start gap-3">
          {found.product.thumbnail_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={found.product.thumbnail_url} alt="" className="size-16 rounded-lg border object-cover" />
          ) : (
            <div className="size-16 rounded-lg bg-muted" />
          )}
          <div className="min-w-0 flex-1">
            <Pill tone="green">Already in your catalogue</Pill>
            <p className="mt-1 font-semibold">{found.product.name_en}</p>
            <p className="text-sm text-muted-foreground">
              {found.variant.label} · <span className="font-mono">{code}</span>
            </p>
          </div>
          <Button variant="outline" size="sm" render={<Link href={`/admin/products/${found.product.id}`} />}>
            Full edit
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border p-3">
            <p className="text-sm text-muted-foreground">In stock</p>
            <p className={cn("text-3xl font-semibold tabular-nums", stock === 0 && "text-destructive")}>{stock}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {[1, 6, 12, 24].map((n) => (
                <Button key={n} variant="outline" size="sm" disabled={busy} onClick={() => add(n)}>
                  +{n}
                </Button>
              ))}
              <Button variant="ghost" size="sm" disabled={busy || stock === 0} onClick={() => add(-1)}>
                −1
              </Button>
            </div>
          </div>
          <div className="rounded-xl border p-3">
            <div className="grid grid-cols-2 gap-2">
              <Field label="MRP">
                <MoneyInput valuePaise={mrp} onChangePaise={setMrp} />
              </Field>
              <Field label="Selling price">
                <MoneyInput valuePaise={price} onChangePaise={setPrice} />
              </Field>
            </div>
            <Button size="sm" className="mt-2" disabled={busy} onClick={savePrice}>
              Save price
            </Button>
          </div>
        </div>
        <div className="flex justify-end">
          <Button variant="ghost" onClick={onDone}>
            Scan next →
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function QuickAdd({
  code,
  lookup,
  onSaved,
  onCancel,
}: {
  code: string;
  lookup: Lookup;
  onSaved: (name: string) => void;
  onCancel: () => void;
}) {
  const cats = useCategories();
  const hinted = lookup.found && lookup.category_slug ? cats.data?.bySlug.get(lookup.category_slug) : undefined;
  const [name, setName] = useState(lookup.found ? lookup.name : "");
  const [brand, setBrand] = useState(lookup.found ? (lookup.brand ?? "") : "");
  const [label, setLabel] = useState(lookup.found ? (lookup.quantity ?? "") : "");
  const [categoryId, setCategoryId] = useState("");
  const [subId, setSubId] = useState("");
  const [mrp, setMrp] = useState<number | null>(null);
  const [price, setPrice] = useState<number | null>(null);
  const [stock, setStock] = useState("10");
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const effectiveCategory = categoryId || hinted?.id || "";
  const subs = cats.data?.tree.find((c) => c.id === effectiveCategory)?.children ?? [];
  const validCheck = isValidRetailBarcode(code);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !label.trim() || !effectiveCategory || mrp === null || price === null) {
      toast.error("Fill name, size, category, MRP and selling price.");
      return;
    }
    if (price > mrp) {
      toast.error("Selling price can't be more than MRP.");
      return;
    }
    setBusy(true);
    const db = supabaseBrowser();
    try {
      const base = slugify(`${brand} ${name}`.trim()) || `product-${code}`;
      let slug = base;
      const { data: clash } = await db.from("products").select("id").eq("slug", slug).maybeSingle();
      if (clash) slug = `${base}-${code.slice(-5)}`;
      const { data: product, error } = await db
        .from("products")
        .insert({
          name_en: name.trim(),
          brand: brand.trim() || null,
          slug,
          category_id: effectiveCategory,
          subcategory_id: subId || null,
          description: "",
          search_keywords: [brand, name].filter(Boolean).join(" ").toLowerCase(),
        })
        .select("id")
        .single();
      if (error) throw error;
      const { error: vErr } = await db.from("product_variants").insert({
        product_id: product.id,
        label: label.trim(),
        barcode: code,
        mrp_paise: mrp,
        price_paise: price,
        stock_qty: Math.max(0, Number.parseInt(stock || "0", 10) || 0),
      });
      if (vErr) {
        await db.from("products").delete().eq("id", product.id);
        throw vErr;
      }
      if (photo) await db.from("product_images").insert({ product_id: product.id, url: photo, sort_order: 0 });
      beep();
      toast.success(`${name} added — live in the app`, {
        action: { label: "Open", onClick: () => window.open(`/admin/products/${product.id}`, "_self") },
      });
      onSaved(name.trim());
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="border-brand/40">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          New product <span className="font-mono text-sm font-normal text-muted-foreground">{code}</span>
          {lookup.found ? (
            <Pill tone="blue">
              <Sparkles className="mr-1 size-3" /> Details found in {lookup.source} — please check
            </Pill>
          ) : (
            <Pill tone="amber">
              <Globe className="mr-1 size-3" /> Not found online — enter details
            </Pill>
          )}
          {!validCheck ? <Pill tone="red">Check digit invalid — rescan?</Pill> : null}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {!cats.data ? (
          <ListSkeleton rows={3} />
        ) : (
          <form onSubmit={save} className="grid gap-4 lg:grid-cols-[1fr_180px]">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Product name *" className="sm:col-span-2">
                <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus={!lookup.found} placeholder="e.g. Masala Instant Noodles" />
              </Field>
              <Field label="Brand">
                <Input value={brand} onChange={(e) => setBrand(e.target.value)} />
              </Field>
              <Field label="Size / pack *" hint="e.g. 70 g, 1 kg, Pack of 4">
                <Input value={label} onChange={(e) => setLabel(e.target.value)} />
              </Field>
              <Field label="Category *" hint={hinted && !categoryId ? `Suggested: ${hinted.name_en}` : undefined}>
                <NativeSelect
                  value={effectiveCategory}
                  onChange={(e) => {
                    setCategoryId(e.target.value);
                    setSubId("");
                  }}
                >
                  <option value="">Choose…</option>
                  {cats.data.tree.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name_en}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="Sub-category">
                <NativeSelect value={subId} onChange={(e) => setSubId(e.target.value)} disabled={!subs.length}>
                  <option value="">—</option>
                  {subs.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name_en}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="MRP *">
                <MoneyInput valuePaise={mrp} onChangePaise={setMrp} autoFocus={lookup.found} />
              </Field>
              <Field label="Selling price *" hint={mrp && price && price < mrp ? `${Math.floor(((mrp - price) / mrp) * 100)}% off` : undefined}>
                <MoneyInput valuePaise={price} onChangePaise={setPrice} />
              </Field>
              <Field label="Stock *">
                <Input inputMode="numeric" value={stock} onChange={(e) => setStock(e.target.value.replace(/\D/g, ""))} />
              </Field>
            </div>
            <div>
              <p className="mb-1.5 text-sm font-medium">Photo of the pack</p>
              <ImageUpload value={photo} onChange={setPhoto} folder="products" label="Photo" />
            </div>
            <div className="flex gap-2 lg:col-span-2">
              <Button type="submit" size="lg" disabled={busy}>
                {busy ? <Spinner /> : <PackagePlus />} Save & scan next
              </Button>
              <Button type="button" variant="ghost" onClick={onCancel}>
                Skip
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

export default function ScanPage() {
  return (
    <Suspense fallback={<ListSkeleton rows={4} />}>
      <ScanPageInner />
    </Suspense>
  );
}
