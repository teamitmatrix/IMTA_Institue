"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { requestCode, verifyCode, type LoginState } from "@/lib/actions/admin-auth";
import { Button } from "@/components/ui/button";
import { Field, controlClasses } from "@/components/forms/field";

const start: LoginState = { step: "email", email: "", error: null };

/** Set by /admin/login/callback when the email link didn't work. */
const linkErrors: Record<string, string> = {
  expired: "That sign-in link has expired or was already used. Please ask for a new one.",
  browser: "Open the sign-in link in the same browser where you asked for it, or type the code from the email.",
};

/** Email, then the one-time code. */
export function LoginForm() {
  const linkError = linkErrors[useSearchParams().get("error") ?? ""];
  const [sent, send, sending] = useActionState<LoginState, FormData>(requestCode, start);
  const [checked, verify, checking] = useActionState<LoginState, FormData>(verifyCode, { ...start, step: "code" });

  if (sent.step === "email") {
    return (
      <form action={send} className="space-y-5">
        {linkError && !sent.error ? (
          <p role="alert" className="rounded-control bg-danger-soft px-4 py-3 text-sm text-danger">
            {linkError}
          </p>
        ) : null}
        <Field id="admin-email" label="IMTA email" error={sent.error ?? undefined}>
          <input id="admin-email" name="email" type="email" required autoComplete="email" defaultValue={sent.email} className={controlClasses} />
        </Field>
        <Button type="submit" size="lg" fullWidth disabled={sending}>
          {sending ? "Sending…" : "Send me a code"}
        </Button>
      </form>
    );
  }
  return (
    <form action={verify} className="space-y-5">
      <p className="text-sm text-ink-muted">
        If {sent.email} is on the staff list, an email is on its way. Type the code from it below, or open its sign-in link in this browser.
      </p>
      <input type="hidden" name="email" value={sent.email} />
      <Field id="admin-code" label="One-time code" error={checked.error ?? undefined}>
        <input id="admin-code" name="code" inputMode="numeric" autoComplete="one-time-code" required autoFocus maxLength={12} className={`${controlClasses} tracking-[0.3em]`} />
      </Field>
      <Button type="submit" size="lg" fullWidth disabled={checking}>
        {checking ? "Checking…" : "Sign in"}
      </Button>
    </form>
  );
}
