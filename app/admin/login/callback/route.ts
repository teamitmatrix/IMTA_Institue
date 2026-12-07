import type { EmailOtpType } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { findStaff } from "@/lib/admin/auth";
import { SEEN_COOKIE, seenCookie } from "@/lib/admin/session";
import { isSupabaseAdminConfigured } from "@/lib/env/server";
import { createClient } from "@/lib/supabase/server";

const linkTypes: EmailOtpType[] = ["email", "magiclink", "signup"];

/** Why a link didn't work, shown on the login page. */
type Failure = "expired" | "browser";

/**
 * Where the sign-in link in the email lands (the code on the login page works too).
 * Supabase sends either `code` (default email templates) or `token_hash` + `type`.
 * Only someone on the staff list gets in; everyone else is signed out again.
 */
export async function GET(request: Request): Promise<never> {
  const params = new URL(request.url).searchParams;
  if (!isSupabaseAdminConfigured() || params.get("error")) redirect("/admin/login?error=expired");

  const supabase = await createClient();
  const result = await signIn(supabase, params);
  if (typeof result !== "string" || !(await findStaff(result).catch(() => null))) {
    await supabase.auth.signOut({ scope: "local" }).catch(() => null);
    redirect(`/admin/login?error=${typeof result === "string" ? "expired" : result.failure}`);
  }
  (await cookies()).set(SEEN_COOKIE, "1", seenCookie);
  redirect("/admin/dashboard");
}

/** The signed-in email, or why it failed. Never throws. */
async function signIn(supabase: Awaited<ReturnType<typeof createClient>>, params: URLSearchParams): Promise<string | { failure: Failure }> {
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;
  try {
    if (code) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      // A link like this only works in the browser that asked for it (PKCE).
      if (error) return { failure: /verifier/i.test(`${error.code} ${error.message}`) ? "browser" : "expired" };
      return data.user?.email ?? { failure: "expired" };
    }
    if (tokenHash && type && linkTypes.includes(type)) {
      const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
      return error ? { failure: "expired" } : (data.user?.email ?? { failure: "expired" });
    }
  } catch (error) {
    console.error("[admin] sign-in link failed:", error instanceof Error ? error.message : error);
  }
  return { failure: "expired" };
}
