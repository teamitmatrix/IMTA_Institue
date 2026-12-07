import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SEEN_COOKIE, seenCookie } from "@/lib/admin/session";

/**
 * Returns a real HTTP 404 for unknown /pay and /welcome links. The page itself streams, so
 * by the time it finds out the token is wrong, a 200 has already been sent.
 */
export const config = { matcher: ["/", "/pay/:path*", "/welcome/:path*", "/admin/:path*"] };

export async function proxy(request: NextRequest) {
  // A Supabase sign-in link that fell back to the Site URL (the home page): finish signing in.
  if (request.nextUrl.pathname === "/") {
    const params = request.nextUrl.searchParams;
    if (!params.has("code") && !params.has("token_hash")) return NextResponse.next();
    const callback = new URL("/admin/login/callback", request.url);
    callback.search = request.nextUrl.search;
    return NextResponse.redirect(callback, 307);
  }
  const [, page, ...rest] = request.nextUrl.pathname.split("/");
  if (page === "admin") return adminSession(request);
  // The student's calendar file lives under their welcome link.
  if (page === "welcome" && rest.length === 2 && rest[1] === "calendar.ics") rest.pop();
  const filter = page === "welcome" ? "status=eq.confirmed&welcome_token" : "is_scholarship=is.false&token";
  if (await tokenExists(rest.join("/"), filter)) return NextResponse.next();
  return NextResponse.rewrite(new URL("/_unknown-link", request.url), { status: 404 });
}

/**
 * Keeps staff sessions fresh (pages can't write cookies) and ends them after
 * 12 hours without a request. Access itself is checked by every page and action.
 */
async function adminSession(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  // The login page and the email link's landing page work without a session.
  const isLogin = request.nextUrl.pathname === "/admin/login" || request.nextUrl.pathname === "/admin/login/callback";
  const authCookies = request.cookies.getAll().filter((cookie) => cookie.name.startsWith("sb-"));

  if (!isLogin && (!request.cookies.has(SEEN_COOKIE) || authCookies.length === 0)) {
    const response = NextResponse.redirect(new URL("/admin/login", request.url), 303);
    for (const { name } of authCookies) response.cookies.set(name, "", { path: "/", maxAge: 0 });
    return response;
  }
  if (isLogin || !url || !key) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  // Refreshes an expiring token.
  await supabase.auth.getUser().catch(() => null);
  response.cookies.set(SEEN_COOKIE, "1", seenCookie);
  return response;
}

async function tokenExists(token: string, filter: string): Promise<boolean> {
  if (!/^[0-9a-f]{64}$/.test(token)) return false;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return false;
  try {
    const response = await fetch(`${url}/rest/v1/applications?select=id&${filter}=eq.${token}`, {
      headers: { apikey: key, ...(key.startsWith("ey") ? { Authorization: `Bearer ${key}` } : {}) },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    // Database trouble is not a wrong link: let the page show its error screen.
    if (!response.ok) return true;
    const rows: unknown = await response.json();
    return Array.isArray(rows) && rows.length > 0;
  } catch {
    return true;
  }
}
