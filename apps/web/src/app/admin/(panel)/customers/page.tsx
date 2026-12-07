"use client";

import { useDeferredValue, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Search, Users } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { formatDate, rupees } from "@/lib/format";
import type { Profile } from "@/lib/types";
import { Input } from "@/components/ui/input";
import { EmptyState, ErrorState, ListSkeleton, PageHeader, Pill } from "@/components/admin/common";

export default function CustomersPage() {
  const [search, setSearch] = useState("");
  const q = useDeferredValue(search.trim());
  const customers = useQuery({
    queryKey: ["customers", q],
    queryFn: async () => {
      const db = supabaseBrowser();
      let query = db.from("profiles").select("*").eq("role", "customer").order("created_at", { ascending: false }).limit(100);
      if (q) {
        const safe = q.replace(/[%,()]/g, "");
        query = query.or(`full_name.ilike.%${safe}%,phone.ilike.%${safe}%,email.ilike.%${safe}%`);
      }
      const { data, error } = await query;
      if (error) throw error;
      const ids = (data as Profile[]).map((p) => p.id);
      const { data: orders } = ids.length
        ? await db.from("orders").select("user_id, total_paise, created_at").in("user_id", ids).not("status", "in", "(cancelled,pending_payment)")
        : { data: [] as { user_id: string; total_paise: number; created_at: string }[] };
      const stats = new Map<string, { count: number; spent: number }>();
      for (const o of orders ?? []) {
        const s = stats.get(o.user_id) ?? { count: 0, spent: 0 };
        s.count++;
        s.spent += o.total_paise;
        stats.set(o.user_id, s);
      }
      return (data as Profile[]).map((p) => ({ ...p, stats: stats.get(p.id) }));
    },
  });

  return (
    <>
      <PageHeader title="Customers" description="Everyone who has an account. Open a customer to see orders, add private notes or block them." />
      <div className="relative mb-4">
        <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input placeholder="Search name or phone" className="pl-8" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {customers.error ? (
        <ErrorState error={customers.error} onRetry={() => customers.refetch()} />
      ) : !customers.data ? (
        <ListSkeleton />
      ) : customers.data.length === 0 ? (
        <EmptyState icon={<Users />} title="No customers found" />
      ) : (
        <div className="divide-y rounded-xl border bg-card">
          {customers.data.map((c) => (
            <Link key={c.id} href={`/admin/customers/${c.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50">
              <span className="flex size-9 items-center justify-center rounded-full bg-brand-soft font-semibold text-brand">
                {(c.full_name ?? "?").slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {c.full_name ?? "Customer"} {c.is_blocked ? <Pill tone="red">Blocked</Pill> : null}
                </p>
                <p className="text-xs text-muted-foreground">
                  {c.phone ?? "—"} · joined {formatDate(c.created_at)}
                </p>
              </div>
              <div className="text-right text-sm">
                <p className="font-medium tabular-nums">{rupees(c.stats?.spent ?? 0)}</p>
                <p className="text-xs text-muted-foreground">{c.stats?.count ?? 0} orders</p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
