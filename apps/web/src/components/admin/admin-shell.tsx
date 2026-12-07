"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart3, Bell, Boxes, ClipboardList, FileSpreadsheet, FolderTree, Home, Image as ImageIcon, LayoutGrid,
  LogOut, Menu, MessageSquarePlus, Package, ScanBarcode, ScrollText, Settings, ShieldCheck, Tag, Truck, Users,
} from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { useStaff, type Permission } from "@/hooks/use-staff";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { EnableAlertsButton, OrderAlerts, useNewOrderCount } from "./order-alerts";

type NavItem = { href: string; label: string; icon: ReactNode; perm?: Permission | Permission[]; adminOnly?: boolean; badge?: "orders" };

const NAV: Array<{ group: string; items: NavItem[] }> = [
  {
    group: "Overview",
    items: [
      { href: "/admin", label: "Dashboard", icon: <BarChart3 />, perm: ["reports", "orders"] },
      { href: "/admin/orders", label: "Orders", icon: <ClipboardList />, perm: "orders", badge: "orders" },
      { href: "/admin/customers", label: "Customers", icon: <Users />, perm: "orders" },
    ],
  },
  {
    group: "Catalogue",
    items: [
      { href: "/admin/scan", label: "Scan & Add", icon: <ScanBarcode />, perm: ["catalogue", "stock"] },
      { href: "/admin/products", label: "Products", icon: <Package />, perm: "catalogue" },
      { href: "/admin/categories", label: "Categories", icon: <FolderTree />, perm: "catalogue" },
      { href: "/admin/stock", label: "Stock", icon: <Boxes />, perm: ["stock", "catalogue"] },
      { href: "/admin/import", label: "Import / Export", icon: <FileSpreadsheet />, perm: "catalogue" },
      { href: "/admin/collections", label: "Collections", icon: <LayoutGrid />, perm: "catalogue" },
      { href: "/admin/requests", label: "Product requests", icon: <MessageSquarePlus />, perm: "catalogue" },
    ],
  },
  {
    group: "Storefront",
    items: [
      { href: "/admin/home", label: "Home screen", icon: <Home />, perm: "settings" },
      { href: "/admin/banners", label: "Banners", icon: <ImageIcon />, perm: "settings" },
      { href: "/admin/coupons", label: "Coupons", icon: <Tag />, perm: "offers" },
      { href: "/admin/delivery", label: "Delivery", icon: <Truck />, perm: "settings" },
      { href: "/admin/notifications", label: "Notifications", icon: <Bell />, adminOnly: true },
    ],
  },
  {
    group: "Admin",
    items: [
      { href: "/admin/settings", label: "Store settings", icon: <Settings />, perm: "settings" },
      { href: "/admin/staff", label: "Staff", icon: <ShieldCheck />, adminOnly: true },
      { href: "/admin/audit", label: "Audit log", icon: <ScrollText />, adminOnly: true },
    ],
  },
];

function StoreStatusPill() {
  const { data } = useQuery({
    queryKey: ["store-status"],
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().rpc("store_status");
      if (error) throw error;
      return data as { is_open: boolean; reason: string };
    },
  });
  if (!data) return null;
  const label = data.is_open ? "Store open" : data.reason === "maintenance" ? "Maintenance" : "Store closed";
  return (
    <Link
      href="/admin/settings"
      className={cn(
        "hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium sm:inline-flex",
        data.is_open ? "bg-emerald-50 text-emerald-700" : "bg-zinc-100 text-zinc-600",
      )}
    >
      <span className={cn("size-1.5 rounded-full", data.is_open ? "bg-emerald-500" : "bg-zinc-400")} />
      {label}
    </Link>
  );
}

function Nav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { data: staff } = useStaff();
  const { data: newCount = 0 } = useNewOrderCount(Boolean(staff?.permissions.orders));

  if (!staff) return null;
  const allowed = (item: NavItem) => {
    if (item.adminOnly) return staff.isAdmin;
    if (!item.perm) return true;
    const perms = Array.isArray(item.perm) ? item.perm : [item.perm];
    return perms.some((p) => staff.permissions[p]);
  };

  return (
    <nav className="space-y-5 px-3 py-4">
      {NAV.map(({ group, items }) => {
        const visible = items.filter(allowed);
        if (visible.length === 0) return null;
        return (
          <div key={group}>
            <p className="px-2 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">{group}</p>
            <ul className="space-y-0.5">
              {visible.map((item) => {
                const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      className={cn(
                        "flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition-colors [&_svg]:size-4",
                        active
                          ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                          : "text-foreground/80 hover:bg-muted",
                      )}
                    >
                      {item.icon}
                      <span className="flex-1">{item.label}</span>
                      {item.badge === "orders" && newCount > 0 ? (
                        <span className="min-w-5 rounded-full bg-brand px-1.5 text-center text-[11px] font-semibold text-white">
                          {newCount}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { data: staff, isLoading } = useStaff();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!isLoading && staff === null) router.replace("/admin/login?error=not_staff");
  }, [isLoading, staff, router]);

  async function logout() {
    await supabaseBrowser().auth.signOut();
    router.replace("/admin/login");
  }

  const brand = (
    <Link href="/admin" className="flex items-center gap-2.5 px-4 py-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.png" alt="Marawadekar Mall" className="size-9 rounded-lg" />
      <div className="leading-tight">
        <p className="text-sm font-semibold">Marawadekar Mall</p>
        <p className="text-[11px] text-muted-foreground">Admin panel</p>
      </div>
    </Link>
  );

  return (
    <div className="flex min-h-dvh bg-muted/30">
      <OrderAlerts enabled={Boolean(staff?.permissions.orders)} />
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 overflow-y-auto border-r bg-sidebar lg:block">
        {brand}
        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="h-7" />
            ))}
          </div>
        ) : (
          <Nav />
        )}
      </aside>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-72 overflow-y-auto bg-sidebar p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          {brand}
          <Nav onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur sm:px-5">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu />
          </Button>
          <StoreStatusPill />
          <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-amber-800 uppercase">
            Demo mode
          </span>
          <div className="ml-auto flex items-center gap-2">
            <EnableAlertsButton />
            <span className="hidden text-sm text-muted-foreground sm:inline">{staff?.profile.full_name ?? ""}</span>
            <Button variant="ghost" size="sm" onClick={logout}>
              <LogOut /> <span className="hidden sm:inline">Log out</span>
            </Button>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 p-3 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
