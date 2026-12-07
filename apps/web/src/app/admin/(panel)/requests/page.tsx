"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquarePlus } from "lucide-react";
import { toast } from "sonner";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errorMessage, timeAgo } from "@/lib/format";
import type { Row } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, ListSkeleton, PageHeader, Pill } from "@/components/admin/common";

export default function RequestsPage() {
  const qc = useQueryClient();
  const reqs = useQuery({
    queryKey: ["product-requests"],
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from("product_requests").select("*").order("created_at", { ascending: false }).limit(200);
      if (error) throw error;
      return data as Row<"product_requests">[];
    },
  });
  const setStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabaseBrowser().from("product_requests").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["product-requests"] }),
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <>
      <PageHeader title="Product requests" description="When customers can't find something, they can request it — useful ideas for what to stock next." />
      {reqs.error ? (
        <ErrorState error={reqs.error} onRetry={() => reqs.refetch()} />
      ) : !reqs.data ? (
        <ListSkeleton />
      ) : reqs.data.length === 0 ? (
        <EmptyState icon={<MessageSquarePlus />} title="No requests yet" />
      ) : (
        <div className="divide-y rounded-xl border bg-card">
          {reqs.data.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">“{r.query}”</p>
                <p className="text-xs text-muted-foreground">
                  {r.note ? `${r.note} · ` : ""}
                  {timeAgo(r.created_at)}
                </p>
              </div>
              <Pill tone={r.status === "open" ? "amber" : r.status === "added" ? "green" : "zinc"}>{r.status}</Pill>
              {r.status === "open" ? (
                <>
                  <Button size="sm" variant="outline" render={<Link href={`/admin/products/new?name=${encodeURIComponent(r.query)}`} />}>
                    Add product
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setStatus.mutate({ id: r.id, status: "added" })}>
                    Mark added
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setStatus.mutate({ id: r.id, status: "dismissed" })}>
                    Dismiss
                  </Button>
                </>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
