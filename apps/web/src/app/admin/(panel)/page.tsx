"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, IndianRupee, ShoppingBag, Timer, TrendingUp } from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { supabaseBrowser } from "@/lib/supabase/client";
import { formatDateTime, rupees } from "@/lib/format";
import type { DashboardData, Order } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState, PageHeader, Pill, StatCard, StatusBadge } from "@/components/admin/common";

const COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];

function shortDate(d: string) {
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export default function DashboardPage() {
  const [days, setDays] = useState(7);
  const dash = useQuery({
    queryKey: ["dashboard", days],
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().rpc("admin_dashboard", { p_days: days });
      if (error) throw error;
      return data as unknown as DashboardData;
    },
  });
  const recent = useQuery({
    queryKey: ["orders", "recent"],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser()
        .from("orders")
        .select("id, order_no, customer_name, total_paise, status, payment_method, created_at")
        .neq("status", "pending_payment")
        .order("created_at", { ascending: false })
        .limit(6);
      if (error) throw error;
      return data as Pick<Order, "id" | "order_no" | "customer_name" | "total_paise" | "status" | "payment_method" | "created_at">[];
    },
  });

  const d = dash.data;

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Today at a glance. Updates live when orders come in."
        actions={
          <div className="flex rounded-lg border bg-background p-0.5">
            {[7, 30].map((n) => (
              <Button key={n} size="sm" variant={days === n ? "default" : "ghost"} onClick={() => setDays(n)}>
                {n} days
              </Button>
            ))}
          </div>
        }
      />

      {dash.error ? <ErrorState error={dash.error} onRetry={() => dash.refetch()} /> : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {d ? (
          <>
            <StatCard label="Orders today" value={d.today.orders} icon={<ShoppingBag />} />
            <StatCard label="Revenue today" value={rupees(d.today.revenue_paise)} icon={<IndianRupee />} />
            <StatCard label="Avg order value" value={rupees(d.today.aov_paise)} icon={<TrendingUp />} />
            <StatCard
              label="Pending orders"
              value={d.today.pending_orders}
              icon={<Timer />}
              sub={<Link href="/admin/orders" className="text-brand hover:underline">View orders →</Link>}
            />
          </>
        ) : (
          Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-[104px] rounded-xl" />)
        )}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Revenue — last {days} days</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            {d ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={d.series.map((s) => ({ ...s, revenue: s.revenue_paise / 100, label: shortDate(s.date) }))}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
                  <YAxis tickLine={false} axisLine={false} fontSize={12} width={48} tickFormatter={(v: number) => `₹${v}`} />
                  <Tooltip
                    formatter={(v, name) => (name === "revenue" ? [`₹${Number(v).toLocaleString("en-IN")}`, "Revenue"] : [v, "Orders"])}
                    cursor={{ fill: "var(--muted)" }}
                  />
                  <Bar dataKey="revenue" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <Skeleton className="size-full" />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Payment methods</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            {d && d.payment_split.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={d.payment_split.map((p) => ({ name: p.method === "cod" ? "Cash on delivery" : "Online", value: p.orders }))}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={2}
                    label={({ name, value }) => `${name}: ${value}`}
                    fontSize={12}
                  >
                    {d.payment_split.map((_, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : d ? (
              <EmptyState title="No orders yet in this period" />
            ) : (
              <Skeleton className="size-full" />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Top products</CardTitle>
          </CardHeader>
          <CardContent>
            {d ? (
              d.top_products.length ? (
                <ul className="space-y-2 text-sm">
                  {d.top_products.map((p) => (
                    <li key={p.name} className="flex justify-between gap-2">
                      <span className="truncate">{p.name}</span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {p.qty} · {rupees(p.revenue)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No sales yet.</p>
              )
            ) : (
              <Skeleton className="h-40" />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top categories</CardTitle>
          </CardHeader>
          <CardContent>
            {d ? (
              d.top_categories.length ? (
                <ul className="space-y-2 text-sm">
                  {d.top_categories.map((c) => (
                    <li key={c.name} className="flex justify-between gap-2">
                      <span className="truncate">{c.name}</span>
                      <span className="tabular-nums text-muted-foreground">{rupees(c.revenue)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No sales yet.</p>
              )
            ) : (
              <Skeleton className="h-40" />
            )}
            {d?.customers ? (
              <div className="mt-4 flex gap-2 border-t pt-3 text-sm">
                <Pill tone="blue">New customers: {d.customers.new_customers}</Pill>
                <Pill tone="green">Repeat: {d.customers.repeat_customers}</Pill>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="size-4 text-amber-500" /> Low stock
            </CardTitle>
          </CardHeader>
          <CardContent>
            {d ? (
              d.low_stock.length ? (
                <ul className="max-h-56 space-y-2 overflow-y-auto text-sm">
                  {d.low_stock.map((v) => (
                    <li key={v.variant_id} className="flex justify-between gap-2">
                      <Link href={`/admin/products/${v.product_id}`} className="truncate hover:underline">
                        {v.name} <span className="text-muted-foreground">· {v.label}</span>
                      </Link>
                      <Pill tone={v.stock_qty === 0 ? "red" : "amber"}>{v.stock_qty === 0 ? "Out" : `${v.stock_qty} left`}</Pill>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">All products are well stocked.</p>
              )
            ) : (
              <Skeleton className="h-40" />
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Recent orders</CardTitle>
        </CardHeader>
        <CardContent>
          {recent.data ? (
            recent.data.length ? (
              <ul className="divide-y text-sm">
                {recent.data.map((o) => (
                  <li key={o.id}>
                    <Link href={`/admin/orders/${o.id}`} className="flex items-center gap-3 py-2.5 hover:bg-muted/50">
                      <span className="w-24 font-medium">{o.order_no}</span>
                      <span className="flex-1 truncate text-muted-foreground">{o.customer_name}</span>
                      <span className="hidden text-muted-foreground sm:block">{formatDateTime(o.created_at)}</span>
                      <StatusBadge status={o.status} />
                      <span className="w-20 text-right font-medium tabular-nums">{rupees(o.total_paise)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No orders yet" />
            )
          ) : (
            <Skeleton className="h-40" />
          )}
        </CardContent>
      </Card>
    </>
  );
}
