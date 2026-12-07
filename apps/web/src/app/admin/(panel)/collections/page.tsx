"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LayoutGrid, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errorMessage, slugify } from "@/lib/format";
import type { Row } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, ErrorState, Field, ListSkeleton, PageHeader } from "@/components/admin/common";
import { ProductPicker } from "@/components/admin/product-picker";

type Collection = Row<"collections"> & { collection_products: { product_id: string; sort_order: number }[] };
type Draft = { id?: string; name: string; description: string; is_active: boolean; productIds: string[] };

export default function CollectionsPage() {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Draft | null>(null);

  const list = useQuery({
    queryKey: ["collections"],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser()
        .from("collections")
        .select("*, collection_products(product_id, sort_order)")
        .order("sort_order");
      if (error) throw error;
      return data as unknown as Collection[];
    },
  });

  const save = useMutation({
    mutationFn: async (d: Draft) => {
      const db = supabaseBrowser();
      const row = { name: d.name.trim(), description: d.description, is_active: d.is_active, slug: slugify(d.name) };
      let id = d.id;
      if (id) {
        const { error } = await db.from("collections").update(row).eq("id", id);
        if (error) throw error;
      } else {
        const { data, error } = await db.from("collections").insert(row).select("id").single();
        if (error) throw error;
        id = data.id;
      }
      const { error: delErr } = await db.from("collection_products").delete().eq("collection_id", id);
      if (delErr) throw delErr;
      if (d.productIds.length) {
        const { error } = await db
          .from("collection_products")
          .insert(d.productIds.map((product_id, i) => ({ collection_id: id!, product_id, sort_order: i })));
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success("Collection saved");
      setDraft(null);
      void qc.invalidateQueries({ queryKey: ["collections"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <>
      <PageHeader
        title="Collections"
        description="Named groups of products (e.g. 'Diwali essentials') used in Home screen rails."
        actions={
          <Button onClick={() => setDraft({ name: "", description: "", is_active: true, productIds: [] })}>
            <Plus /> New collection
          </Button>
        }
      />
      {list.error ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !list.data ? (
        <ListSkeleton />
      ) : list.data.length === 0 ? (
        <EmptyState icon={<LayoutGrid />} title="No collections yet" />
      ) : (
        <div className="divide-y rounded-xl border bg-card">
          {list.data.map((c) => (
            <div key={c.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{c.name}</p>
                <p className="text-xs text-muted-foreground">
                  {c.collection_products.length} products · {c.description}
                </p>
              </div>
              <span className="text-xs text-muted-foreground">{c.is_active ? "Active" : "Hidden"}</span>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Edit"
                onClick={() =>
                  setDraft({
                    id: c.id,
                    name: c.name,
                    description: c.description,
                    is_active: c.is_active,
                    productIds: [...c.collection_products].sort((a, b) => a.sort_order - b.sort_order).map((x) => x.product_id),
                  })
                }
              >
                <Pencil />
              </Button>
            </div>
          ))}
        </div>
      )}

      <Dialog open={draft !== null} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Edit collection" : "New collection"}</DialogTitle>
          </DialogHeader>
          {draft ? (
            <div className="space-y-3">
              <Field label="Name">
                <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              </Field>
              <Field label="Description">
                <Input value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={draft.is_active} onCheckedChange={(v) => setDraft({ ...draft, is_active: v })} /> Active
              </label>
              <Field label="Products">
                <ProductPicker value={draft.productIds} onChange={(ids) => setDraft({ ...draft, productIds: ids })} />
              </Field>
            </div>
          ) : null}
          <DialogFooter>
            <Button disabled={!draft?.name.trim() || save.isPending} onClick={() => draft && save.mutate(draft)}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
