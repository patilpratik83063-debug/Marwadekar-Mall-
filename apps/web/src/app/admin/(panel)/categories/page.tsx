"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, FolderTree, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useCategories } from "@/hooks/use-categories";
import { errorMessage, slugify } from "@/lib/format";
import type { Category } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, ErrorState, Field, ListSkeleton, NativeSelect, PageHeader } from "@/components/admin/common";
import { ImageUpload } from "@/components/admin/image-upload";

type Draft = Partial<Category> & { name_en: string };

export default function CategoriesPage() {
  const qc = useQueryClient();
  const cats = useCategories();
  const [draft, setDraft] = useState<Draft | null>(null);

  const save = useMutation({
    mutationFn: async (d: Draft) => {
      const db = supabaseBrowser();
      const row = {
        name_en: d.name_en.trim(),
        name_mr: d.name_mr?.trim() || null,
        slug: d.slug?.trim() || slugify(d.name_en),
        parent_id: d.parent_id || null,
        icon: d.icon || null,
        color: d.color || null,
        image_url: d.image_url || null,
        sort_order: d.sort_order ?? 999,
        is_active: d.is_active ?? true,
      };
      const { error } = d.id ? await db.from("categories").update(row).eq("id", d.id) : await db.from("categories").insert(row);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Category saved");
      setDraft(null);
      void qc.invalidateQueries({ queryKey: ["categories"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const patch = useMutation({
    mutationFn: async (rows: Array<{ id: string } & Partial<Category>>) => {
      const db = supabaseBrowser();
      for (const { id, ...p } of rows) {
        const { error } = await db.from("categories").update(p).eq("id", id);
        if (error) throw error;
      }
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["categories"] }),
    onError: (e) => toast.error(errorMessage(e)),
  });

  function move(list: Category[], index: number, dir: -1 | 1) {
    const other = list[index + dir];
    if (!other) return;
    const a = list[index];
    patch.mutate([
      { id: a.id, sort_order: other.sort_order },
      { id: other.id, sort_order: a.sort_order === other.sort_order ? a.sort_order + dir : a.sort_order },
    ]);
  }

  function Row({ c, list, index, child }: { c: Category; list: Category[]; index: number; child?: boolean }) {
    return (
      <div className={cn("flex items-center gap-3 px-3 py-2", child && "pl-12", !c.is_active && "opacity-50")}>
        {c.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={c.image_url} alt="" className={cn("rounded-lg border object-cover", child ? "size-8" : "size-10")} />
        ) : (
          <span className="flex size-10 items-center justify-center rounded-lg bg-muted text-lg">{c.icon}</span>
        )}
        <div className="min-w-0 flex-1">
          <p className={cn("truncate", child ? "text-sm" : "font-medium")}>{c.name_en}</p>
          <p className="truncate text-xs text-muted-foreground" lang="mr">{c.name_mr}</p>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" onClick={() => move(list, index, -1)} disabled={index === 0} aria-label="Move up">
            <ArrowUp />
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={() => move(list, index, 1)} disabled={index === list.length - 1} aria-label="Move down">
            <ArrowDown />
          </Button>
          <Switch checked={c.is_active} onCheckedChange={(v) => patch.mutate([{ id: c.id, is_active: v }])} aria-label="Visible" />
          <Button variant="ghost" size="icon-sm" onClick={() => setDraft(c)} aria-label="Edit">
            <Pencil />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
      <PageHeader
        title="Categories"
        description="Two levels: category → sub-category. Use the arrows to change the order customers see."
        actions={
          <Button onClick={() => setDraft({ name_en: "", is_active: true })}>
            <Plus /> Add category
          </Button>
        }
      />
      {cats.error ? (
        <ErrorState error={cats.error} onRetry={() => cats.refetch()} />
      ) : !cats.data ? (
        <ListSkeleton />
      ) : cats.data.tree.length === 0 ? (
        <EmptyState icon={<FolderTree />} title="No categories yet" />
      ) : (
        <div className="divide-y rounded-xl border bg-card">
          {cats.data.tree.map((c, i) => (
            <div key={c.id}>
              <Row c={c} list={cats.data.tree} index={i} />
              {c.children.map((s, j) => (
                <Row key={s.id} c={s} list={c.children} index={j} child />
              ))}
              <div className="pb-2 pl-12">
                <Button variant="ghost" size="xs" onClick={() => setDraft({ name_en: "", parent_id: c.id, color: c.color, is_active: true })}>
                  <Plus /> Sub-category
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={draft !== null} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Edit category" : "New category"}</DialogTitle>
          </DialogHeader>
          {draft ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Name (English)">
                <Input value={draft.name_en} onChange={(e) => setDraft({ ...draft, name_en: e.target.value })} />
              </Field>
              <Field label="Name (Marathi)">
                <Input lang="mr" value={draft.name_mr ?? ""} onChange={(e) => setDraft({ ...draft, name_mr: e.target.value })} />
              </Field>
              <Field label="Parent">
                <NativeSelect value={draft.parent_id ?? ""} onChange={(e) => setDraft({ ...draft, parent_id: e.target.value || null })}>
                  <option value="">— Top-level category —</option>
                  {cats.data?.tree
                    .filter((c) => c.id !== draft.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name_en}
                      </option>
                    ))}
                </NativeSelect>
              </Field>
              <Field label="URL name (slug)" hint="Leave empty to generate">
                <Input value={draft.slug ?? ""} onChange={(e) => setDraft({ ...draft, slug: e.target.value })} />
              </Field>
              <Field label="Icon (emoji)">
                <Input value={draft.icon ?? ""} onChange={(e) => setDraft({ ...draft, icon: e.target.value })} maxLength={4} />
              </Field>
              <Field label="Tile colour">
                <Input type="color" value={draft.color ?? "#ffffff"} onChange={(e) => setDraft({ ...draft, color: e.target.value })} />
              </Field>
              <div className="sm:col-span-2">
                <p className="mb-1.5 text-sm font-medium">Image</p>
                <ImageUpload value={draft.image_url ?? null} onChange={(url) => setDraft({ ...draft, image_url: url })} folder="categories" maxSide={512} />
              </div>
            </div>
          ) : null}
          <DialogFooter>
            <Button disabled={!draft?.name_en.trim() || save.isPending} onClick={() => draft && save.mutate(draft)}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
