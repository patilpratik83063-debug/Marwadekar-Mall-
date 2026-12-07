"use client";

import { Suspense } from "react";

import { use, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabaseBrowser } from "@/lib/supabase/client";
import { formatDateTime, rupees } from "@/lib/format";
import { PAYMENT_STATUS_LABEL } from "@/lib/order-status";
import type { AppSettings, Order, OrderItem } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { ListSkeleton } from "@/components/admin/common";

/** Print-friendly invoice + packing slip (browser print → PDF or thermal printer). */
function InvoicePageInner({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data } = useQuery({
    queryKey: ["orders", "invoice", id],
    queryFn: async () => {
      const db = supabaseBrowser();
      const [{ data: order, error }, { data: settings }] = await Promise.all([
        db.from("orders").select("*, order_items(*)").eq("id", id).single(),
        db.from("app_settings").select("*").single(),
      ]);
      if (error) throw error;
      return { order: order as unknown as Order & { order_items: OrderItem[] }, settings: settings as AppSettings };
    },
  });

  useEffect(() => {
    if (data) {
      const t = setTimeout(() => window.print(), 400);
      return () => clearTimeout(t);
    }
  }, [data]);

  if (!data) return <ListSkeleton />;
  const { order: o, settings: s } = data;
  const addr = o.address as Record<string, string | null>;

  return (
    <div className="mx-auto max-w-2xl bg-white p-6 text-sm text-black print:p-0">
      <style>{`@media print { aside, header, nav { display: none !important; } main { padding: 0 !important; max-width: none !important; } body { background: white; } }`}</style>
      <div className="mb-4 flex justify-end gap-2 print:hidden">
        <Button size="sm" onClick={() => window.print()}>Print</Button>
      </div>
      <div className="flex items-start justify-between border-b pb-3">
        <div>
          <h1 className="text-lg font-bold">{s.store_name}</h1>
          <p className="max-w-xs text-xs">{s.address}</p>
          <p className="text-xs">Phone: {s.contact_phone}</p>
        </div>
        <div className="text-right">
          <p className="text-base font-bold">INVOICE</p>
          <p>{o.order_no}</p>
          <p className="text-xs">{formatDateTime(o.created_at)}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4 border-b py-3">
        <div>
          <p className="text-xs font-semibold uppercase">Deliver to</p>
          <p className="font-medium">{o.customer_name}</p>
          <p>{o.customer_phone}</p>
          <p className="text-xs">{[addr.line1, addr.line2, addr.landmark && `Near ${addr.landmark}`, addr.area, addr.pincode].filter(Boolean).join(", ")}</p>
        </div>
        <div className="text-right">
          <p className="text-xs font-semibold uppercase">Delivery</p>
          <p>{o.delivery_type === "slot" ? o.slot_label : "ASAP"}</p>
          <p className="mt-2 text-xs font-semibold uppercase">Payment</p>
          <p>{PAYMENT_STATUS_LABEL[o.payment_status]}</p>
        </div>
      </div>
      <table className="mt-3 w-full">
        <thead>
          <tr className="border-b text-left text-xs uppercase">
            <th className="py-1">✓</th>
            <th className="py-1">Item</th>
            <th className="py-1 text-right">Qty</th>
            <th className="py-1 text-right">Rate</th>
            <th className="py-1 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {o.order_items.map((it) => (
            <tr key={it.id} className="border-b border-dashed">
              <td className="py-1.5"><span className="inline-block size-3 border border-black" /></td>
              <td className="py-1.5">{it.product_name} <span className="text-xs">({it.variant_label})</span></td>
              <td className="py-1.5 text-right">{it.qty}</td>
              <td className="py-1.5 text-right">{rupees(it.price_paise)}</td>
              <td className="py-1.5 text-right">{rupees(it.line_total_paise)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 ml-auto w-60 space-y-1">
        <div className="flex justify-between"><span>Item total</span><span>{rupees(o.subtotal_paise)}</span></div>
        {o.discount_paise ? <div className="flex justify-between"><span>Discount ({o.coupon_code})</span><span>− {rupees(o.discount_paise)}</span></div> : null}
        <div className="flex justify-between"><span>Delivery</span><span>{o.delivery_fee_paise ? rupees(o.delivery_fee_paise) : "Free"}</span></div>
        {o.small_cart_fee_paise ? <div className="flex justify-between"><span>Small cart fee</span><span>{rupees(o.small_cart_fee_paise)}</span></div> : null}
        {o.packaging_fee_paise ? <div className="flex justify-between"><span>Packaging</span><span>{rupees(o.packaging_fee_paise)}</span></div> : null}
        <div className="flex justify-between border-t pt-1 text-base font-bold"><span>Total</span><span>{rupees(o.total_paise)}</span></div>
        {o.mrp_total_paise > o.subtotal_paise - o.discount_paise ? (
          <p className="text-right text-xs">You saved {rupees(o.mrp_total_paise - o.subtotal_paise + o.discount_paise)}</p>
        ) : null}
      </div>
      {o.notes ? <p className="mt-4 border-t pt-2 text-xs"><b>Customer note:</b> {o.notes}</p> : null}
      <p className="mt-6 text-center text-xs">{s.prices_include_gst ? "Prices are inclusive of GST. " : ""}Thank you for shopping with {s.store_name}!</p>
    </div>
  );
}

export default function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<ListSkeleton rows={8} />}>
      <InvoicePageInner params={params} />
    </Suspense>
  );
}
