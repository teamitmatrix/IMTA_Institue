"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageCircle, RotateCcw, Send, X } from "lucide-react";
import { answerParts, MAX_MESSAGES, MAX_QUESTION, type ChatMessage } from "@/lib/chatbot/messages";
import { cn } from "@/lib/utils/cn";

const suggestions = ["How much does it cost?", "When do classes start?", "Which course is right for me?", "How do I earn the certificate?"];
const offline = "I couldn't reach the server. Please check your connection and try again.";

/** Chat button and panel, bottom right. Hidden where a page holds private details. */
export function ChatWidget() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ message: string; question: string } | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const log = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    if (open) input.current?.focus();
    else if (wasOpen.current) launcher.current?.focus();
    wasOpen.current = open;
  }, [open]);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages, pending, error, open]);

  useEffect(() => () => request.current?.abort(), []);

  if (/^\/(admin|pay|welcome)(\/|$)/.test(pathname)) return null;
  // Course pages have a bar at the bottom on small screens.
  const aboveBar = /^\/courses\/./.test(pathname);

  function close() {
    setOpen(false);
  }

  function restart() {
    request.current?.abort();
    setMessages([]);
    setError(null);
    setPending(false);
    setText("");
    input.current?.focus();
  }

  async function ask(raw: string, history = messages) {
    const question = raw.trim();
    if (!question || pending) return;
    const next: ChatMessage[] = [...history, { role: "user", content: question }];
    setMessages(next);
    setText("");
    setError(null);
    setPending(true);
    const controller = new AbortController();
    request.current = controller;
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.slice(-MAX_MESSAGES) }),
        signal: controller.signal,
      });
      const body = await response.json().catch(() => null);
      if (controller.signal.aborted) return;
      if (response.ok && typeof body?.answer === "string") setMessages([...next, { role: "assistant", content: body.answer }]);
      else setError({ message: body?.message ?? offline, question });
    } catch {
      if (controller.signal.aborted) return;
      setError({ message: offline, question });
    }
    setPending(false);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void ask(text, error ? messages.slice(0, -1) : messages);
  }

  return (
    <div data-site-chrome className={cn("fixed right-4 z-50 sm:right-6", aboveBar ? "bottom-20 lg:bottom-6" : "bottom-4 sm:bottom-6")}>
      {open ? (
        <section
          role="dialog"
          aria-label="Chat with our AI assistant"
          onKeyDown={(event) => {
            if (event.key === "Escape") close();
          }}
          className="fixed inset-x-3 bottom-3 flex h-[min(36rem,calc(100dvh-1.5rem))] flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-lift sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-96"
        >
          <header className="flex items-center gap-2 bg-navy px-4 py-3 text-white">
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold">IMTA assistant</h2>
              <p className="text-xs text-on-navy-muted">Course and admissions help</p>
            </div>
            <button type="button" onClick={restart} aria-label="Start a new chat" className="grid size-11 place-items-center rounded-control hover:bg-white/10">
              <RotateCcw aria-hidden className="size-4" />
            </button>
            <button type="button" onClick={close} aria-label="Close chat" className="grid size-11 place-items-center rounded-control hover:bg-white/10">
              <X aria-hidden className="size-5" />
            </button>
          </header>

          <div ref={log} role="log" aria-live="polite" tabIndex={0} aria-label="Messages" className="flex-1 space-y-3 overflow-y-auto overscroll-contain p-4 text-sm leading-relaxed">
            <Bubble role="assistant" content="Welcome to IMTA AI Institute. I can help you with our courses, fees, start dates, certificates and the application process." />
            {messages.length === 0 ? (
              <div className="flex flex-wrap gap-2">
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => void ask(suggestion)}
                    className="min-h-11 rounded-full border border-line-strong px-4 text-left text-sm font-medium text-brand-ink hover:bg-brand-soft"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            ) : null}
            {messages.map((message, i) => (
              <Bubble key={i} {...message} />
            ))}
            {pending ? <p className="w-fit animate-pulse rounded-2xl bg-surface-sunken px-4 py-2.5 text-ink-muted">Typing…</p> : null}
            {error ? (
              <div className="rounded-xl bg-danger-soft px-4 py-3 text-danger">
                <p>{error.message}</p>
                <button type="button" onClick={() => void ask(error.question, messages.slice(0, -1))} className="mt-1 min-h-11 font-semibold underline underline-offset-4">
                  Try again
                </button>
              </div>
            ) : null}
          </div>

          <form onSubmit={submit} className="border-t border-line p-3">
            <div className="flex items-end gap-2">
              <textarea
                ref={input}
                value={text}
                onChange={(event) => setText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
                rows={1}
                maxLength={MAX_QUESTION}
                dir="auto"
                aria-label="Your question"
                placeholder="Type your question"
                className="field-sizing-content max-h-28 min-h-11 flex-1 resize-none rounded-control border border-line-strong bg-surface px-3 py-2.5 text-base text-ink placeholder:text-ink-subtle sm:text-sm"
              />
              <button
                type="submit"
                disabled={pending || !text.trim()}
                aria-label="Send"
                className="grid size-11 shrink-0 place-items-center rounded-control bg-brand text-white hover:bg-brand-hover disabled:opacity-50"
              >
                <Send aria-hidden className="size-4" />
              </button>
            </div>
            <p className="mt-2 text-xs text-ink-subtle">
              AI can be wrong. Messages are processed by OpenAI, so don&apos;t share personal or payment details.{" "}
              <Link href="/privacy" className="underline underline-offset-2">
                Privacy
              </Link>
            </p>
          </form>
        </section>
      ) : null}

      <button
        ref={launcher}
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Chat with our AI assistant"
        className={cn(
          "grid size-14 place-items-center rounded-full bg-brand text-white shadow-lift transition-colors hover:bg-brand-hover",
          open && "invisible",
        )}
      >
        <MessageCircle aria-hidden className="size-6" />
      </button>
    </div>
  );
}

function Bubble({ role, content }: ChatMessage) {
  const mine = role === "user";
  return (
    <div className={cn("flex", mine && "justify-end")}>
      <p
        dir="auto"
        className={cn("max-w-[85%] whitespace-pre-wrap wrap-anywhere rounded-2xl px-4 py-2.5", mine ? "bg-brand text-white" : "bg-surface-sunken text-ink")}
      >
        <span className="sr-only">{mine ? "You: " : "Assistant: "}</span>
        {mine ? content : answerParts(content).map((part, i) => <Part key={i} {...part} />)}
      </p>
    </div>
  );
}

function Part({ text, href }: { text: string; href?: string }) {
  const classes = "font-semibold text-brand-ink underline underline-offset-2";
  if (!href) return text;
  if (href.startsWith("/")) return <Link href={href} className={classes}>{text}</Link>;
  if (href.startsWith("mailto:")) return <a href={href} className={classes}>{text}</a>;
  return <a href={href} target="_blank" rel="noopener noreferrer" className={classes}>{text}</a>;
}
