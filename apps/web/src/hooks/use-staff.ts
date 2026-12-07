"use client";

import { useQuery } from "@tanstack/react-query";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Profile, Row } from "@/lib/types";

export type Permission = "orders" | "catalogue" | "stock" | "offers" | "settings" | "reports";

export type StaffSession = {
  profile: Profile;
  permissions: Record<Permission, boolean>;
  isAdmin: boolean;
};

const ALL: Record<Permission, boolean> = {
  orders: true, catalogue: true, stock: true, offers: true, settings: true, reports: true,
};

export function useStaff() {
  return useQuery({
    queryKey: ["staff-session"],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<StaffSession | null> => {
      const db = supabaseBrowser();
      const { data: auth } = await db.auth.getUser();
      if (!auth.user) return null;
      const { data: profile } = await db.from("profiles").select("*").eq("id", auth.user.id).single();
      if (!profile || profile.is_blocked || !["admin", "staff", "delivery"].includes(profile.role)) return null;
      if (profile.role === "admin") return { profile, permissions: ALL, isAdmin: true };
      const { data: sp } = await db.from("staff_permissions").select("*").eq("user_id", profile.id).maybeSingle();
      const p = sp as Row<"staff_permissions"> | null;
      return {
        profile,
        isAdmin: false,
        permissions: {
          orders: p?.can_orders ?? false,
          catalogue: p?.can_catalogue ?? false,
          stock: p?.can_stock ?? false,
          offers: p?.can_offers ?? false,
          settings: p?.can_settings ?? false,
          reports: p?.can_reports ?? false,
        },
      };
    },
  });
}
