/** Present while a staff session is active; renewed on every /admin request. */
export const SEEN_COOKIE = "imta-admin-seen";
/** Sign-out after 12 hours of inactivity (Build Spec: "Security"). */
export const IDLE_SECONDS = 12 * 60 * 60;

export const seenCookie = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/admin",
  maxAge: IDLE_SECONDS,
} as const;
