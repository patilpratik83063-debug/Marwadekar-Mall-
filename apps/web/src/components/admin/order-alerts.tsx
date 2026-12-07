"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing } from "lucide-react";
import { toast } from "sonner";
import { supabaseBrowser } from "@/lib/supabase/client";
import { playOrderChime, unlockAudio } from "@/lib/chime";
import { rupees } from "@/lib/format";
import { Button } from "@/components/ui/button";
import type { Order } from "@/lib/types";

const PREF_KEY = "mm-admin-alerts";

/** Count of new (not yet accepted) orders — drives the sidebar badge. */
export function useNewOrderCount(enabled: boolean) {
  return useQuery({
    queryKey: ["orders", "new-count"],
    enabled,
    queryFn: async () => {
      const { count, error } = await supabaseBrowser()
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("status", "placed");
      if (error) throw error;
      return count ?? 0;
    },
  });
}

/**
 * Subscribes to order changes. A "new order" is a COD order inserted as `placed`, or an online
 * order whose payment just succeeded (`pending_payment` → `placed`). Each one plays a chime,
 * shows a toast + browser notification and refreshes every orders query.
 */
export function OrderAlerts({ enabled }: { enabled: boolean }) {
  const qc = useQueryClient();
  const router = useRouter();
  const seen = useRef(new Set<string>());

  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const db = supabaseBrowser();

    const announce = (order: Order) => {
      if (seen.current.has(order.id)) return;
      seen.current.add(order.id);
      playOrderChime();
      const title = `New order ${order.order_no}`;
      const body = `${rupees(order.total_paise)} · ${order.payment_method === "cod" ? "Cash on delivery" : "Paid online"} · ${order.customer_name || "Customer"}`;
      toast.success(title, {
        description: body,
        duration: 15000,
        action: { label: "Open", onClick: () => router.push(`/admin/orders/${order.id}`) },
      });
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        const n = new Notification(title, { body, icon: "/icon.png", tag: order.id });
        n.onclick = () => {
          window.focus();
          router.push(`/admin/orders/${order.id}`);
        };
      }
    };

    const channel = db
      .channel("admin-orders")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "orders" }, (payload) => {
        const order = payload.new as Order;
        if (order.status === "placed") announce(order);
        void qc.invalidateQueries({ queryKey: ["orders"] });
        void qc.invalidateQueries({ queryKey: ["dashboard"] });
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "orders" }, (payload) => {
        const order = payload.new as Order;
        const old = payload.old as Partial<Order>;
        if (order.status === "placed" && old.status === "pending_payment") announce(order);
        void qc.invalidateQueries({ queryKey: ["orders"] });
        void qc.invalidateQueries({ queryKey: ["dashboard"] });
      })
      .subscribe();

    // Realtime can drop on sleep / network change: refetch when the tab comes back.
    const onVisible = () => {
      if (document.visibilityState === "visible") void qc.invalidateQueries({ queryKey: ["orders"] });
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      void db.removeChannel(channel);
    };
  }, [enabled, qc, router]);

  return null;
}

/** One-tap button to allow browser notifications and sound (browsers require a click). */
export function EnableAlertsButton() {
  const [state, setState] = useState<"unknown" | "on" | "off">("unknown");

  useEffect(() => {
    const granted = typeof Notification !== "undefined" && Notification.permission === "granted";
    const pref = localStorage.getItem(PREF_KEY);
    // Reading browser-only state after mount (not available during SSR).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState(granted && pref === "on" ? "on" : "off");
  }, []);

  if (state !== "off") return null;
  return (
    <Button
      size="sm"
      variant="outline"
      className="border-brand/40 text-brand"
      onClick={async () => {
        unlockAudio();
        playOrderChime();
        if (typeof Notification !== "undefined" && Notification.permission !== "granted") {
          await Notification.requestPermission();
        }
        localStorage.setItem(PREF_KEY, "on");
        setState("on");
        toast.success("Order alerts are on", { description: "You'll hear a chime for every new order." });
      }}
    >
      <BellRing /> Enable order alerts
    </Button>
  );
}
