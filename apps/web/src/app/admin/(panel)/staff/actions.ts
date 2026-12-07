"use server";

import { z } from "zod";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { loginIdToEmail } from "@/lib/auth-ids";

const schema = z.object({
  loginId: z.string().trim().regex(/^[a-zA-Z0-9._-]{4,30}$/, "Login ID: 4–30 letters or numbers"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  fullName: z.string().trim().min(2, "Enter the person's name"),
  phone: z.string().trim().optional(),
  role: z.enum(["staff", "delivery", "admin"]),
  permissions: z.object({
    can_orders: z.boolean(),
    can_catalogue: z.boolean(),
    can_stock: z.boolean(),
    can_offers: z.boolean(),
    can_settings: z.boolean(),
    can_reports: z.boolean(),
  }),
});

export type CreateStaffInput = z.infer<typeof schema>;

/** Creates a staff/delivery login. Only admins may call this; uses the service role server-side. */
export async function createStaffAccount(input: CreateStaffInput): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid details" };

  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Please log in again." };
  const { data: me } = await supabase.from("profiles").select("role, is_blocked").eq("id", auth.user.id).single();
  if (!me || me.role !== "admin" || me.is_blocked) return { ok: false, error: "Only the store admin can create staff accounts." };

  const v = parsed.data;
  const admin = supabaseAdmin();
  const { data: created, error } = await admin.auth.admin.createUser({
    email: loginIdToEmail(v.loginId, "admin"),
    password: v.password,
    email_confirm: true,
    app_metadata: { role: v.role },
    user_metadata: { login_id: v.loginId, full_name: v.fullName, phone: v.phone },
  });
  if (error) {
    return { ok: false, error: /already/i.test(error.message) ? "That Login ID is already taken." : error.message };
  }
  const id = created.user.id;
  const { error: pErr } = await admin.from("profiles").upsert({
    id, role: v.role, full_name: v.fullName, phone: v.phone || null, login_id: v.loginId, email: created.user.email,
  });
  if (pErr) return { ok: false, error: pErr.message };
  if (v.role !== "admin") {
    const { error: spErr } = await admin.from("staff_permissions").upsert({ user_id: id, ...v.permissions });
    if (spErr) return { ok: false, error: spErr.message };
  }
  return { ok: true };
}

/** Block/unblock a staff login (also updates the JWT role so the proxy blocks the panel). */
export async function setStaffBlocked(userId: string, blocked: boolean): Promise<{ ok: boolean; error?: string }> {
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Please log in again." };
  if (auth.user.id === userId) return { ok: false, error: "You can't block yourself." };
  const { data: me } = await supabase.from("profiles").select("role").eq("id", auth.user.id).single();
  if (me?.role !== "admin") return { ok: false, error: "Only the store admin can do this." };

  const admin = supabaseAdmin();
  const { error } = await admin.from("profiles").update({ is_blocked: blocked }).eq("id", userId);
  if (error) return { ok: false, error: error.message };
  await admin.auth.admin.updateUserById(userId, { ban_duration: blocked ? "876000h" : "none" });
  return { ok: true };
}
