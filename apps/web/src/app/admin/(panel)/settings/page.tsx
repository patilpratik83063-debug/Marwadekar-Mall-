"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/format";
import type { Announcement, AppSettings, Policies, Theme, WeekHours } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ErrorState, Field, ListSkeleton, MoneyInput, PageHeader, Spinner } from "@/components/admin/common";
import { ImageUpload } from "@/components/admin/image-upload";

const DAYS: Array<[keyof WeekHours, string]> = [
  ["mon", "Monday"], ["tue", "Tuesday"], ["wed", "Wednesday"], ["thu", "Thursday"],
  ["fri", "Friday"], ["sat", "Saturday"], ["sun", "Sunday"],
];
const THEME_KEYS: Array<[keyof Theme, string]> = [
  ["primary", "Primary (buttons, highlights)"], ["primary_dark", "Primary dark"], ["accent", "Accent (offers)"],
  ["success", "Savings / success"], ["surface", "Soft background"], ["text", "Text"],
];

function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="flex items-start justify-between gap-4 rounded-lg border p-3">
      <span>
        <span className="text-sm font-medium">{label}</span>
        {hint ? <span className="block text-xs text-muted-foreground">{hint}</span> : null}
      </span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

export default function SettingsPage() {
  const qc = useQueryClient();
  const settings = useQuery({
    queryKey: ["settings"],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("app_settings").select("*").single();
      if (error) throw error;
      return data as AppSettings;
    },
  });

  if (settings.error) return <ErrorState error={settings.error} onRetry={() => settings.refetch()} />;
  if (!settings.data) return <ListSkeleton rows={8} />;
  return <SettingsForm key={settings.data.version} initial={settings.data} onSaved={() => void qc.invalidateQueries({ queryKey: ["settings"] })} />;
}

function SettingsForm({ initial, onSaved }: { initial: AppSettings; onSaved: () => void }) {
  const qc = useQueryClient();
  const [s, setS] = useState<AppSettings>(initial);
  const set = <K extends keyof AppSettings>(k: K, v: AppSettings[K]) => setS((p) => ({ ...p, [k]: v }));
  const theme = (s.theme ?? {}) as Theme;
  const hours = (s.hours ?? {}) as WeekHours;
  const ann = (s.announcement ?? { enabled: false }) as Announcement;
  const policies = (s.policies ?? {}) as Policies;
  const [holidayText, setHolidayText] = useState(s.holidays.join(", "));
  const [popular, setPopular] = useState(s.popular_searches.join(", "));

  const save = useMutation({
    mutationFn: async () => {
      const holidays = holidayText
        .split(/[,\s]+/)
        .map((d) => d.trim())
        .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
      const { id: _id, version: _v, created_at: _c, updated_at: _u, ...rest } = s;
      void _id; void _v; void _c; void _u;
      const { error } = await supabaseBrowser()
        .from("app_settings")
        .update({ ...rest, holidays, popular_searches: popular.split(",").map((p) => p.trim()).filter(Boolean) })
        .eq("id", true);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Settings saved — the app and website update instantly");
      void qc.invalidateQueries({ queryKey: ["store-status"] });
      onSaved();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div className="pb-20">
      <PageHeader title="Store settings" description="Everything customers see — timings, fees, payment options, contact details and policies." />
      <Tabs defaultValue="store">
        <TabsList className="mb-4 flex-wrap">
          <TabsTrigger value="store">Store</TabsTrigger>
          <TabsTrigger value="hours">Timings</TabsTrigger>
          <TabsTrigger value="fees">Delivery & fees</TabsTrigger>
          <TabsTrigger value="payments">Payments</TabsTrigger>
          <TabsTrigger value="app">App & banner</TabsTrigger>
          <TabsTrigger value="policies">Policies</TabsTrigger>
        </TabsList>

        <TabsContent value="store">
          <Card>
            <CardContent className="grid gap-4 pt-1 sm:grid-cols-2">
              <Field label="Store name">
                <Input value={s.store_name} onChange={(e) => set("store_name", e.target.value)} />
              </Field>
              <Field label="Tagline">
                <Input value={s.tagline} onChange={(e) => set("tagline", e.target.value)} />
              </Field>
              <Field label="Phone">
                <Input value={s.contact_phone} onChange={(e) => set("contact_phone", e.target.value)} />
              </Field>
              <Field label="WhatsApp number" hint="With country code, digits only, e.g. 919876543210">
                <Input value={s.whatsapp_number} onChange={(e) => set("whatsapp_number", e.target.value.replace(/\D/g, ""))} />
              </Field>
              <Field label="Email">
                <Input type="email" value={s.email} onChange={(e) => set("email", e.target.value)} />
              </Field>
              <Field label="Google Maps link">
                <Input value={s.map_url} onChange={(e) => set("map_url", e.target.value)} />
              </Field>
              <Field label="Address" className="sm:col-span-2">
                <Textarea rows={2} value={s.address} onChange={(e) => set("address", e.target.value)} />
              </Field>
              <Field label="Store latitude" hint="Used for delivery radius">
                <Input inputMode="decimal" value={s.store_lat ?? ""} onChange={(e) => set("store_lat", e.target.value ? Number(e.target.value) : null)} />
              </Field>
              <Field label="Store longitude">
                <Input inputMode="decimal" value={s.store_lng ?? ""} onChange={(e) => set("store_lng", e.target.value ? Number(e.target.value) : null)} />
              </Field>
              <div>
                <p className="mb-1.5 text-sm font-medium">Logo</p>
                <ImageUpload value={s.logo_url} onChange={(url) => set("logo_url", url)} folder="brand" maxSide={512} />
              </div>
              <div>
                <p className="mb-1.5 text-sm font-medium">Brand colours</p>
                <div className="grid grid-cols-2 gap-2">
                  {THEME_KEYS.map(([k, label]) => (
                    <label key={k} className="flex items-center gap-2 text-xs">
                      <input
                        type="color"
                        value={theme[k] ?? "#000000"}
                        onChange={(e) => set("theme", { ...theme, [k]: e.target.value })}
                        className="size-8 cursor-pointer rounded border"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="hours">
          <Card>
            <CardContent className="space-y-4 pt-1">
              <Toggle
                label="Close the store now"
                hint="Customers can still browse and order for the next slot."
                checked={s.store_closed_manual}
                onChange={(v) => set("store_closed_manual", v)}
              />
              <Field label="Closed message">
                <Input value={s.store_closed_message} onChange={(e) => set("store_closed_message", e.target.value)} />
              </Field>
              <div className="divide-y rounded-lg border">
                {DAYS.map(([key, label]) => {
                  const h = hours[key] ?? { open: "09:00", close: "21:00", closed: false };
                  const upd = (p: Partial<typeof h>) => set("hours", { ...hours, [key]: { ...h, ...p } });
                  return (
                    <div key={key} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
                      <span className="w-24 font-medium">{label}</span>
                      <Input type="time" className="w-32" value={h.open} disabled={h.closed} onChange={(e) => upd({ open: e.target.value })} />
                      <span className="text-muted-foreground">to</span>
                      <Input type="time" className="w-32" value={h.close} disabled={h.closed} onChange={(e) => upd({ close: e.target.value })} />
                      <label className="ml-auto flex items-center gap-2 text-xs">
                        <Switch size="sm" checked={!h.closed} onCheckedChange={(v) => upd({ closed: !v })} /> Open
                      </label>
                    </div>
                  );
                })}
              </div>
              <Field label="Holidays" hint="Dates the store is closed, as YYYY-MM-DD separated by commas (e.g. 2027-03-14)">
                <Input value={holidayText} onChange={(e) => setHolidayText(e.target.value)} />
              </Field>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="fees">
          <Card>
            <CardContent className="grid gap-4 pt-1 sm:grid-cols-2">
              <Field label="Delivery promise" hint="Shown at the top of the app, e.g. 'Delivery in 45–60 min'" className="sm:col-span-2">
                <Input value={s.delivery_promise} onChange={(e) => set("delivery_promise", e.target.value)} />
              </Field>
              <Toggle label="ASAP delivery" hint="Deliver as soon as possible while the store is open" checked={s.asap_enabled} onChange={(v) => set("asap_enabled", v)} />
              <Toggle label="Delivery slots" hint="Let customers pick a time slot (set up slots in Delivery)" checked={s.slot_mode} onChange={(v) => set("slot_mode", v)} />
              <Field label="Minimum order value">
                <MoneyInput valuePaise={s.min_order_paise} onChangePaise={(p) => set("min_order_paise", p ?? 0)} />
              </Field>
              <Field label="Delivery fee">
                <MoneyInput valuePaise={s.delivery_fee_paise} onChangePaise={(p) => set("delivery_fee_paise", p ?? 0)} />
              </Field>
              <Field label="Free delivery above" hint="Leave empty to always charge the fee">
                <MoneyInput valuePaise={s.free_delivery_threshold_paise} onChangePaise={(p) => set("free_delivery_threshold_paise", p)} />
              </Field>
              <Field label="Packaging fee" hint="Optional, per order">
                <MoneyInput valuePaise={s.packaging_fee_paise} onChangePaise={(p) => set("packaging_fee_paise", p ?? 0)} />
              </Field>
              <Field label="Small-cart fee" hint="Optional">
                <MoneyInput valuePaise={s.small_cart_fee_paise} onChangePaise={(p) => set("small_cart_fee_paise", p ?? 0)} />
              </Field>
              <Field label="…for orders below">
                <MoneyInput valuePaise={s.small_cart_threshold_paise} onChangePaise={(p) => set("small_cart_threshold_paise", p ?? 0)} />
              </Field>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="payments">
          <Card>
            <CardContent className="grid gap-4 pt-1 sm:grid-cols-2">
              <Toggle label="Online payment (Razorpay)" hint="UPI, cards, net banking, wallets" checked={s.online_payment_enabled} onChange={(v) => set("online_payment_enabled", v)} />
              <Toggle label="Cash on delivery" checked={s.cod_enabled} onChange={(v) => set("cod_enabled", v)} />
              <Field label="COD allowed up to" hint="Leave empty for no limit">
                <MoneyInput valuePaise={s.cod_max_order_paise} onChangePaise={(p) => set("cod_max_order_paise", p)} />
              </Field>
              <Toggle label="Prices include GST" hint="Shown on invoices" checked={s.prices_include_gst} onChange={(v) => set("prices_include_gst", v)} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="app">
          <Card>
            <CardContent className="grid gap-4 pt-1 sm:grid-cols-2">
              <Toggle label="Announcement bar" checked={ann.enabled} onChange={(v) => set("announcement", { ...ann, enabled: v })} />
              <Field label="Announcement text">
                <Input value={ann.text ?? ""} onChange={(e) => set("announcement", { ...ann, text: e.target.value })} />
              </Field>
              <div className="flex gap-4 text-xs">
                <label className="flex items-center gap-2">
                  <input type="color" value={ann.bg_color ?? "#FFF1C2"} onChange={(e) => set("announcement", { ...ann, bg_color: e.target.value })} className="size-8 rounded border" />
                  Background
                </label>
                <label className="flex items-center gap-2">
                  <input type="color" value={ann.text_color ?? "#7A4B00"} onChange={(e) => set("announcement", { ...ann, text_color: e.target.value })} className="size-8 rounded border" />
                  Text
                </label>
              </div>
              <Field label="Announcement link" hint="Optional URL">
                <Input value={ann.link ?? ""} onChange={(e) => set("announcement", { ...ann, link: e.target.value || null })} />
              </Field>
              <Field label="Popular searches" hint="Comma separated — shown on the search screen" className="sm:col-span-2">
                <Input value={popular} onChange={(e) => setPopular(e.target.value)} />
              </Field>
              <Toggle
                label="Maintenance mode"
                hint="Shows a friendly 'back soon' screen in the app and website"
                checked={s.maintenance_mode}
                onChange={(v) => set("maintenance_mode", v)}
              />
              <Field label="Maintenance message">
                <Input value={s.maintenance_message} onChange={(e) => set("maintenance_message", e.target.value)} />
              </Field>
              <Field label="Minimum Android app version" hint="Older apps must update, e.g. 1.0.0">
                <Input value={s.min_app_version} onChange={(e) => set("min_app_version", e.target.value)} />
              </Field>
              <Field label="Update-required message">
                <Input value={s.force_update_message} onChange={(e) => set("force_update_message", e.target.value)} />
              </Field>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="policies">
          <Card>
            <CardContent className="space-y-4 pt-1">
              {(
                [
                  ["about", "About us"], ["delivery", "Delivery policy"], ["refund", "Refund & return policy"],
                  ["terms", "Terms & conditions"], ["privacy", "Privacy policy"],
                ] as const
              ).map(([k, label]) => (
                <Field key={k} label={label}>
                  <Textarea rows={4} value={policies[k] ?? ""} onChange={(e) => set("policies", { ...policies, [k]: e.target.value })} />
                </Field>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 p-3 backdrop-blur lg:left-60">
        <div className="mx-auto flex max-w-7xl justify-end">
          <Button size="lg" disabled={save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? <Spinner /> : <Save />} Save settings
          </Button>
        </div>
      </div>
    </div>
  );
}
