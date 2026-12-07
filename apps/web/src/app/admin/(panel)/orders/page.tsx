"use client";

import { useDeferredValue, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ClipboardList, Search } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { formatDateTime, rupees, timeAgo } from "@/lib/format";
import { ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from "@/lib/order-status";
import type { Order, OrderStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, ListSkeleton, NativeSelect, PageHeader, StatusBadge } from "@/components/admin/common";

const TABS: Array<{ key: string; label: string; statuses: OrderStatus[] | null }> = [
  { key: "new", label: "New", statuses: ["placed"] },
  { key: "active", label: "In progress", statuses: ["accepted", "packed", "out_for_delivery"] },
  { key: "delivered", label: "Delivered", statuses: ["delivered"] },
  { key: "cancelled", label: "Cancelled", statuses: ["cancelled"] },
  { key: "unpaid", label: "Awaiting payment", statuses: ["pending_payment"] },
  { key: "all", label: "All", statuses: null },
];

const PAGE = 50;

type OrderRow = Pick<
  Order,
  "id" | "order_no" | "customer_name" | "customer_phone" | "status" | "payment_method" | "payment_status" |
  "total_paise" | "created_at" | "delivery_type" | "slot_label" | "address"
>;

export default function OrdersPage() {
  const [tab, setTab] = useState("new");
  const [search, setSearch] = useState("");
  const [payment, setPayment] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const q = useDeferredValue(search.trim());

  const counts = useQuery({
    queryKey: ["orders", "tab-counts"],
    queryFn: async () => {
      const db = supabaseBrowser();
      const entries = await Promise.all(
        TABS.filter((t) => t.statuses).map(async (t) => {
          const { count } = await db.from("orders").select("id", { count: "exact", head: true }).in("status", t.statuses!);
          return [t.key, count ?? 0] as const;
        }),
      );
      return Object.fromEntries(entries) as Record<string, number>;
    },
  });

  const orders = useQuery({
    queryKey: ["orders", "list", tab, q, payment, from, to, limit],
    queryFn: async () => {
      const db = supabaseBrowser();
      let query = db
        .from("orders")
        .select(
          "id, order_no, customer_name, customer_phone, status, payment_method, payment_status, total_paise, created_at, delivery_type, slot_label, address",
        )
        .order("created_at", { ascending: tab === "new" })
        .limit(limit);
      const statuses = TABS.find((t) => t.key === tab)?.statuses;
      if (statuses) query = query.in("status", statuses);
      if (q) {
        const safe = q.replace(/[%,()]/g, "");
        query = query.or(`order_no.ilike.%${safe}%,customer_phone.ilike.%${safe}%,customer_name.ilike.%${safe}%`);
      }
      if (payment) query = query.eq("payment_method", payment as "online" | "cod");
      if (from) query = query.gte("created_at", new Date(`${from}T00:00:00+05:30`).toISOString());
      if (to) query = query.lte("created_at", new Date(`${to}T23:59:59+05:30`).toISOString());
      const { data, error } = await query;
      if (error) throw error;
      return data as OrderRow[];
    },
  });

  return (
    <>
      <PageHeader title="Orders" description="New orders appear here instantly with a sound alert." />

      <div className="mb-3 flex gap-1 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => {
              setTab(t.key);
              setLimit(PAGE);
            }}
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors",
              tab === t.key ? "border-brand bg-brand text-white" : "bg-background hover:bg-muted",
            )}
          >
            {t.label}
            {t.statuses && counts.data?.[t.key] ? (
              <span
                className={cn(
                  "rounded-full px-1.5 text-xs font-semibold",
                  tab === t.key ? "bg-white/25" : t.key === "new" ? "bg-brand text-white" : "bg-muted",
                )}
              >
                {counts.data[t.key]}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
        <div className="relative">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search order no., phone or name"
            className="pl-8"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <NativeSelect value={payment} onChange={(e) => setPayment(e.target.value)} className="sm:w-40" aria-label="Payment method">
          <option value="">All payments</option>
          <option value="online">Online</option>
          <option value="cod">Cash on delivery</option>
        </NativeSelect>
        <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" className="sm:w-40" />
        <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" className="sm:w-40" />
      </div>

      {orders.error ? (
        <ErrorState error={orders.error} onRetry={() => orders.refetch()} />
      ) : !orders.data ? (
        <ListSkeleton />
      ) : orders.data.length === 0 ? (
        <EmptyState icon={<ClipboardList />} title={tab === "new" ? "No new orders right now" : "No orders found"}>
          {tab === "new" ? "Keep this page open — you'll hear a chime when an order comes in." : "Try another tab or filter."}
        </EmptyState>
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <ul className="divide-y">
            {orders.data.map((o) => {
              const addr = o.address as { area?: string; line1?: string } | null;
              return (
                <li key={o.id}>
                  <Link
                    href={`/admin/orders/${o.id}`}
                    className={cn(
                      "grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-muted/50 sm:grid-cols-[110px_1fr_160px_130px_90px]",
                      o.status === "placed" && "bg-red-50/50",
                    )}
                  >
                    <div className="font-semibold">{o.order_no}</div>
                    <div className="min-w-0 sm:order-none">
                      <p className="truncate text-sm font-medium">{o.customer_name || "Customer"} · {o.customer_phone}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {addr?.area || addr?.line1} · {o.delivery_type === "slot" ? o.slot_label : "ASAP"}
                      </p>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      <p>{PAYMENT_STATUS_LABEL[o.payment_status]}</p>
                      <p title={formatDateTime(o.created_at)}>{timeAgo(o.created_at)}</p>
                    </div>
                    <div>
                      <StatusBadge status={o.status} />
                    </div>
                    <div className="text-right font-semibold tabular-nums">{rupees(o.total_paise)}</div>
                  </Link>
                </li>
              );
            })}
          </ul>
          {orders.data.length >= limit ? (
            <div className="border-t p-3 text-center">
              <Button variant="outline" size="sm" onClick={() => setLimit((l) => l + PAGE)}>
                Load more
              </Button>
            </div>
          ) : null}
        </div>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        Statuses: {Object.values(ORDER_STATUS_LABEL).join(" → ")}
      </p>
    </>
  );
}
