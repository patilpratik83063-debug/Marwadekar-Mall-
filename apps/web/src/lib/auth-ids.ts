/**
 * Demo login: users type a "Login ID"; we map it to a synthetic email per surface so the same
 * ID/password can exist as two separate accounts (customer and admin). Replace with phone OTP
 * before launch (see README pre-launch checklist).
 */
export type LoginSurface = "customer" | "admin";

export function loginIdToEmail(loginId: string, surface: LoginSurface): string {
  const id = loginId.trim().toLowerCase();
  return `${id}@${surface}.marawadekar.app`;
}

export const STAFF_ROLES = ["admin", "staff", "delivery"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export function isStaffRole(role: unknown): role is StaffRole {
  return typeof role === "string" && (STAFF_ROLES as readonly string[]).includes(role);
}
