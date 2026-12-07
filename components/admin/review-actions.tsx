"use client";

import { useState, useTransition } from "react";
import { decide, type Decision } from "@/lib/actions/admin-review";
import { Button } from "@/components/ui/button";
import { controlClasses } from "@/components/forms/field";

export interface ActionSpec {
  decision: Decision;
  label: string;
  /** Asked once before it happens. */
  confirm: string;
  /** Label of the text the action needs (a reason or a name). */
  input?: string;
  initial?: string;
  style?: "primary" | "dark" | "outline";
}

/** Buttons that ask once for confirmation, then run on the server. */
export function ReviewActions({ id, actions }: { id: string; actions: ActionSpec[] }) {
  const [open, setOpen] = useState<ActionSpec | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const choose = (action: ActionSpec | null) => {
    setError(null);
    setText(action?.initial ?? "");
    setOpen(action);
  };

  const run = () => {
    if (!open) return;
    startTransition(async () => {
      const result = await decide(open.decision, id, text).catch(() => null);
      if (result?.ok) choose(null);
      else setError(result?.message ?? "We couldn't reach the server. Please try again.");
    });
  };

  if (!open) {
    return (
      <div className="flex flex-wrap gap-2">
        {actions.map((action) => (
          <Button key={action.decision} variant={action.style ?? "outline"} onClick={() => choose(action)}>
            {action.label}
          </Button>
        ))}
      </div>
    );
  }
  return (
    <div role="group" aria-label={open.label} className="space-y-3 rounded-xl border border-line-strong bg-surface p-4">
      <p className="font-semibold text-ink">{open.confirm}</p>
      {open.input ? (
        <label className="block text-sm font-semibold text-ink">
          {open.input}
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={open.decision === "edit_name" ? 1 : 3}
            maxLength={500}
            autoFocus
            className={`${controlClasses} mt-2 h-auto min-h-12 py-3 font-normal`}
          />
        </label>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button onClick={run} disabled={isPending || (open.input !== undefined && text.trim().length < 2)} aria-busy={isPending || undefined}>
          {isPending ? "Working…" : `Yes, ${open.label.toLowerCase()}`}
        </Button>
        <Button variant="outline" onClick={() => choose(null)} disabled={isPending}>
          Go back
        </Button>
      </div>
    </div>
  );
}

/** wa.me fallback until Meta approves the templates: open the chat, send, then mark it sent. */
export function WhatsappFallback({ messageId, href, unsent }: { messageId: string; href: string; unsent: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  return (
    <span className="flex flex-wrap items-center gap-2">
      <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center rounded-control bg-success px-3 text-sm font-semibold text-white hover:opacity-90">
        Send on WhatsApp
      </a>
      {unsent ? (
        <Button
          size="sm"
          variant="outline"
          disabled={isPending}
          onClick={() =>
            startTransition(async () => {
              const result = await decide("mark_sent", messageId).catch(() => null);
              setError(result?.ok ? null : (result?.message ?? "Please try again."));
            })
          }
        >
          Mark as sent
        </Button>
      ) : null}
      {error ? <span className="text-sm text-danger">{error}</span> : null}
    </span>
  );
}
