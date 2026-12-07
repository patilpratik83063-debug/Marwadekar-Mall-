"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errorMessage, formatDate, rupees } from "@/lib/format";
import type { Row, Zone } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog, Field, ListSkeleton, MoneyInput, PageHeader, Pill } from "@/components/admin/common";

type Template = Row<"slot_templates">;
type Slot = Row<"delivery_slots">;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function DeliveryPage() {
  const qc = useQueryClient();
  const [zone, setZone] = useState<Partial<Zone> | null>(null);
  const [tpl, setTpl] = useState<Partial<Template> | null>(null);
  const [delTpl, setDelTpl] = useState<Template | null>(null);
  const invalidate = () => void qc.invalidateQueries({ queryKey: ["delivery"] });

  const data = useQuery({
    queryKey: ["delivery"],
    queryFn: async () => {
      const db = supabaseBrowser();
      const today = new Date().toISOString().slice(0, 10);
      const [z, t, s] = await Promise.all([
        db.from("delivery_zones").select("*").order("sort_order"),
        db.from("slot_templates").select("*").order("sort_order"),
        db.from("delivery_slots").select("*").gte("slot_date", today).order("slot_date").order("start_time").limit(60),
      ]);
      if (z.error) throw z.error;
      return { zones: z.data as Zone[], templates: (t.data ?? []) as Template[], slots: (s.data ?? []) as Slot[] };
    },
  });

  const saveZone = useMutation({
    mutationFn: async (z: Partial<Zone>) => {
      if (!z.name?.trim()) throw new Error("Zone name is required.");
      const row = {
        name: z.name.trim(), pincodes: z.pincodes ?? [], radius_km: z.radius_km ?? null, fee_paise: z.fee_paise ?? null,
        min_order_paise: z.min_order_paise ?? null, is_active: z.is_active ?? true, sort_order: z.sort_order ?? 99,
      };
      const db = supabaseBrowser();
      const { error } = z.id ? await db.from("delivery_zones").update(row).eq("id", z.id) : await db.from("delivery_zones").insert(row);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Zone saved");
      setZone(null);
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const saveTpl = useMutation({
    mutationFn: async (t: Partial<Template>) => {
      if (!t.start_time || !t.end_time || t.end_time <= t.start_time) throw new Error("End time must be after start time.");
      const fmt = (x: string) => {
        const [h, m] = x.split(":").map(Number);
        const ap = h >= 12 ? "PM" : "AM";
        const hh = h % 12 || 12;
        return m ? `${hh}:${String(m).padStart(2, "0")} ${ap}` : `${hh} ${ap}`;
      };
      const row = {
        label: t.label?.trim() || `${fmt(t.start_time)} – ${fmt(t.end_time)}`,
        start_time: t.start_time, end_time: t.end_time, capacity: t.capacity ?? 15, cutoff_minutes: t.cutoff_minutes ?? 60,
        weekdays: t.weekdays ?? [0, 1, 2, 3, 4, 5, 6], is_active: t.is_active ?? true, sort_order: t.sort_order ?? 99,
      };
      const db = supabaseBrowser();
      const { error } = t.id ? await db.from("slot_templates").update(row).eq("id", t.id) : await db.from("slot_templates").insert(row);
      if (error) throw error;
      await db.rpc("generate_delivery_slots", { p_days: 3 });
    },
    onSuccess: () => {
      toast.success("Slot saved");
      setTpl(null);
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const patchSlot = useMutation({
    mutationFn: async ({ id, ...p }: { id: string } & Partial<Slot>) => {
      const { error } = await supabaseBrowser().from("delivery_slots").update(p).eq("id", id);
      if (error) throw error;
    },
    onSuccess: invalidate,
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (!data.data) return <ListSkeleton rows={8} />;
  const { zones, templates, slots } = data.data;

  return (
    <>
      <PageHeader title="Delivery" description="Where you deliver, what it costs, and the time slots customers can choose." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              Delivery zones
              <Button size="sm" onClick={() => setZone({ name: "", pincodes: [], is_active: true })}>
                <Plus /> Zone
              </Button>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {zones.map((z) => (
                <li key={z.id} className={cn("flex items-center gap-3 py-2.5", !z.is_active && "opacity-50")}>
                  <MapPin className="size-4 text-brand" />
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-medium">{z.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {z.pincodes.length ? `PIN ${z.pincodes.join(", ")}` : ""}
                      {z.radius_km ? ` · within ${z.radius_km} km` : ""}
                      {" · "}fee {z.fee_paise === null ? "default" : rupees(z.fee_paise)}
                      {z.min_order_paise !== null ? ` · min ${rupees(z.min_order_paise)}` : ""}
                    </p>
                  </div>
                  <Button variant="ghost" size="icon-sm" onClick={() => setZone(z)} aria-label="Edit zone">
                    <Pencil />
                  </Button>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">Fee/minimum left empty use the defaults from Store settings → Delivery & fees.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              Daily time slots
              <Button size="sm" onClick={() => setTpl({ start_time: "09:00", end_time: "11:00", capacity: 15, cutoff_minutes: 60, is_active: true })}>
                <Plus /> Slot
              </Button>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {templates.map((t) => (
                <li key={t.id} className={cn("flex items-center gap-3 py-2.5 text-sm", !t.is_active && "opacity-50")}>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{t.label}</p>
                    <p className="text-xs text-muted-foreground">
                      {t.capacity} orders · closes {t.cutoff_minutes} min before ·{" "}
                      {t.weekdays.length === 7 ? "every day" : t.weekdays.map((d) => WEEKDAYS[d]).join(", ")}
                    </p>
                  </div>
                  <Button variant="ghost" size="icon-sm" onClick={() => setTpl(t)} aria-label="Edit slot">
                    <Pencil />
                  </Button>
                  <Button variant="ghost" size="icon-sm" onClick={() => setDelTpl(t)} aria-label="Delete slot">
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
            <Button
              variant="outline"
              size="sm"
              className="mt-2"
              onClick={async () => {
                const { data: n, error } = await supabaseBrowser().rpc("generate_delivery_slots", { p_days: 7 });
                if (error) toast.error(errorMessage(error));
                else toast.success(`${n} new slots created for the next 7 days`);
                invalidate();
              }}
            >
              <CalendarPlus /> Create slots for next 7 days
            </Button>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Upcoming slots</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {slots.map((s) => {
              const full = s.booked_count >= s.capacity;
              return (
                <div key={s.id} className={cn("rounded-lg border p-2.5 text-sm", !s.is_active && "opacity-50")}>
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{formatDate(s.slot_date)}</span>
                    <Switch size="sm" checked={s.is_active} onCheckedChange={(v) => patchSlot.mutate({ id: s.id, is_active: v })} aria-label="Slot open" />
                  </div>
                  <p className="text-muted-foreground">{s.label}</p>
                  <div className="mt-1 flex items-center gap-2">
                    <div className="h-1.5 flex-1 rounded-full bg-muted">
                      <div className={cn("h-full rounded-full", full ? "bg-destructive" : "bg-brand")} style={{ width: `${Math.min(100, (s.booked_count / Math.max(s.capacity, 1)) * 100)}%` }} />
                    </div>
                    <span className="text-xs tabular-nums">
                      {s.booked_count}/{s.capacity}
                    </span>
                    {full ? <Pill tone="red">Full</Pill> : null}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Dialog open={zone !== null} onOpenChange={(o) => !o && setZone(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{zone?.id ? "Edit zone" : "New zone"}</DialogTitle>
          </DialogHeader>
          {zone ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Area name" className="sm:col-span-2">
                <Input value={zone.name ?? ""} onChange={(e) => setZone({ ...zone, name: e.target.value })} />
              </Field>
              <Field label="PIN codes" hint="Comma separated">
                <Input value={(zone.pincodes ?? []).join(", ")} onChange={(e) => setZone({ ...zone, pincodes: e.target.value.split(/[,\s]+/).filter(Boolean) })} />
              </Field>
              <Field label="Radius from store (km)" hint="Optional">
                <Input inputMode="decimal" value={zone.radius_km ?? ""} onChange={(e) => setZone({ ...zone, radius_km: e.target.value ? Number(e.target.value) : null })} />
              </Field>
              <Field label="Delivery fee" hint="Empty = default">
                <MoneyInput valuePaise={zone.fee_paise ?? null} onChangePaise={(p) => setZone({ ...zone, fee_paise: p })} />
              </Field>
              <Field label="Minimum order" hint="Empty = default">
                <MoneyInput valuePaise={zone.min_order_paise ?? null} onChangePaise={(p) => setZone({ ...zone, min_order_paise: p })} />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={zone.is_active ?? true} onCheckedChange={(v) => setZone({ ...zone, is_active: v })} /> Delivering here
              </label>
            </div>
          ) : null}
          <DialogFooter>
            <Button disabled={saveZone.isPending} onClick={() => zone && saveZone.mutate(zone)}>
              Save zone
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={tpl !== null} onOpenChange={(o) => !o && setTpl(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tpl?.id ? "Edit slot" : "New slot"}</DialogTitle>
          </DialogHeader>
          {tpl ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="From">
                <Input type="time" value={tpl.start_time?.slice(0, 5) ?? ""} onChange={(e) => setTpl({ ...tpl, start_time: e.target.value, label: tpl.id ? tpl.label : "" })} />
              </Field>
              <Field label="To">
                <Input type="time" value={tpl.end_time?.slice(0, 5) ?? ""} onChange={(e) => setTpl({ ...tpl, end_time: e.target.value, label: tpl.id ? tpl.label : "" })} />
              </Field>
              <Field label="Max orders">
                <Input type="number" min={1} value={tpl.capacity ?? 15} onChange={(e) => setTpl({ ...tpl, capacity: Number(e.target.value) })} />
              </Field>
              <Field label="Stop taking orders (min before)">
                <Input type="number" min={0} value={tpl.cutoff_minutes ?? 60} onChange={(e) => setTpl({ ...tpl, cutoff_minutes: Number(e.target.value) })} />
              </Field>
              <Field label="Label" hint="Leave empty to generate" className="sm:col-span-2">
                <Input value={tpl.label ?? ""} onChange={(e) => setTpl({ ...tpl, label: e.target.value })} />
              </Field>
              <div className="flex flex-wrap gap-1.5 sm:col-span-2">
                {WEEKDAYS.map((d, i) => {
                  const on = (tpl.weekdays ?? [0, 1, 2, 3, 4, 5, 6]).includes(i);
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        const cur = tpl.weekdays ?? [0, 1, 2, 3, 4, 5, 6];
                        setTpl({ ...tpl, weekdays: on ? cur.filter((x) => x !== i) : [...cur, i].sort() });
                      }}
                      className={cn("rounded-full border px-3 py-1 text-xs", on ? "border-brand bg-brand text-white" : "bg-background")}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
          <DialogFooter>
            <Button disabled={saveTpl.isPending} onClick={() => tpl && saveTpl.mutate(tpl)}>
              Save slot
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={delTpl !== null}
        onOpenChange={(o) => !o && setDelTpl(null)}
        title={`Delete the ${delTpl?.label} slot?`}
        description="No new slots will be created from it. Already-created slots and orders stay."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          const { error } = await supabaseBrowser().from("slot_templates").delete().eq("id", delTpl!.id);
          if (error) toast.error(errorMessage(error));
          invalidate();
        }}
      />
    </>
  );
}
