"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Image as ImageIcon, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errorMessage, formatDateTime } from "@/lib/format";
import type { Banner, Enum } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog, EmptyState, ErrorState, Field, ListSkeleton, NativeSelect, PageHeader } from "@/components/admin/common";
import { ImageUpload } from "@/components/admin/image-upload";
import { LinkEditor, fromLocalInput, toLocalInput } from "@/components/admin/link-editor";

export default function BannersPage() {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Partial<Banner> | null>(null);
  const [deleting, setDeleting] = useState<Banner | null>(null);

  const banners = useQuery({
    queryKey: ["banners"],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("banners").select("*").order("sort_order");
      if (error) throw error;
      return data as Banner[];
    },
  });
  const invalidate = () => void qc.invalidateQueries({ queryKey: ["banners"] });

  const patch = useMutation({
    mutationFn: async (rows: Array<{ id: string } & Partial<Banner>>) => {
      for (const { id, ...p } of rows) {
        const { error } = await supabaseBrowser().from("banners").update(p).eq("id", id);
        if (error) throw error;
      }
    },
    onSuccess: invalidate,
    onError: (e) => toast.error(errorMessage(e)),
  });

  const save = useMutation({
    mutationFn: async (b: Partial<Banner>) => {
      if (!b.image_url) throw new Error("Upload a banner image first.");
      const db = supabaseBrowser();
      const row = {
        title: b.title ?? "", image_url: b.image_url, link_type: b.link_type ?? "none", link_value: b.link_value ?? null,
        platform: b.platform ?? "both", starts_at: b.starts_at ?? null, ends_at: b.ends_at ?? null, is_active: b.is_active ?? true,
      };
      const { error } = b.id
        ? await db.from("banners").update(row).eq("id", b.id)
        : await db.from("banners").insert({ ...row, sort_order: (banners.data?.at(-1)?.sort_order ?? 0) + 1 });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Banner saved — live in the app");
      setDraft(null);
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const list = banners.data ?? [];
  return (
    <>
      <PageHeader
        title="Banners"
        description="Slides at the top of the home screen. Best size: 1200 × 480 px."
        actions={
          <Button onClick={() => setDraft({ link_type: "none", platform: "both", is_active: true })}>
            <Plus /> Add banner
          </Button>
        }
      />
      {banners.error ? (
        <ErrorState error={banners.error} onRetry={() => banners.refetch()} />
      ) : !banners.data ? (
        <ListSkeleton />
      ) : list.length === 0 ? (
        <EmptyState icon={<ImageIcon />} title="No banners yet" />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((b, i) => (
            <div key={b.id} className={cn("overflow-hidden rounded-xl border bg-card", !b.is_active && "opacity-50")}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={b.image_url} alt={b.title} className="aspect-[5/2] w-full object-cover" />
              <div className="flex items-center gap-1 p-2">
                <div className="min-w-0 flex-1 px-1">
                  <p className="truncate text-sm font-medium">{b.title || "Untitled"}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {b.link_type === "none" ? "No link" : `→ ${b.link_type}: ${b.link_value}`}
                    {b.ends_at ? ` · until ${formatDateTime(b.ends_at)}` : ""}
                  </p>
                </div>
                <Button variant="ghost" size="icon-sm" disabled={i === 0} onClick={() => patch.mutate([{ id: b.id, sort_order: list[i - 1].sort_order }, { id: list[i - 1].id, sort_order: b.sort_order }])} aria-label="Move earlier">
                  <ArrowUp />
                </Button>
                <Button variant="ghost" size="icon-sm" disabled={i === list.length - 1} onClick={() => patch.mutate([{ id: b.id, sort_order: list[i + 1].sort_order }, { id: list[i + 1].id, sort_order: b.sort_order }])} aria-label="Move later">
                  <ArrowDown />
                </Button>
                <Switch checked={b.is_active} onCheckedChange={(v) => patch.mutate([{ id: b.id, is_active: v }])} aria-label="Active" />
                <Button variant="ghost" size="icon-sm" onClick={() => setDraft(b)} aria-label="Edit">
                  <Pencil />
                </Button>
                <Button variant="ghost" size="icon-sm" onClick={() => setDeleting(b)} aria-label="Delete">
                  <Trash2 />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={draft !== null} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Edit banner" : "New banner"}</DialogTitle>
          </DialogHeader>
          {draft ? (
            <div className="space-y-3">
              <ImageUpload value={draft.image_url ?? null} onChange={(url) => setDraft({ ...draft, image_url: url ?? undefined })} folder="banners" aspect="wide" maxSide={1600} label="Upload banner" />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Title" hint="For your reference and screen readers">
                  <Input value={draft.title ?? ""} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
                </Field>
                <Field label="Show on">
                  <NativeSelect value={draft.platform ?? "both"} onChange={(e) => setDraft({ ...draft, platform: e.target.value as Enum<"platform_target"> })}>
                    <option value="both">App and website</option>
                    <option value="app">App only</option>
                    <option value="web">Website only</option>
                  </NativeSelect>
                </Field>
              </div>
              <LinkEditor type={draft.link_type ?? "none"} value={draft.link_value ?? null} onChange={(t, v) => setDraft({ ...draft, link_type: t, link_value: v })} />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Show from">
                  <Input type="datetime-local" value={toLocalInput(draft.starts_at ?? null)} onChange={(e) => setDraft({ ...draft, starts_at: fromLocalInput(e.target.value) })} />
                </Field>
                <Field label="Show until">
                  <Input type="datetime-local" value={toLocalInput(draft.ends_at ?? null)} onChange={(e) => setDraft({ ...draft, ends_at: fromLocalInput(e.target.value) })} />
                </Field>
              </div>
            </div>
          ) : null}
          <DialogFooter>
            <Button disabled={save.isPending} onClick={() => draft && save.mutate(draft)}>
              Save banner
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this banner?"
        description="Switch it off instead if you may want it again."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          const { error } = await supabaseBrowser().from("banners").delete().eq("id", deleting!.id);
          if (error) toast.error(errorMessage(error));
          invalidate();
        }}
      />
    </>
  );
}
