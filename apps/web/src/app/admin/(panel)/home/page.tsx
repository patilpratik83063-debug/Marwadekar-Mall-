"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, CalendarClock, Home, Pencil, Plus, Smartphone, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useCategories } from "@/hooks/use-categories";
import { errorMessage, formatDateTime } from "@/lib/format";
import type { Enum, HomeSection, Json } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog, EmptyState, ErrorState, Field, ListSkeleton, NativeSelect, PageHeader, Pill } from "@/components/admin/common";
import { ImageUpload } from "@/components/admin/image-upload";
import { ProductPicker } from "@/components/admin/product-picker";
import { LinkEditor, fromLocalInput, toLocalInput, type LinkType } from "@/components/admin/link-editor";

type SectionType = Enum<"home_section_type">;
type Config = Record<string, unknown>;

const TYPE_LABEL: Record<SectionType, string> = {
  banner_carousel: "Banner carousel",
  category_grid: "Category grid",
  product_rail: "Product rail",
  offer_strip: "Offer strip",
  brand_rail: "Brand rail",
  text_notice: "Text notice",
};
const RAIL_SOURCES = [
  ["collection", "A collection"], ["manual", "Hand-picked products"], ["on_offer", "Biggest discounts"],
  ["best_sellers", "Best sellers"], ["new_arrivals", "New arrivals"], ["featured", "Featured products"],
  ["buy_again", "Buy again (customer's past orders)"], ["category", "From a category"],
] as const;

function describe(s: HomeSection): string {
  const c = (s.config ?? {}) as Config;
  switch (s.type) {
    case "product_rail":
      return RAIL_SOURCES.find(([k]) => k === c.source)?.[1] ?? "Products";
    case "category_grid":
      return Array.isArray(c.category_ids) && c.category_ids.length ? `${c.category_ids.length} categories` : "All categories";
    case "text_notice":
      return String(c.text ?? "");
    case "banner_carousel":
      return "All active banners";
    default:
      return "";
  }
}

export default function HomeBuilderPage() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Partial<HomeSection> | null>(null);
  const [deleting, setDeleting] = useState<HomeSection | null>(null);

  const sections = useQuery({
    queryKey: ["home-sections"],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("home_sections").select("*").order("sort_order");
      if (error) throw error;
      return data as HomeSection[];
    },
  });

  const invalidate = () => void qc.invalidateQueries({ queryKey: ["home-sections"] });
  const patch = useMutation({
    mutationFn: async (rows: Array<{ id: string } & Partial<HomeSection>>) => {
      for (const { id, ...p } of rows) {
        const { error } = await supabaseBrowser().from("home_sections").update(p).eq("id", id);
        if (error) throw error;
      }
    },
    onSuccess: invalidate,
    onError: (e) => toast.error(errorMessage(e)),
  });

  const save = useMutation({
    mutationFn: async (s: Partial<HomeSection>) => {
      const db = supabaseBrowser();
      const row = {
        type: s.type!, title: s.title ?? "", subtitle: s.subtitle ?? "", config: (s.config ?? {}) as NonNullable<Json>,
        platform: s.platform ?? "both", starts_at: s.starts_at ?? null, ends_at: s.ends_at ?? null, is_active: s.is_active ?? true,
      };
      const { error } = s.id
        ? await db.from("home_sections").update(row).eq("id", s.id)
        : await db.from("home_sections").insert({ ...row, sort_order: (sections.data?.at(-1)?.sort_order ?? 0) + 1 });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Home screen updated — live in the app");
      setEditing(null);
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const list = sections.data ?? [];
  function move(i: number, dir: -1 | 1) {
    const a = list[i];
    const b = list[i + dir];
    if (!b) return;
    patch.mutate([
      { id: a.id, sort_order: b.sort_order },
      { id: b.id, sort_order: a.sort_order === b.sort_order ? a.sort_order + dir : a.sort_order },
    ]);
  }

  return (
    <>
      <PageHeader
        title="Home screen"
        description="Build the app and website home page from sections. Changes appear for customers within seconds."
        actions={
          <Button onClick={() => setEditing({ type: "product_rail", title: "", config: { source: "collection", limit: 12 }, platform: "both", is_active: true })}>
            <Plus /> Add section
          </Button>
        }
      />
      {sections.error ? (
        <ErrorState error={sections.error} onRetry={() => sections.refetch()} />
      ) : !sections.data ? (
        <ListSkeleton />
      ) : list.length === 0 ? (
        <EmptyState icon={<Home />} title="Home screen is empty" />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
          <ol className="space-y-2">
            {list.map((s, i) => (
              <li key={s.id} className={cn("flex items-center gap-3 rounded-xl border bg-card p-3", !s.is_active && "opacity-50")}>
                <span className="flex size-7 items-center justify-center rounded-full bg-muted text-xs font-semibold">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    {s.title || TYPE_LABEL[s.type]} <span className="font-normal text-muted-foreground">· {TYPE_LABEL[s.type]}</span>
                  </p>
                  <p className="flex flex-wrap items-center gap-2 truncate text-xs text-muted-foreground">
                    {describe(s)}
                    {s.platform !== "both" ? <Pill tone="blue">{s.platform === "app" ? "App only" : "Website only"}</Pill> : null}
                    {s.starts_at || s.ends_at ? (
                      <span className="inline-flex items-center gap-1">
                        <CalendarClock className="size-3" /> {s.starts_at ? formatDateTime(s.starts_at) : "now"} → {s.ends_at ? formatDateTime(s.ends_at) : "always"}
                      </span>
                    ) : null}
                  </p>
                </div>
                <Button variant="ghost" size="icon-sm" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">
                  <ArrowUp />
                </Button>
                <Button variant="ghost" size="icon-sm" onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label="Move down">
                  <ArrowDown />
                </Button>
                <Switch checked={s.is_active} onCheckedChange={(v) => patch.mutate([{ id: s.id, is_active: v }])} aria-label="Show section" />
                <Button variant="ghost" size="icon-sm" onClick={() => setEditing(s)} aria-label="Edit">
                  <Pencil />
                </Button>
                <Button variant="ghost" size="icon-sm" onClick={() => setDeleting(s)} aria-label="Delete">
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ol>
          <div className="hidden rounded-[2rem] border-8 border-zinc-800 bg-zinc-50 p-2 lg:block">
            <p className="mb-2 flex items-center justify-center gap-1 text-xs text-muted-foreground">
              <Smartphone className="size-3" /> Order preview
            </p>
            <div className="space-y-1.5">
              {list
                .filter((s) => s.is_active)
                .map((s) => (
                  <div
                    key={s.id}
                    className={cn(
                      "rounded-md px-2 text-[10px]",
                      s.type === "banner_carousel" ? "h-16 bg-brand/80 pt-1 text-white" : s.type === "category_grid" ? "h-14 bg-white" : s.type === "offer_strip" ? "h-6 bg-teal-600 text-white" : s.type === "text_notice" ? "h-5 bg-emerald-50" : "h-12 bg-white",
                    )}
                  >
                    {s.title || TYPE_LABEL[s.type]}
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      <SectionDialog section={editing} onClose={() => setEditing(null)} onSave={(s) => save.mutate(s)} saving={save.isPending} />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this section?"
        description="It disappears from the home screen. You can switch it off instead to keep it for later."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          const { error } = await supabaseBrowser().from("home_sections").delete().eq("id", deleting!.id);
          if (error) toast.error(errorMessage(error));
          invalidate();
        }}
      />
    </>
  );
}

function SectionDialog({
  section,
  onClose,
  onSave,
  saving,
}: {
  section: Partial<HomeSection> | null;
  onClose: () => void;
  onSave: (s: Partial<HomeSection>) => void;
  saving: boolean;
}) {
  const [draft, setDraft] = useState<Partial<HomeSection> | null>(section);
  const [lastSection, setLastSection] = useState(section);
  if (section !== lastSection) {
    setLastSection(section);
    setDraft(section);
  }
  const cats = useCategories();
  const collections = useQuery({
    queryKey: ["collections", "mini"],
    queryFn: async () => (await supabaseBrowser().from("collections").select("id, name").order("sort_order")).data ?? [],
  });
  if (!draft) return null;
  const c = (draft.config ?? {}) as Config;
  const setC = (patch: Config) => setDraft({ ...draft, config: { ...c, ...patch } as NonNullable<Json> });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{draft.id ? "Edit section" : "New section"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Type">
              <NativeSelect value={draft.type} disabled={Boolean(draft.id)} onChange={(e) => setDraft({ ...draft, type: e.target.value as SectionType, config: {} })}>
                {Object.entries(TYPE_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Show on">
              <NativeSelect value={draft.platform ?? "both"} onChange={(e) => setDraft({ ...draft, platform: e.target.value as Enum<"platform_target"> })}>
                <option value="both">App and website</option>
                <option value="app">App only</option>
                <option value="web">Website only</option>
              </NativeSelect>
            </Field>
            <Field label="Title">
              <Input value={draft.title ?? ""} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </Field>
            <Field label="Subtitle">
              <Input value={draft.subtitle ?? ""} onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })} />
            </Field>
          </div>

          {draft.type === "product_rail" ? (
            <div className="space-y-3 rounded-lg border p-3">
              <div className="grid gap-3 sm:grid-cols-[1fr_100px]">
                <Field label="Products from">
                  <NativeSelect value={String(c.source ?? "collection")} onChange={(e) => setC({ source: e.target.value })}>
                    {RAIL_SOURCES.map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
                <Field label="How many">
                  <Input type="number" min={4} max={30} value={Number(c.limit ?? 12)} onChange={(e) => setC({ limit: Number(e.target.value) })} />
                </Field>
              </div>
              {c.source === "collection" ? (
                <Field label="Collection">
                  <NativeSelect value={String(c.collection_id ?? "")} onChange={(e) => setC({ collection_id: e.target.value })}>
                    <option value="">Choose…</option>
                    {(collections.data ?? []).map((col) => (
                      <option key={col.id} value={col.id}>
                        {col.name}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
              ) : c.source === "manual" ? (
                <ProductPicker value={(c.product_ids as string[]) ?? []} onChange={(ids) => setC({ product_ids: ids })} />
              ) : c.source === "category" ? (
                <Field label="Category">
                  <NativeSelect value={String(c.category_id ?? "")} onChange={(e) => setC({ category_id: e.target.value })}>
                    <option value="">Choose…</option>
                    {cats.data?.tree.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name_en}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
              ) : null}
            </div>
          ) : draft.type === "category_grid" ? (
            <div className="space-y-3 rounded-lg border p-3">
              <Field label="Columns on phone">
                <NativeSelect value={String(c.columns ?? 4)} onChange={(e) => setC({ columns: Number(e.target.value) })}>
                  <option value="3">3</option>
                  <option value="4">4</option>
                  <option value="5">5</option>
                </NativeSelect>
              </Field>
              <p className="text-sm font-medium">Categories (none selected = all)</p>
              <div className="grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto">
                {cats.data?.tree.map((cat) => {
                  const ids = (c.category_ids as string[]) ?? [];
                  return (
                    <label key={cat.id} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={ids.includes(cat.id)}
                        onCheckedChange={(v) => setC({ category_ids: v ? [...ids, cat.id] : ids.filter((x) => x !== cat.id) })}
                      />
                      {cat.name_en}
                    </label>
                  );
                })}
              </div>
            </div>
          ) : draft.type === "offer_strip" ? (
            <div className="space-y-3 rounded-lg border p-3">
              <ImageUpload value={(c.image_url as string) ?? null} onChange={(url) => setC({ image_url: url })} folder="banners" aspect="strip" maxSide={1600} label="Upload strip (1200×260)" />
              <LinkEditor
                type={(c.link_type as LinkType) ?? "none"}
                value={(c.link_value as string) ?? null}
                onChange={(t, v) => setC({ link_type: t, link_value: v })}
              />
            </div>
          ) : draft.type === "text_notice" ? (
            <div className="space-y-3 rounded-lg border p-3">
              <Field label="Text">
                <Input value={String(c.text ?? "")} onChange={(e) => setC({ text: e.target.value })} />
              </Field>
              <div className="flex gap-4 text-xs">
                <label className="flex items-center gap-2">
                  <input type="color" value={String(c.bg_color ?? "#ECFDF3")} onChange={(e) => setC({ bg_color: e.target.value })} className="size-8 rounded border" /> Background
                </label>
                <label className="flex items-center gap-2">
                  <input type="color" value={String(c.text_color ?? "#14532D")} onChange={(e) => setC({ text_color: e.target.value })} className="size-8 rounded border" /> Text
                </label>
              </div>
            </div>
          ) : draft.type === "brand_rail" ? (
            <Field label="Brands" hint="Comma separated, exactly as entered on products">
              <Input value={((c.brands as string[]) ?? []).join(", ")} onChange={(e) => setC({ brands: e.target.value.split(",").map((b) => b.trim()).filter(Boolean) })} />
            </Field>
          ) : (
            <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">Shows all active banners in order. Manage them under Banners.</p>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Show from" hint="Optional schedule">
              <Input type="datetime-local" value={toLocalInput(draft.starts_at ?? null)} onChange={(e) => setDraft({ ...draft, starts_at: fromLocalInput(e.target.value) })} />
            </Field>
            <Field label="Show until">
              <Input type="datetime-local" value={toLocalInput(draft.ends_at ?? null)} onChange={(e) => setDraft({ ...draft, ends_at: fromLocalInput(e.target.value) })} />
            </Field>
          </div>
        </div>
        <DialogFooter>
          <Button disabled={saving} onClick={() => onSave(draft)}>
            Save section
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
