"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, ArrowLeftRight, ImagePlus, Plus, ScanBarcode, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useCategories } from "@/hooks/use-categories";
import { errorMessage, rupees, slugify } from "@/lib/format";
import type { Product, ProductImage, Variant } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog, Field, MoneyInput, NativeSelect, Spinner } from "./common";
import { uploadPublicImage } from "./image-upload";
import { BarcodeScannerDialog, isValidRetailBarcode } from "./barcode-scanner";

const variantSchema = z
  .object({
    id: z.string().optional(),
    label: z.string().trim().min(1, "Size/pack is required (e.g. 1 kg)"),
    mrp_paise: z.number({ error: "MRP is required" }).int().min(0),
    price_paise: z.number({ error: "Price is required" }).int().min(0),
    stock_qty: z.number().int().min(0),
    low_stock_threshold: z.number().int().min(0),
    sku: z.string().trim().optional(),
    barcode: z
      .string()
      .trim()
      .regex(/^$|^[0-9A-Za-z\-.]{4,32}$/, "Barcode can only have letters, numbers, - and .")
      .optional(),
    manual_out_of_stock: z.boolean(),
    is_active: z.boolean(),
  })
  .refine((v) => v.price_paise <= v.mrp_paise, { message: "Selling price can't be more than MRP", path: ["price_paise"] });

const schema = z.object({
  name_en: z.string().trim().min(2, "Product name is required"),
  name_mr: z.string().trim().optional(),
  slug: z.string().trim().regex(/^[a-z0-9-]+$/, "Only lowercase letters, numbers and dashes").min(2),
  category_id: z.string().min(1, "Choose a category"),
  subcategory_id: z.string().optional(),
  brand: z.string().trim().optional(),
  description: z.string().trim().optional(),
  tags: z.string().optional(),
  search_keywords: z.string().optional(),
  veg: z.enum(["veg", "nonveg", "na"]),
  is_featured: z.boolean(),
  is_active: z.boolean(),
  max_qty_per_order: z.number().int().min(1).max(100),
  variants: z.array(variantSchema).min(1, "Add at least one size/pack"),
});

export type ProductFormValues = z.infer<typeof schema>;

export type ProductPrefill = Partial<{
  name_en: string;
  brand: string;
  label: string;
  barcode: string;
  category_id: string;
  subcategory_id: string;
}>;

type Existing = Product & { product_variants: Variant[]; product_images: ProductImage[] };

function emptyVariant(): ProductFormValues["variants"][number] {
  return {
    label: "", mrp_paise: 0, price_paise: 0, stock_qty: 0, low_stock_threshold: 5,
    sku: "", barcode: "", manual_out_of_stock: false, is_active: true,
  };
}

export function ProductEditor({ existing, prefill }: { existing?: Existing; prefill?: ProductPrefill }) {
  const router = useRouter();
  const qc = useQueryClient();
  const cats = useCategories();
  const [images, setImages] = useState<string[]>(
    existing ? [...existing.product_images].sort((a, b) => a.sort_order - b.sort_order).map((i) => i.url) : [],
  );
  const [uploading, setUploading] = useState(false);
  const [scanFor, setScanFor] = useState<number | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [slugTouched, setSlugTouched] = useState(Boolean(existing));

  const defaults: ProductFormValues = useMemo(
    () =>
      existing
        ? {
            name_en: existing.name_en,
            name_mr: existing.name_mr ?? "",
            slug: existing.slug,
            category_id: existing.category_id,
            subcategory_id: existing.subcategory_id ?? "",
            brand: existing.brand ?? "",
            description: existing.description,
            tags: existing.tags.join(", "),
            search_keywords: existing.search_keywords,
            veg: existing.is_veg === true ? "veg" : existing.is_veg === false ? "nonveg" : "na",
            is_featured: existing.is_featured,
            is_active: existing.is_active,
            max_qty_per_order: existing.max_qty_per_order,
            variants: [...existing.product_variants]
              .sort((a, b) => a.sort_order - b.sort_order)
              .map((v) => ({
                id: v.id, label: v.label, mrp_paise: v.mrp_paise, price_paise: v.price_paise, stock_qty: v.stock_qty,
                low_stock_threshold: v.low_stock_threshold, sku: v.sku ?? "", barcode: v.barcode ?? "",
                manual_out_of_stock: v.manual_out_of_stock, is_active: v.is_active,
              })),
          }
        : {
            name_en: prefill?.name_en ?? "",
            name_mr: "",
            slug: prefill?.name_en ? slugify(prefill.name_en) : "",
            category_id: prefill?.category_id ?? "",
            subcategory_id: prefill?.subcategory_id ?? "",
            brand: prefill?.brand ?? "",
            description: "",
            tags: "",
            search_keywords: "",
            veg: "na",
            is_featured: false,
            is_active: true,
            max_qty_per_order: 10,
            variants: [{ ...emptyVariant(), label: prefill?.label ?? "", barcode: prefill?.barcode ?? "" }],
          },
    [existing, prefill],
  );

  const form = useForm<ProductFormValues>({ resolver: zodResolver(schema), defaultValues: defaults });
  const { register, control, handleSubmit, watch, setValue, formState } = form;
  const variants = useFieldArray({ control, name: "variants" });
  const categoryId = watch("category_id");
  const subs = cats.data?.tree.find((c) => c.id === categoryId)?.children ?? [];
  const errors = formState.errors;

  async function addImages(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    try {
      const urls: string[] = [];
      for (const f of Array.from(files).slice(0, 6)) urls.push(await uploadPublicImage(f, "products"));
      setImages((prev) => [...prev, ...urls]);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setUploading(false);
    }
  }

  async function onSubmit(values: ProductFormValues) {
    const db = supabaseBrowser();
    const productRow = {
      name_en: values.name_en,
      name_mr: values.name_mr || null,
      slug: values.slug,
      category_id: values.category_id,
      subcategory_id: values.subcategory_id || null,
      brand: values.brand || null,
      description: values.description ?? "",
      tags: (values.tags ?? "").split(",").map((t) => t.trim()).filter(Boolean),
      search_keywords: values.search_keywords ?? "",
      is_veg: values.veg === "veg" ? true : values.veg === "nonveg" ? false : null,
      is_featured: values.is_featured,
      is_active: values.is_active,
      max_qty_per_order: values.max_qty_per_order,
    };

    try {
      let productId = existing?.id;
      if (productId) {
        const { error } = await db.from("products").update(productRow).eq("id", productId);
        if (error) throw error;
      } else {
        const { data, error } = await db.from("products").insert(productRow).select("id").single();
        if (error) throw error;
        productId = data.id;
      }

      // Variants: update existing, insert new, delete removed.
      const keepIds = new Set(values.variants.map((v) => v.id).filter(Boolean) as string[]);
      const removed = (existing?.product_variants ?? []).filter((v) => !keepIds.has(v.id)).map((v) => v.id);
      if (removed.length) {
        const { error } = await db.from("product_variants").delete().in("id", removed);
        if (error) throw error;
      }
      for (const [i, v] of values.variants.entries()) {
        const row = {
          product_id: productId,
          label: v.label,
          mrp_paise: v.mrp_paise,
          price_paise: v.price_paise,
          stock_qty: v.stock_qty,
          low_stock_threshold: v.low_stock_threshold,
          sku: v.sku || null,
          barcode: v.barcode || null,
          manual_out_of_stock: v.manual_out_of_stock,
          is_active: v.is_active,
          sort_order: i,
        };
        const { error } = v.id
          ? await db.from("product_variants").update(row).eq("id", v.id)
          : await db.from("product_variants").insert(row);
        if (error) throw error;
      }

      // Images: replace the ordered list.
      const { error: delErr } = await db.from("product_images").delete().eq("product_id", productId);
      if (delErr) throw delErr;
      if (images.length) {
        const { error } = await db
          .from("product_images")
          .insert(images.map((url, i) => ({ product_id: productId!, url, sort_order: i })));
        if (error) throw error;
      }

      toast.success(existing ? "Product saved — live in the app now" : "Product added");
      void qc.invalidateQueries({ queryKey: ["products"] });
      if (!existing) router.replace(`/admin/products/${productId}`);
      else void qc.invalidateQueries({ queryKey: ["product", productId] });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  async function deleteProduct() {
    if (!existing) return;
    const { error } = await supabaseBrowser().from("products").delete().eq("id", existing.id);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success("Product deleted");
    void qc.invalidateQueries({ queryKey: ["products"] });
    router.replace("/admin/products");
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="pb-24">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" render={<Link href="/admin/products" />}>
          <ArrowLeft /> Products
        </Button>
        <h1 className="text-xl font-semibold">{existing ? existing.name_en : "Add product"}</h1>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field label="Name (English)" error={errors.name_en?.message} className="sm:col-span-2">
                <Input
                  {...register("name_en", {
                    onChange: (e) => {
                      if (!slugTouched) setValue("slug", slugify(e.target.value));
                    },
                  })}
                  placeholder="e.g. Tur Dal"
                />
              </Field>
              <Field label="Name (Marathi)" hint="Optional — shown when the app is in Marathi">
                <Input {...register("name_mr")} placeholder="उदा. तूर डाळ" lang="mr" />
              </Field>
              <Field label="Brand" hint="Optional">
                <Input {...register("brand")} />
              </Field>
              <Field label="Category" error={errors.category_id?.message}>
                <NativeSelect {...register("category_id", { onChange: () => setValue("subcategory_id", "") })}>
                  <option value="">Choose…</option>
                  {cats.data?.tree.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name_en}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="Sub-category">
                <NativeSelect {...register("subcategory_id")} disabled={!subs.length}>
                  <option value="">—</option>
                  {subs.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name_en}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="Description" className="sm:col-span-2">
                <Textarea rows={3} {...register("description")} />
              </Field>
              <Field label="Search keywords" hint="Other names customers type, e.g. 'toor arhar daal तूर'" className="sm:col-span-2">
                <Input {...register("search_keywords")} />
              </Field>
              <Field label="Tags" hint="Comma separated">
                <Input {...register("tags")} />
              </Field>
              <Field label="URL name (slug)" error={errors.slug?.message}>
                <Input {...register("slug", { onChange: () => setSlugTouched(true) })} />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Sizes, prices & stock</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {typeof errors.variants?.message === "string" ? <p className="text-sm text-destructive">{errors.variants.message}</p> : null}
              {variants.fields.map((field, i) => {
                const ve = errors.variants?.[i];
                const mrp = watch(`variants.${i}.mrp_paise`);
                const price = watch(`variants.${i}.price_paise`);
                const barcode = watch(`variants.${i}.barcode`) ?? "";
                return (
                  <div key={field.id} className="rounded-xl border p-3">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <Field label="Size / pack" error={ve?.label?.message}>
                        <Input {...register(`variants.${i}.label`)} placeholder="1 kg" />
                      </Field>
                      <Field label="MRP" error={ve?.mrp_paise?.message}>
                        <Controller
                          control={control}
                          name={`variants.${i}.mrp_paise`}
                          render={({ field: f }) => <MoneyInput valuePaise={f.value} onChangePaise={(p) => f.onChange(p ?? 0)} />}
                        />
                      </Field>
                      <Field
                        label="Selling price"
                        error={ve?.price_paise?.message}
                        hint={mrp > 0 && price < mrp ? `${Math.floor(((mrp - price) / mrp) * 100)}% off · saves ${rupees(mrp - price)}` : undefined}
                      >
                        <Controller
                          control={control}
                          name={`variants.${i}.price_paise`}
                          render={({ field: f }) => <MoneyInput valuePaise={f.value} onChangePaise={(p) => f.onChange(p ?? 0)} />}
                        />
                      </Field>
                      <Field label="Stock">
                        <Input type="number" min={0} {...register(`variants.${i}.stock_qty`, { valueAsNumber: true })} />
                      </Field>
                      <Field
                        label="Barcode"
                        error={ve?.barcode?.message}
                        hint={barcode && !isValidRetailBarcode(barcode) ? "⚠ Check digit looks wrong — rescan?" : undefined}
                        className="col-span-2"
                      >
                        <div className="flex gap-2">
                          <Input {...register(`variants.${i}.barcode`)} placeholder="Scan or type" inputMode="numeric" data-scanner-target="true" />
                          <Button type="button" variant="outline" size="icon" onClick={() => setScanFor(i)} aria-label="Scan barcode">
                            <ScanBarcode />
                          </Button>
                        </div>
                      </Field>
                      <Field label="SKU" hint="Optional">
                        <Input {...register(`variants.${i}.sku`)} />
                      </Field>
                      <Field label="Low-stock alert at">
                        <Input type="number" min={0} {...register(`variants.${i}.low_stock_threshold`, { valueAsNumber: true })} />
                      </Field>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
                      <Controller
                        control={control}
                        name={`variants.${i}.manual_out_of_stock`}
                        render={({ field: f }) => (
                          <label className="flex items-center gap-2">
                            <Switch checked={f.value} onCheckedChange={f.onChange} /> Mark out of stock
                          </label>
                        )}
                      />
                      <Controller
                        control={control}
                        name={`variants.${i}.is_active`}
                        render={({ field: f }) => (
                          <label className="flex items-center gap-2">
                            <Switch checked={f.value} onCheckedChange={f.onChange} /> Available
                          </label>
                        )}
                      />
                      {variants.fields.length > 1 ? (
                        <Button type="button" variant="ghost" size="sm" className="ml-auto text-destructive" onClick={() => variants.remove(i)}>
                          <Trash2 /> Remove size
                        </Button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
              <Button type="button" variant="outline" onClick={() => variants.append(emptyVariant())}>
                <Plus /> Add another size
              </Button>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Photos</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-2">
                {images.map((url, i) => (
                  <div key={url} className="group relative aspect-square overflow-hidden rounded-lg border">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt="" className="size-full object-cover" />
                    {i === 0 ? <span className="absolute top-1 left-1 rounded bg-black/60 px-1 text-[10px] text-white">Main</span> : null}
                    <div className="absolute inset-x-0 bottom-0 flex justify-between bg-black/50 p-0.5 opacity-0 transition-opacity group-hover:opacity-100 max-sm:opacity-100">
                      <button
                        type="button"
                        aria-label="Make main photo"
                        className="p-1 text-white"
                        onClick={() => setImages((prev) => [url, ...prev.filter((u) => u !== url)])}
                      >
                        <ArrowLeftRight className="size-3.5" />
                      </button>
                      <button type="button" aria-label="Remove photo" className="p-1 text-white" onClick={() => setImages((prev) => prev.filter((u) => u !== url))}>
                        <X className="size-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-xs text-muted-foreground hover:bg-muted">
                  {uploading ? <Spinner /> : <ImagePlus className="size-5" />}
                  Add photo
                  <input type="file" accept="image/*" multiple hidden onChange={(e) => addImages(e.target.files)} />
                </label>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Photos are compressed automatically. On a phone you can take a photo of the pack.</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Visibility</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <Controller
                control={control}
                name="is_active"
                render={({ field: f }) => (
                  <label className="flex items-center justify-between gap-2">
                    Show in store <Switch checked={f.value} onCheckedChange={f.onChange} />
                  </label>
                )}
              />
              <Controller
                control={control}
                name="is_featured"
                render={({ field: f }) => (
                  <label className="flex items-center justify-between gap-2">
                    Featured <Switch checked={f.value} onCheckedChange={f.onChange} />
                  </label>
                )}
              />
              <Field label="Veg / non-veg">
                <NativeSelect {...register("veg")}>
                  <option value="na">Not applicable</option>
                  <option value="veg">Veg</option>
                  <option value="nonveg">Non-veg</option>
                </NativeSelect>
              </Field>
              <Field label="Max quantity per order" error={errors.max_qty_per_order?.message}>
                <Input type="number" min={1} max={100} {...register("max_qty_per_order", { valueAsNumber: true })} />
              </Field>
            </CardContent>
          </Card>

          {existing ? (
            <Button type="button" variant="ghost" className="w-full text-destructive" onClick={() => setDeleteOpen(true)}>
              <Trash2 /> Delete product
            </Button>
          ) : null}
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 p-3 backdrop-blur lg:left-60">
        <div className="mx-auto flex max-w-7xl justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button type="submit" size="lg" disabled={formState.isSubmitting || uploading}>
            {formState.isSubmitting ? <Spinner /> : null}
            {existing ? "Save changes" : "Add product"}
          </Button>
        </div>
      </div>

      <BarcodeScannerDialog
        open={scanFor !== null}
        onOpenChange={(o) => !o && setScanFor(null)}
        onDetected={(code) => {
          if (scanFor !== null) setValue(`variants.${scanFor}.barcode`, code, { shouldDirty: true });
        }}
      />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete this product permanently?"
        description="It will be removed from the store, collections and wishlists. Past orders keep their copy of the item. Tip: use 'Show in store' off to hide it instead — that can be undone."
        confirmLabel="Delete permanently"
        destructive
        onConfirm={deleteProduct}
      />
    </form>
  );
}
