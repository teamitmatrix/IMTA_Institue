"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { findStaff } from "@/lib/admin/auth";
import { SEEN_COOKIE, seenCookie } from "@/lib/admin/session";
import { hashForKey } from "@/lib/actions/shared";
import { siteUrl } from "@/lib/env/public";
import { isSupabaseAdminConfigured } from "@/lib/env/server";
import { rateLimit } from "@/lib/security/rate-limit";
import { getRequestMeta } from "@/lib/security/request";
import { createClient } from "@/lib/supabase/server";

export type LoginState = { step: "email" | "code"; email: string; error: string | null };

const badEmail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

async function tooMany(kind: string, email: string): Promise<boolean> {
  const { ipHash } = await getRequestMeta();
  const [ip, address] = await Promise.all([
    rateLimit(`admin-${kind}:ip:${ipHash.slice(0, 40)}`, 20, 3600),
    rateLimit(`admin-${kind}:email:${hashForKey(email)}`, kind === "code" ? 5 : 10, 3600),
  ]);
  return !ip || !address;
}

/** Sends a one-time code to an allow-listed email. The reply is the same for everyone else. */
export async function requestCode(_: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase().slice(0, 254);
  if (!badEmail.test(email)) return { step: "email", email, error: "Please enter a valid email address." };
  try {
    if (!isSupabaseAdminConfigured()) return { step: "email", email, error: "Sign-in isn't set up yet." };
    if (await tooMany("code", email)) return { step: "email", email, error: "Too many attempts. Please wait a while." };
    if (await findStaff(email)) {
      const { error } = await (await createClient()).auth.signInWithOtp({
        email,
        // The email has a code ({{ .Token }}) and/or a link; the link lands here.
        options: { shouldCreateUser: true, emailRedirectTo: `${siteUrl}/admin/login/callback` },
      });
      if (error) console.error("[admin] code could not be sent:", error.code ?? error.message);
    }
    return { step: "code", email, error: null };
  } catch (error) {
    console.error("[admin] sign-in failed:", error instanceof Error ? error.message : error);
    return { step: "email", email, error: "Something went wrong. Please try again." };
  }
}

export async function verifyCode(_: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase().slice(0, 254);
  const token = String(form.get("code") ?? "").replace(/\s/g, "");
  const failed: LoginState = { step: "code", email, error: "That code isn't right, or it has expired." };
  if (!/^\d{6,10}$/.test(token) || !isSupabaseAdminConfigured()) return failed;
  try {
    if (await tooMany("verify", email)) return { ...failed, error: "Too many attempts. Please wait a while." };
    if (!(await findStaff(email))) return failed;
    const { error } = await (await createClient()).auth.verifyOtp({ email, token, type: "email" });
    if (error) return failed;
    (await cookies()).set(SEEN_COOKIE, "1", seenCookie);
  } catch (error) {
    console.error("[admin] sign-in failed:", error instanceof Error ? error.message : error);
    return { ...failed, error: "Something went wrong. Please try again." };
  }
  redirect("/admin/dashboard");
}

export async function signOut(): Promise<void> {
  await (await createClient()).auth.signOut({ scope: "local" });
  (await cookies()).set(SEEN_COOKIE, "", { ...seenCookie, maxAge: 0 });
  redirect("/admin/login");
}
