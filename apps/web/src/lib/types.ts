import type { Database, Tables } from "@/lib/supabase/database.types";

export type { Json } from "@/lib/supabase/database.types";
export type Row<T extends keyof Database["public"]["Tables"]> = Tables<T>;
export type Enum<T extends keyof Database["public"]["Enums"]> = Database["public"]["Enums"][T];

export type Profile = Row<"profiles">;
export type Category = Row<"categories">;
export type Product = Row<"products">;
export type Variant = Row<"product_variants">;
export type ProductImage = Row<"product_images">;
export type Order = Row<"orders">;
export type OrderItem = Row<"order_items">;
export type AppSettings = Row<"app_settings">;
export type HomeSection = Row<"home_sections">;
export type Banner = Row<"banners">;
export type Coupon = Row<"coupons">;
export type Zone = Row<"delivery_zones">;
export type OrderStatus = Enum<"order_status">;
export type PaymentStatus = Enum<"payment_status">;

export type Theme = {
  primary: string;
  primary_dark: string;
  on_primary: string;
  secondary: string;
  accent: string;
  success: string;
  background: string;
  surface: string;
  text: string;
  muted: string;
  border: string;
};

export type DayHours = { open: string; close: string; closed: boolean };
export type WeekHours = Record<"mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun", DayHours>;

export type Announcement = {
  enabled: boolean;
  text?: string;
  bg_color?: string;
  text_color?: string;
  link?: string | null;
};

export type Policies = Partial<Record<"about" | "terms" | "privacy" | "refund" | "delivery", string>>;

export type DashboardData = {
  today: { orders: number; revenue_paise: number; aov_paise: number; pending_orders: number };
  series: Array<{ date: string; orders: number; revenue_paise: number }>;
  top_products: Array<{ name: string; qty: number; revenue: number }>;
  top_categories: Array<{ name: string; revenue: number }>;
  payment_split: Array<{ method: string; orders: number; revenue: number }>;
  customers: { new_customers: number; repeat_customers: number } | null;
  low_stock: Array<{ variant_id: string; product_id: string; name: string; label: string; stock_qty: number; low_stock_threshold: number }>;
};
