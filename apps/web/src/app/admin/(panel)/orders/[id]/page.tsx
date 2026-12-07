"use client";

import { Suspense } from "react";

import { use, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, MapPin, MessageCircle, Phone, Printer, XCircle } from "lucide-react";
import { toast } from "sonner";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errorMessage, formatDateTime, rupees } from "@/lib/format";
import { CANCELLABLE, NEXT_STATUS, ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL, STATUS_FLOW } from "@/lib/order-status";
import type { Order, OrderItem, OrderStatus, Row } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog, ErrorState, ListSkeleton, NativeSelect, Pill, Spinner, StatusBadge } from "@/components/admin/common";

type Detail = Order & {
  order_items: OrderItem[];
  order_status_history: Row<"order_status_history">[];
  payments: Row<"payments">[];
};

const CANCEL_REASONS = ["Item out of stock", "Customer requested", "Address not serviceable", "Customer not reachable", "Other"];

function OrderDetailPageInner({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const qc = useQueryClient();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState(CANCEL_REASONS[0]);
  const [reasonNote, setReasonNote] = useState("");
  const [refundOpen, setRefundOpen] = useState(false);

  const order = useQuery({
    queryKey: ["orders", "detail", id],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser()
        .from("orders")
        .select("*, order_items(*), order_status_history(*), payments(*)")
        .eq("id", id)
        .single();
      if (error) throw error;
      const d = data as unknown as Detail;
      d.order_status_history.sort((a, b) => a.created_at.localeCompare(b.created_at));
      return d;
    },
  });

  const delivery = useQuery({
    queryKey: ["delivery-staff"],
    queryFn: async () => {
      const { data } = await supabaseBrowser().from("profiles").select("id, full_name, role").in("role", ["delivery", "staff", "admin"]);
      return data ?? [];
    },
  });

  const update = useMutation({
    mutationFn: async (patch: Partial<Order>) => {
      const { error } = await supabaseBrowser().from("orders").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_d, patch) => {
      if (patch.status) toast.success(`Order marked ${ORDER_STATUS_LABEL[patch.status as OrderStatus].toLowerCase()}`);
      void qc.invalidateQueries({ queryKey: ["orders"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (order.error) return <ErrorState error={order.error} onRetry={() => order.refetch()} />;
  if (!order.data) return <ListSkeleton rows={8} />;
  const o = order.data;
  const addr = o.address as Record<string, string | number | null>;
  const next = NEXT_STATUS[o.status];
  const mapUrl = addr.lat && addr.lng ? `https://maps.google.com/?q=${addr.lat},${addr.lng}` : `https://maps.google.com/?q=${encodeURIComponent(`${addr.line1 ?? ""} ${addr.area ?? ""} ${addr.pincode ?? ""}`)}`;
  const phoneDigits = (o.customer_phone || "").replace(/\D/g, "");
  const reached = new Set(o.order_status_history.map((h) => h.status));

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" render={<Link href="/admin/orders" />}>
          <ArrowLeft /> Orders
        </Button>
        <h1 className="text-xl font-semibold">{o.order_no}</h1>
        <StatusBadge status={o.status} />
        <Pill tone={o.payment_status === "paid" || o.payment_status === "cod_collected" ? "green" : o.payment_status === "failed" ? "red" : "amber"}>
          {PAYMENT_STATUS_LABEL[o.payment_status]}
        </Pill>
        <span className="text-sm text-muted-foreground">{formatDateTime(o.created_at)}</span>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button variant="outline" size="sm" render={<Link href={`/admin/orders/${o.id}/invoice`} target="_blank" />}>
            <Printer /> Invoice / packing slip
          </Button>
        </div>
      </div>

      {/* Primary action bar */}
      {o.status !== "delivered" && o.status !== "cancelled" ? (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3">
          {next ? (
            <Button size="lg" disabled={update.isPending} onClick={() => update.mutate({ status: next.status })}>
              {update.isPending ? <Spinner /> : <Check />} {next.label}
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">Waiting for the customer to complete payment.</p>
          )}
          {CANCELLABLE.includes(o.status) ? (
            <Button size="lg" variant="destructive" onClick={() => setCancelOpen(true)}>
              <XCircle /> Cancel order
            </Button>
          ) : null}
          <div className="ml-auto flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Assign to</span>
            <NativeSelect
              className="w-44"
              value={o.assigned_to ?? ""}
              onChange={(e) => update.mutate({ assigned_to: e.target.value || null })}
            >
              <option value="">Not assigned</option>
              {(delivery.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name ?? "Staff"} ({p.role})
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
      ) : null}

      {o.status === "cancelled" && o.payment_status === "paid" ? (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          This order was paid online and then cancelled — refund {rupees(o.total_paise)} from the Razorpay dashboard.
          <Button size="sm" variant="outline" onClick={() => setRefundOpen(true)}>
            Mark as refunded
          </Button>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Items ({o.order_items.reduce((s, i) => s + i.qty, 0)})</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y">
                {o.order_items.map((it) => (
                  <li key={it.id} className="flex items-center gap-3 py-2.5">
                    {it.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={it.image_url} alt="" className="size-12 rounded-lg border object-cover" />
                    ) : (
                      <div className="size-12 rounded-lg bg-muted" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{it.product_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {it.variant_label} · {rupees(it.price_paise)}
                        {it.mrp_paise > it.price_paise ? <s className="ml-1">{rupees(it.mrp_paise)}</s> : null}
                      </p>
                    </div>
                    <span className="text-sm tabular-nums">× {it.qty}</span>
                    <span className="w-20 text-right text-sm font-medium tabular-nums">{rupees(it.line_total_paise)}</span>
                  </li>
                ))}
              </ul>
              <dl className="mt-3 space-y-1 border-t pt-3 text-sm">
                <Row label="Item total (MRP)" value={rupees(o.mrp_total_paise)} muted />
                <Row label="Item total" value={rupees(o.subtotal_paise)} />
                {o.discount_paise ? <Row label={`Coupon ${o.coupon_code ?? ""}`} value={`− ${rupees(o.discount_paise)}`} green /> : null}
                <Row label="Delivery fee" value={o.delivery_fee_paise ? rupees(o.delivery_fee_paise) : "Free"} />
                {o.small_cart_fee_paise ? <Row label="Small cart fee" value={rupees(o.small_cart_fee_paise)} /> : null}
                {o.packaging_fee_paise ? <Row label="Packaging fee" value={rupees(o.packaging_fee_paise)} /> : null}
                <div className="flex justify-between border-t pt-2 text-base font-semibold">
                  <dt>Total</dt>
                  <dd className="tabular-nums">{rupees(o.total_paise)}</dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Status timeline</CardTitle>
            </CardHeader>
            <CardContent>
              {o.status !== "cancelled" ? (
                <div className="mb-4 flex items-center gap-1">
                  {STATUS_FLOW.map((s, i) => (
                    <div key={s} className="flex flex-1 items-center gap-1">
                      <div className={cn("h-1.5 flex-1 rounded-full", reached.has(s) ? "bg-brand" : "bg-muted")} />
                      {i === STATUS_FLOW.length - 1 ? null : null}
                    </div>
                  ))}
                </div>
              ) : null}
              <ol className="space-y-2 text-sm">
                {o.order_status_history.map((h) => (
                  <li key={h.id} className="flex gap-3">
                    <span className="w-32 shrink-0 text-muted-foreground">{formatDateTime(h.created_at)}</span>
                    <span className="font-medium">{ORDER_STATUS_LABEL[h.status]}</span>
                    {h.note ? <span className="text-muted-foreground">— {h.note}</span> : null}
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Customer</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <p className="font-medium">{o.customer_name}</p>
                <p className="text-muted-foreground">{o.customer_phone}</p>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" render={<a href={`tel:${phoneDigits}`} />}>
                  <Phone /> Call
                </Button>
                <Button variant="outline" size="sm" render={<a href={`https://wa.me/91${phoneDigits.slice(-10)}`} target="_blank" rel="noreferrer" />}>
                  <MessageCircle /> WhatsApp
                </Button>
              </div>
              <Link href={`/admin/customers/${o.user_id}`} className="text-brand hover:underline">
                View customer →
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Delivery</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p className="font-medium">{o.delivery_type === "slot" ? o.slot_label : "As soon as possible"}</p>
              <p className="text-muted-foreground">
                {[addr.line1, addr.line2, addr.landmark && `Near ${addr.landmark}`, addr.area, addr.pincode].filter(Boolean).join(", ")}
              </p>
              <Button variant="outline" size="sm" render={<a href={mapUrl} target="_blank" rel="noreferrer" />}>
                <MapPin /> Open in Maps
              </Button>
              {o.notes ? (
                <div className="rounded-lg bg-amber-50 p-2 text-amber-900">
                  <span className="font-medium">Note:</span> {o.notes}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Payment</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5 text-sm">
              <Row label="Method" value={o.payment_method === "cod" ? "Cash on delivery" : "Online (Razorpay)"} />
              <Row label="Status" value={PAYMENT_STATUS_LABEL[o.payment_status]} />
              {o.razorpay_order_id ? <Row label="Razorpay order" value={<code className="text-xs">{o.razorpay_order_id}</code>} /> : null}
              {o.razorpay_payment_id ? <Row label="Razorpay payment" value={<code className="text-xs">{o.razorpay_payment_id}</code>} /> : null}
              {o.payments.length > 0 ? (
                <ul className="mt-2 space-y-1 border-t pt-2 text-xs text-muted-foreground">
                  {o.payments.map((p) => (
                    <li key={p.id}>
                      {formatDateTime(p.created_at)} · {p.status} · {rupees(p.amount_paise)}
                    </li>
                  ))}
                </ul>
              ) : null}
              {o.payment_method === "cod" && o.payment_status === "cod_pending" && o.status === "out_for_delivery" ? (
                <p className="text-xs text-muted-foreground">Cash is marked collected automatically when you mark the order delivered.</p>
              ) : null}
            </CardContent>
          </Card>
          {o.cancel_reason ? (
            <Card>
              <CardHeader>
                <CardTitle>Cancellation</CardTitle>
              </CardHeader>
              <CardContent className="text-sm">{o.cancel_reason}</CardContent>
            </Card>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={`Cancel ${o.order_no}?`}
        description="Items go back into stock and the customer sees the order as cancelled. This cannot be undone."
        confirmLabel="Cancel order"
        destructive
        onConfirm={() =>
          update.mutateAsync({
            status: "cancelled",
            cancel_reason: reason === "Other" ? reasonNote || "Cancelled by store" : reasonNote ? `${reason} — ${reasonNote}` : reason,
          })
        }
      >
        <div className="space-y-2">
          <NativeSelect value={reason} onChange={(e) => setReason(e.target.value)}>
            {CANCEL_REASONS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </NativeSelect>
          <Textarea placeholder="Note for the customer (optional)" value={reasonNote} onChange={(e) => setReasonNote(e.target.value)} />
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={refundOpen}
        onOpenChange={setRefundOpen}
        title="Mark as refunded?"
        description="Only do this after refunding the payment in your Razorpay dashboard. This just records it here."
        confirmLabel="Mark refunded"
        onConfirm={() => update.mutateAsync({ payment_status: "refunded" })}
      />
    </>
  );
}

function Row({ label, value, muted, green }: { label: string; value: React.ReactNode; muted?: boolean; green?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-3", muted && "text-muted-foreground", green && "text-emerald-700")}>
      <dt>{label}</dt>
      <dd className="text-right tabular-nums">{value}</dd>
    </div>
  );
}

export default function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<ListSkeleton rows={8} />}>
      <OrderDetailPageInner params={params} />
    </Suspense>
  );
}
