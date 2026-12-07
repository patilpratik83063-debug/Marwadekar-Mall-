"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/format";
import type { Profile, Row } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ErrorState, Field, ListSkeleton, NativeSelect, PageHeader, Pill } from "@/components/admin/common";
import { createStaffAccount, setStaffBlocked, type CreateStaffInput } from "./actions";

const PERMS = [
  ["can_orders", "Orders"], ["can_catalogue", "Products & catalogue"], ["can_stock", "Stock"],
  ["can_offers", "Coupons"], ["can_settings", "Store settings"], ["can_reports", "Reports"],
] as const;
type PermKey = (typeof PERMS)[number][0];

const EMPTY: CreateStaffInput = {
  loginId: "", password: "", fullName: "", phone: "", role: "staff",
  permissions: { can_orders: true, can_catalogue: false, can_stock: true, can_offers: false, can_settings: false, can_reports: false },
};

export default function StaffPage() {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<CreateStaffInput | null>(null);
  const staff = useQuery({
    queryKey: ["staff"],
    queryFn: async () => {
      const db = supabaseBrowser();
      const [{ data: people, error }, { data: perms }] = await Promise.all([
        db.from("profiles").select("*").in("role", ["admin", "staff", "delivery"]).order("created_at"),
        db.from("staff_permissions").select("*"),
      ]);
      if (error) throw error;
      const byId = new Map((perms ?? []).map((p) => [p.user_id, p]));
      return (people as Profile[]).map((p) => ({ ...p, perms: byId.get(p.id) as Row<"staff_permissions"> | undefined }));
    },
  });
  const invalidate = () => void qc.invalidateQueries({ queryKey: ["staff"] });

  const create = useMutation({
    mutationFn: async (d: CreateStaffInput) => {
      const res = await createStaffAccount(d);
      if (!res.ok) throw new Error(res.error);
    },
    onSuccess: () => {
      toast.success("Login created. Share the Login ID and password with them.");
      setDraft(null);
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const setPerm = useMutation({
    mutationFn: async ({ userId, key, value }: { userId: string; key: PermKey; value: boolean }) => {
      const { error } = await supabaseBrowser().from("staff_permissions").upsert({ user_id: userId, [key]: value } as Row<"staff_permissions">);
      if (error) throw error;
    },
    onSuccess: invalidate,
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <>
      <PageHeader
        title="Staff"
        description="Give shop staff and delivery people their own login with only the access they need."
        actions={
          <Button onClick={() => setDraft({ ...EMPTY, permissions: { ...EMPTY.permissions } })}>
            <Plus /> Add staff
          </Button>
        }
      />
      {staff.error ? (
        <ErrorState error={staff.error} onRetry={() => staff.refetch()} />
      ) : !staff.data ? (
        <ListSkeleton />
      ) : (
        <div className="divide-y rounded-xl border bg-card">
          {staff.data.map((s) => (
            <div key={s.id} className={cn("flex flex-wrap items-center gap-3 px-4 py-3", s.is_blocked && "opacity-50")}>
              <ShieldCheck className="size-5 text-brand" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  {s.full_name ?? "Staff"} <Pill tone={s.role === "admin" ? "red" : "blue"}>{s.role}</Pill>
                </p>
                <p className="text-xs text-muted-foreground">Login ID: {s.login_id ?? "—"}</p>
              </div>
              {s.role !== "admin" ? (
                <div className="flex flex-wrap gap-3 text-xs">
                  {PERMS.map(([key, label]) => (
                    <label key={key} className="flex items-center gap-1.5">
                      <Checkbox checked={Boolean(s.perms?.[key])} onCheckedChange={(v) => setPerm.mutate({ userId: s.id, key, value: Boolean(v) })} />
                      {label}
                    </label>
                  ))}
                </div>
              ) : (
                <span className="text-xs text-muted-foreground">Full access</span>
              )}
              {s.role !== "admin" ? (
                <label className="flex items-center gap-2 text-xs">
                  <Switch
                    size="sm"
                    checked={!s.is_blocked}
                    onCheckedChange={async (on) => {
                      const res = await setStaffBlocked(s.id, !on);
                      if (!res.ok) toast.error(res.error ?? "Failed");
                      invalidate();
                    }}
                  />
                  Active
                </label>
              ) : null}
            </div>
          ))}
        </div>
      )}

      <Dialog open={draft !== null} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New staff login</DialogTitle>
          </DialogHeader>
          {draft ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Name">
                <Input value={draft.fullName} onChange={(e) => setDraft({ ...draft, fullName: e.target.value })} />
              </Field>
              <Field label="Phone">
                <Input value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />
              </Field>
              <Field label="Login ID">
                <Input value={draft.loginId} onChange={(e) => setDraft({ ...draft, loginId: e.target.value })} autoComplete="off" />
              </Field>
              <Field label="Password" hint="At least 8 characters">
                <Input type="password" value={draft.password} onChange={(e) => setDraft({ ...draft, password: e.target.value })} autoComplete="new-password" />
              </Field>
              <Field label="Role" className="sm:col-span-2">
                <NativeSelect value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value as CreateStaffInput["role"] })}>
                  <option value="staff">Shop staff</option>
                  <option value="delivery">Delivery partner</option>
                  <option value="admin">Admin (full access)</option>
                </NativeSelect>
              </Field>
              {draft.role !== "admin" ? (
                <div className="grid grid-cols-2 gap-2 sm:col-span-2">
                  {PERMS.map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={draft.permissions[key]}
                        onCheckedChange={(v) => setDraft({ ...draft, permissions: { ...draft.permissions, [key]: Boolean(v) } })}
                      />
                      {label}
                    </label>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
          <DialogFooter>
            <Button disabled={create.isPending} onClick={() => draft && create.mutate(draft)}>
              Create login
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
