"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Tag } from "lucide-react";
import { toast } from "sonner";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errorMessage, formatDate, rupees } from "@/lib/format";
import type { Coupon } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, ErrorState, Field, ListSkeleton, MoneyInput, NativeSelect, PageHeader, Pill } from "@/components/admin/common";
import { fromLocalInput, toLocalInput } from "@/components/admin/link-editor";

const EMPTY: Partial<Coupon> = {
  code: "", description: "", type: "flat", value: 5000, min_order_paise: 0, max_discount_paise: null,
  first_order_only: false, per_user_limit: null, total_usage_limit: null, is_visible: true, is_active: true,
};

export default function CouponsPage() {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Partial<Coupon> | null>(null);
  const coupons = useQuery({
    queryKey: ["coupons"],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("coupons").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data as Coupon[];
    },
  });

  const save = useMutation({
    mutationFn: async (c: Partial<Coupon>) => {
      const code = (c.code ?? "").trim().toUpperCase().replace(/\s+/g, "");
      if (!/^[A-Z0-9_-]{3,20}$/.test(code)) throw new Error("Code must be 3–20 letters/numbers.");
      if (!c.value || c.value <= 0) throw new Error("Enter a discount value.");
      if (c.type === "percent" && c.value > 100) throw new Error("Percentage can't be more than 100.");
      const row = {
        code, description: c.description ?? "", type: c.type!, value: c.value, min_order_paise: c.min_order_paise ?? 0,
        max_discount_paise: c.type === "percent" ? (c.max_discount_paise ?? null) : null, first_order_only: c.first_order_only ?? false,
        per_user_limit: c.per_user_limit ?? null, total_usage_limit: c.total_usage_limit ?? null, valid_from: c.valid_from ?? null,
        valid_to: c.valid_to ?? null, is_visible: c.is_visible ?? true, is_active: c.is_active ?? true,
      };
      const db = supabaseBrowser();
      const { error } = c.id ? await db.from("coupons").update(row).eq("id", c.id) : await db.from("coupons").insert(row);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Coupon saved");
      setDraft(null);
      void qc.invalidateQueries({ queryKey: ["coupons"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const toggle = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabaseBrowser().from("coupons").update({ is_active }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["coupons"] }),
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <>
      <PageHeader
        title="Coupons"
        description="Visible coupons are listed in the cart; hidden ones work only if the customer knows the code."
        actions={
          <Button onClick={() => setDraft({ ...EMPTY })}>
            <Plus /> New coupon
          </Button>
        }
      />
      {coupons.error ? (
        <ErrorState error={coupons.error} onRetry={() => coupons.refetch()} />
      ) : !coupons.data ? (
        <ListSkeleton />
      ) : coupons.data.length === 0 ? (
        <EmptyState icon={<Tag />} title="No coupons yet" />
      ) : (
        <div className="divide-y rounded-xl border bg-card">
          {coupons.data.map((c) => (
            <div key={c.id} className={cn("flex flex-wrap items-center gap-3 px-4 py-3", !c.is_active && "opacity-50")}>
              <span className="rounded-md border-2 border-dashed border-brand/50 px-2 py-1 font-mono text-sm font-semibold text-brand">{c.code}</span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  {c.type === "percent" ? `${c.value}% off` : `${rupees(c.value)} off`}
                  {c.max_discount_paise ? ` up to ${rupees(c.max_discount_paise)}` : ""}
                  {c.min_order_paise ? ` · above ${rupees(c.min_order_paise)}` : ""}
                </p>
                <p className="flex flex-wrap gap-1.5 text-xs text-muted-foreground">
                  Used {c.used_count}
                  {c.total_usage_limit ? ` / ${c.total_usage_limit}` : ""} times
                  {c.first_order_only ? <Pill tone="blue">First order</Pill> : null}
                  {!c.is_visible ? <Pill>Hidden code</Pill> : null}
                  {c.valid_to ? <span>· ends {formatDate(c.valid_to)}</span> : null}
                </p>
              </div>
              <Switch checked={c.is_active} onCheckedChange={(v) => toggle.mutate({ id: c.id, is_active: v })} aria-label="Active" />
              <Button variant="ghost" size="icon-sm" onClick={() => setDraft(c)} aria-label="Edit">
                <Pencil />
              </Button>
            </div>
          ))}
        </div>
      )}

      <Dialog open={draft !== null} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{draft?.id ? `Edit ${draft.code}` : "New coupon"}</DialogTitle>
          </DialogHeader>
          {draft ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Code">
                <Input className="font-mono uppercase" value={draft.code ?? ""} onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })} />
              </Field>
              <Field label="Type">
                <NativeSelect value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value as Coupon["type"], value: e.target.value === "percent" ? 10 : 5000 })}>
                  <option value="flat">Flat ₹ off</option>
                  <option value="percent">% off</option>
                </NativeSelect>
              </Field>
              {draft.type === "percent" ? (
                <>
                  <Field label="Percent off">
                    <Input type="number" min={1} max={100} value={draft.value ?? ""} onChange={(e) => setDraft({ ...draft, value: Number(e.target.value) })} />
                  </Field>
                  <Field label="Max discount" hint="Optional cap">
                    <MoneyInput valuePaise={draft.max_discount_paise ?? null} onChangePaise={(p) => setDraft({ ...draft, max_discount_paise: p })} />
                  </Field>
                </>
              ) : (
                <Field label="Amount off">
                  <MoneyInput valuePaise={draft.value ?? null} onChangePaise={(p) => setDraft({ ...draft, value: p ?? 0 })} />
                </Field>
              )}
              <Field label="Minimum order">
                <MoneyInput valuePaise={draft.min_order_paise ?? 0} onChangePaise={(p) => setDraft({ ...draft, min_order_paise: p ?? 0 })} />
              </Field>
              <Field label="Description" className="sm:col-span-2">
                <Input value={draft.description ?? ""} onChange={(e) => setDraft({ ...draft, description: e.target.value })} placeholder="Shown to customers" />
              </Field>
              <Field label="Uses per customer" hint="Empty = unlimited">
                <Input type="number" min={1} value={draft.per_user_limit ?? ""} onChange={(e) => setDraft({ ...draft, per_user_limit: e.target.value ? Number(e.target.value) : null })} />
              </Field>
              <Field label="Total uses" hint="Empty = unlimited">
                <Input type="number" min={1} value={draft.total_usage_limit ?? ""} onChange={(e) => setDraft({ ...draft, total_usage_limit: e.target.value ? Number(e.target.value) : null })} />
              </Field>
              <Field label="Valid from">
                <Input type="datetime-local" value={toLocalInput(draft.valid_from ?? null)} onChange={(e) => setDraft({ ...draft, valid_from: fromLocalInput(e.target.value) })} />
              </Field>
              <Field label="Valid until">
                <Input type="datetime-local" value={toLocalInput(draft.valid_to ?? null)} onChange={(e) => setDraft({ ...draft, valid_to: fromLocalInput(e.target.value) })} />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={draft.first_order_only ?? false} onCheckedChange={(v) => setDraft({ ...draft, first_order_only: v })} /> First order only
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={draft.is_visible ?? true} onCheckedChange={(v) => setDraft({ ...draft, is_visible: v })} /> Show in coupon list
              </label>
            </div>
          ) : null}
          <DialogFooter>
            <Button disabled={save.isPending} onClick={() => draft && save.mutate(draft)}>
              Save coupon
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
