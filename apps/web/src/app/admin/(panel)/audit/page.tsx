"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ScrollText } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { formatDateTime } from "@/lib/format";
import type { Json, Row } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, ListSkeleton, NativeSelect, PageHeader } from "@/components/admin/common";

const TABLES = ["", "app_settings", "products", "product_variants", "orders", "coupons", "delivery_zones", "profiles"];

function diff(oldD: Json | null, newD: Json | null): string {
  const o = (oldD ?? {}) as Record<string, unknown>;
  const n = (newD ?? {}) as Record<string, unknown>;
  const keys = [...new Set([...Object.keys(o), ...Object.keys(n)])].filter((k) => JSON.stringify(o[k]) !== JSON.stringify(n[k]));
  const show = (v: unknown) => (typeof v === "object" && v !== null ? "…" : String(v ?? "—")).slice(0, 40);
  return keys
    .slice(0, 6)
    .map((k) => (k in o ? `${k}: ${show(o[k])} → ${show(n[k])}` : `${k}: ${show(n[k])}`))
    .join(" · ");
}

export default function AuditPage() {
  const [table, setTable] = useState("");
  const [limit, setLimit] = useState(100);
  const log = useQuery({
    queryKey: ["audit", table, limit],
    queryFn: async () => {
      const db = supabaseBrowser();
      let q = db.from("audit_log").select("*").order("created_at", { ascending: false }).limit(limit);
      if (table) q = q.eq("table_name", table);
      const { data, error } = await q;
      if (error) throw error;
      const actors = [...new Set((data ?? []).map((r) => r.actor_id).filter(Boolean))] as string[];
      const { data: people } = actors.length ? await db.from("profiles").select("id, full_name").in("id", actors) : { data: [] as { id: string; full_name: string | null }[] };
      const names = new Map((people ?? []).map((p) => [p.id, p.full_name]));
      return (data as Row<"audit_log">[]).map((r) => ({ ...r, actor: r.actor_id ? (names.get(r.actor_id) ?? "Staff") : "System" }));
    },
  });

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Who changed what, and when — settings, prices, stock and orders."
        actions={
          <NativeSelect value={table} onChange={(e) => setTable(e.target.value)} className="w-48">
            {TABLES.map((t) => (
              <option key={t} value={t}>
                {t || "Everything"}
              </option>
            ))}
          </NativeSelect>
        }
      />
      {log.error ? (
        <ErrorState error={log.error} onRetry={() => log.refetch()} />
      ) : !log.data ? (
        <ListSkeleton />
      ) : log.data.length === 0 ? (
        <EmptyState icon={<ScrollText />} title="No changes recorded yet" />
      ) : (
        <div className="divide-y rounded-xl border bg-card text-sm">
          {log.data.map((r) => (
            <div key={r.id} className="grid gap-1 px-4 py-2.5 sm:grid-cols-[140px_120px_170px_1fr]">
              <span className="text-muted-foreground">{formatDateTime(r.created_at)}</span>
              <span className="font-medium">{r.actor}</span>
              <span>
                {r.action} <span className="text-muted-foreground">{r.table_name}</span>
              </span>
              <span className="truncate text-xs text-muted-foreground">{diff(r.old_data, r.new_data)}</span>
            </div>
          ))}
          {log.data.length >= limit ? (
            <div className="p-3 text-center">
              <Button variant="outline" size="sm" onClick={() => setLimit((l) => l + 100)}>
                Load more
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </>
  );
}
