"use client";

import { Suspense } from "react";

import { use, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Ban, MessageCircle, Phone } from "lucide-react";
import { toast } from "sonner";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errorMessage, formatDate, formatDateTime, rupees } from "@/lib/format";
import type { Order, Profile, Row } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog, ErrorState, ListSkeleton, Pill, StatCard, StatusBadge } from "@/components/admin/common";

function CustomerDetailPageInner({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const qc = useQueryClient();
  const [blockOpen, setBlockOpen] = useState(false);
  const [notes, setNotes] = useState<string | null>(null);

  const data = useQuery({
    queryKey: ["customers", "detail", id],
    queryFn: async () => {
      const db = supabaseBrowser();
      const [p, a, o, n] = await Promise.all([
        db.from("profiles").select("*").eq("id", id).single(),
        db.from("addresses").select("*").eq("user_id", id),
        db.from("orders").select("id, order_no, status, total_paise, created_at, payment_method").eq("user_id", id).order("created_at", { ascending: false }),
        db.from("customer_notes").select("notes").eq("user_id", id).maybeSingle(),
      ]);
      if (p.error) throw p.error;
      return {
        profile: p.data as Profile,
        addresses: (a.data ?? []) as Row<"addresses">[],
        orders: (o.data ?? []) as Pick<Order, "id" | "order_no" | "status" | "total_paise" | "created_at" | "payment_method">[],
        notes: n.data?.notes ?? "",
      };
    },
  });

  const saveNotes = useMutation({
    mutationFn: async (text: string) => {
      const db = supabaseBrowser();
      const { data: me } = await db.auth.getUser();
      const { error } = await db.from("customer_notes").upsert({ user_id: id, notes: text, updated_by: me.user?.id ?? null });
      if (error) throw error;
    },
    onSuccess: () => toast.success("Notes saved"),
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (data.error) return <ErrorState error={data.error} onRetry={() => data.refetch()} />;
  if (!data.data) return <ListSkeleton rows={6} />;
  const { profile: p, addresses, orders } = data.data;
  const valid = orders.filter((o) => o.status !== "cancelled" && o.status !== "pending_payment");
  const spent = valid.reduce((s, o) => s + o.total_paise, 0);
  const phone = (p.phone ?? "").replace(/\D/g, "");

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" render={<Link href="/admin/customers" />}>
          <ArrowLeft /> Customers
        </Button>
        <h1 className="text-xl font-semibold">{p.full_name ?? "Customer"}</h1>
        {p.is_blocked ? <Pill tone="red">Blocked</Pill> : null}
        <div className="ml-auto flex gap-2">
          {phone ? (
            <>
              <Button variant="outline" size="sm" render={<a href={`tel:${phone}`} />}>
                <Phone /> Call
              </Button>
              <Button variant="outline" size="sm" render={<a href={`https://wa.me/91${phone.slice(-10)}`} target="_blank" rel="noreferrer" />}>
                <MessageCircle /> WhatsApp
              </Button>
            </>
          ) : null}
          <Button variant={p.is_blocked ? "outline" : "destructive"} size="sm" onClick={() => setBlockOpen(true)}>
            <Ban /> {p.is_blocked ? "Unblock" : "Block"}
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Orders" value={valid.length} />
        <StatCard label="Total spent" value={rupees(spent)} />
        <StatCard label="Avg order" value={rupees(valid.length ? Math.round(spent / valid.length) : 0)} />
        <StatCard label="Customer since" value={<span className="text-lg">{formatDate(p.created_at)}</span>} />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Orders</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {orders.map((o) => (
                <li key={o.id}>
                  <Link href={`/admin/orders/${o.id}`} className="flex items-center gap-3 py-2.5 hover:bg-muted/50">
                    <span className="w-24 font-medium">{o.order_no}</span>
                    <span className="flex-1 text-muted-foreground">{formatDateTime(o.created_at)}</span>
                    <StatusBadge status={o.status} />
                    <span className="w-20 text-right tabular-nums">{rupees(o.total_paise)}</span>
                  </Link>
                </li>
              ))}
              {orders.length === 0 ? <li className="py-4 text-muted-foreground">No orders yet.</li> : null}
            </ul>
          </CardContent>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Contact</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p>{p.phone ?? "No phone"}</p>
              {addresses.map((a) => (
                <p key={a.id} className="text-muted-foreground">
                  <b className="text-foreground">{a.label}:</b> {[a.line1, a.line2, a.area, a.pincode].filter(Boolean).join(", ")}
                </p>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Private notes</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <Textarea rows={4} value={notes ?? data.data.notes} onChange={(e) => setNotes(e.target.value)} placeholder="Only staff can see this" />
              <Button size="sm" disabled={saveNotes.isPending || notes === null} onClick={() => saveNotes.mutate(notes ?? "")}>
                Save notes
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
      <ConfirmDialog
        open={blockOpen}
        onOpenChange={setBlockOpen}
        title={p.is_blocked ? "Unblock this customer?" : "Block this customer?"}
        description={p.is_blocked ? "They will be able to place orders again." : "They won't be able to place new orders. You can unblock them anytime."}
        confirmLabel={p.is_blocked ? "Unblock" : "Block"}
        destructive={!p.is_blocked}
        onConfirm={async () => {
          const { error } = await supabaseBrowser().from("profiles").update({ is_blocked: !p.is_blocked }).eq("id", id);
          if (error) toast.error(errorMessage(error));
          void qc.invalidateQueries({ queryKey: ["customers"] });
        }}
      />
    </>
  );
}

export default function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<ListSkeleton rows={8} />}>
      <CustomerDetailPageInner params={params} />
    </Suspense>
  );
}
