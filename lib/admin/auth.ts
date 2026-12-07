import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SEEN_COOKIE } from "@/lib/admin/session";
import { isSupabaseAdminConfigured } from "@/lib/env/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type StaffRole = "admin" | "coordinator";
export interface Staff {
  email: string;
  role: StaffRole;
}

/** The active allow-list entry for an email, or null. */
export async function findStaff(email: string): Promise<Staff | null> {
  const { data, error } = await createAdminClient()
    .from("staff_members")
    .select("email, role")
    .eq("email", email.trim().toLowerCase())
    .eq("is_active", true)
    .maybeSingle();
  if (error) throw new Error(`allow-list could not be read: ${error.message}`);
  return data;
}

/**
 * The signed-in staff member. The user is verified with Supabase Auth and the
 * allow-list is read on every request, so removing someone works at once.
 */
export const getStaff = cache(async (): Promise<Staff | null> => {
  if (!isSupabaseAdminConfigured()) return null;
  // proxy.ts drops this cookie after 12 hours without activity.
  if (!(await cookies()).get(SEEN_COOKIE)) return null;
  const { data, error } = await (await createClient()).auth.getUser();
  const user = error ? null : data.user;
  return user?.email && user.email_confirmed_at ? findStaff(user.email) : null;
});

/** For pages: sends everyone else to the login (or, for a coordinator on an admin page, to the queue). */
export async function requireStaff(role: StaffRole = "coordinator"): Promise<Staff> {
  const staff = await getStaff();
  if (!staff) redirect("/admin/login");
  if (role === "admin" && staff.role !== "admin") redirect("/admin");
  return staff;
}
