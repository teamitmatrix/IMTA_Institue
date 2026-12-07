import Link from "next/link";
import { readUnsentMessages } from "@/lib/admin/queries";
import { whatsappLink } from "@/lib/admin/whatsapp-link";
import { formatPakistanDateTime } from "@/lib/utils/pakistan-time";
import { AdminPage, Panel } from "@/components/admin/shell";
import { WhatsappFallback } from "@/components/admin/review-actions";

export const metadata = { title: "Messages" };

export default function MessagesPage() {
  return (
    <AdminPage title="Unsent messages" description="Emails and WhatsApp messages that are waiting or failed.">
      {async () => {
        const messages = await readUnsentMessages();
        return (
          <>
            <p className="mb-4 max-w-2xl text-sm text-ink-muted">
              They are retried for 24 hours. Until WhatsApp is live, send the WhatsApp ones by hand and mark them as sent.
            </p>
            {messages.length === 0 ? <Panel>Everything has been sent.</Panel> : null}
            <ul className="grid gap-4 lg:grid-cols-2">
              {messages.map((m) => (
                <li key={m.id}>
                  <Panel className="h-full text-sm">
                    <p className="font-semibold text-ink">
                      {m.template} · {m.channel} · {m.status}
                    </p>
                    <p className="text-ink-subtle">
                      {m.recipient ?? "No recipient set in Settings"} · {formatPakistanDateTime(m.created_at)}
                      {m.error ? ` · ${m.error}` : ""}
                    </p>
                    <p className="mt-2 whitespace-pre-wrap break-words text-ink-muted">{m.body}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      {m.channel === "whatsapp" && m.recipient && m.body ? <WhatsappFallback messageId={m.id} href={whatsappLink(m.recipient, m.body)} unsent /> : null}
                      {m.application_id ? (
                        <Link href={`/admin/applications/${m.application_id}`} prefetch={false} className="font-semibold text-brand underline underline-offset-2">
                          Open application
                        </Link>
                      ) : null}
                    </div>
                  </Panel>
                </li>
              ))}
            </ul>
          </>
        );
      }}
    </AdminPage>
  );
}
