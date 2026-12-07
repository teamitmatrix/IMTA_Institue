"use client";

import { useActionState, type ReactNode } from "react";
import type { FormState } from "@/lib/actions/admin-settings";
import { Button } from "@/components/ui/button";

/** A settings form with its result shown next to the button. */
export function SettingsForm({
  action,
  children,
  submit = "Save",
  small = false,
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  children: ReactNode;
  submit?: string;
  small?: boolean;
}) {
  const [state, run, pending] = useActionState(action, null);
  return (
    <form action={run} className={small ? "inline-flex flex-wrap items-center gap-2" : "space-y-4"}>
      {children}
      <span className="flex flex-wrap items-center gap-3">
        <Button type="submit" size={small ? "sm" : "md"} variant={small ? "outline" : "primary"} disabled={pending}>
          {pending ? "Saving…" : submit}
        </Button>
        {state ? (
          <span role="status" className={`text-sm font-medium ${state.ok ? "text-success" : "text-danger"}`}>
            {state.message}
          </span>
        ) : null}
      </span>
    </form>
  );
}
