import { notFound } from "next/navigation";
import { profileTypes } from "@/lib/validations/enrollment";
import { readDetail, type Application, type Message } from "@/lib/admin/queries";
import { whatsappLink } from "@/lib/admin/whatsapp-link";
import { formatMoney } from "@/lib/enrollment/money";
import { formatPakistanDateTime } from "@/lib/utils/pakistan-time";
import { AdminPage, Facts, Panel } from "@/components/admin/shell";
import { Flags } from "@/components/admin/flags";
import { ReviewActions, WhatsappFallback, type ActionSpec } from "@/components/admin/review-actions";
import { ZoomImage } from "@/components/admin/zoom-image";

export const metadata = { title: "Application" };
/** Approving sends WhatsApp and email before it returns. */
export const maxDuration = 60;

export default function ApplicationPage({ params }: PageProps<"/admin/applications/[id]">) {
  return (
    <AdminPage title="Application">
      {async () => {
        const detail = await readDetail((await params).id);
        if (!detail) notFound();
        const { application: a, program, proofs, messages, statusLog, staffLog, studentIdUrl } = detail;
        const isIdPdf = a.student_id_path?.endsWith(".pdf") ?? false;
        return (
          <div className="grid gap-5 lg:grid-cols-5">
            <div className="space-y-5 lg:col-span-3">
              <Panel>
                <p className="text-sm font-semibold text-brand">
                  {a.status} · since {formatPakistanDateTime(a.status_changed_at)}
                </p>
                <p className="mt-1 text-xl font-semibold text-ink">{a.full_name}</p>
                <p className="text-sm text-ink-muted">
                  {program.name} (cohort {program.cohort}) · {a.public_ref}
                </p>
                <div className="mt-5">
                  <ReviewActions id={a.id} actions={actionsFor(a)} />
                </div>
              </Panel>

              {proofs.map((view, i) => {
                const e = view.extraction;
                return (
                  <Panel key={view.proof.id} title={`Payment proof ${proofs.length - i}`}>
                    <Flags view={view} />
                    <div className="mt-4">
                      {!view.url ? (
                        <p className="text-sm text-ink-muted">The file has been deleted or can&apos;t be opened.</p>
                      ) : view.isPdf ? (
                        <a href={view.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand underline">
                          Open the PDF
                        </a>
                      ) : (
                        <ZoomImage src={view.url} alt="Payment screenshot" />
                      )}
                    </div>
                    <div className="mt-4">
                      <Facts
                        rows={[
                          ["Expected", formatMoney(a.price_currency, Number(a.price_amount))],
                          ["Amount read", e?.amount != null ? formatMoney(e.currency ?? "PKR", e.amount) : null],
                          ["Transaction ID", e?.transaction_id],
                          ["Date", e?.date],
                          ["App", e?.app],
                          ["Receiver", [e?.receiver_name, e?.receiver_account_last4 && `ends ${e.receiver_account_last4}`].filter(Boolean).join(", ")],
                          ["Sender", e?.sender_name],
                          ["Confidence", e ? `${Math.round(e.confidence * 100)}%` : null],
                          ["Uploaded", formatPakistanDateTime(view.proof.uploaded_at)],
                        ]}
                      />
                    </div>
                  </Panel>
                );
              })}

              {a.student_proof_type ? (
                <Panel title="Student proof">
                  {a.student_proof_type === "email" ? <p className="text-sm text-ink">University email: {a.email}</p> : null}
                  {studentIdUrl && isIdPdf ? (
                    <a href={studentIdUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand underline">
                      Open the student ID (PDF)
                    </a>
                  ) : null}
                  {studentIdUrl && !isIdPdf ? <ZoomImage src={studentIdUrl} alt="Student ID" /> : null}
                  {a.student_proof_type === "id_upload" && !studentIdUrl ? <p className="text-sm text-ink-muted">The file has been deleted or can&apos;t be opened.</p> : null}
                </Panel>
              ) : null}
            </div>

            <div className="space-y-5 lg:col-span-2">
              <Panel title="Form answers">
                <Facts
                  rows={[
                    ["Email", a.email],
                    ["WhatsApp", a.whatsapp_e164],
                    ["Country", `${a.country_code} (${a.region})`],
                    ...(a.profile_type ? ([["Describes themselves as", profileTypes.find((p) => p.value === a.profile_type)?.label]] as [string, string | undefined][]) : []),
                    ...(a.role_company ? ([["Role / company", a.role_company]] as [string, string][]) : []),
                    ...(a.university ? ([["University", a.university]] as [string, string][]) : []),
                    ...(a.is_scholarship
                      ? ([
                          ["Scholarship reference", a.scholarship_reference],
                          ["Scholarship note", a.scholarship_note],
                        ] as [string, string | null][])
                      : ([
                          ["Payment method", a.payment_method],
                          ["Price", formatMoney(a.price_currency, Number(a.price_amount))],
                          ["Code", a.discount_code],
                        ] as [string, string | null][])),
                    ["Heard about us", a.source],
                    ["Campaign", [a.utm_source, a.utm_medium, a.utm_campaign].filter(Boolean).join(" / ")],
                    ["WhatsApp updates", a.consent_whatsapp_updates ? "Yes" : "No"],
                    ["Applied", formatPakistanDateTime(a.created_at)],
                  ]}
                />
              </Panel>

              <Panel title="Messages">
                {messages.length === 0 ? <p className="text-sm text-ink-muted">No messages yet.</p> : null}
                <ul className="space-y-4">
                  {messages.map((m) => (
                    <li key={m.id} className="text-sm">
                      <MessageRow message={m} />
                    </li>
                  ))}
                </ul>
              </Panel>

              <Panel title="Audit log">
                <ol className="space-y-3 text-sm">
                  {[
                    ...statusLog.map((l) => ({ at: l.at, actor: l.actor, text: `${l.from_status ?? "new"} → ${l.to_status}`, reason: l.reason })),
                    ...staffLog.map((l) => ({ at: l.at, actor: l.actor, text: l.action, reason: l.detail })),
                  ]
                    .sort((x, y) => x.at.localeCompare(y.at))
                    .map((l, i) => (
                      <li key={i}>
                        <span className="font-medium text-ink">{l.text}</span>
                        <span className="block text-ink-subtle">
                          {l.actor} · {formatPakistanDateTime(l.at)}
                        </span>
                        {l.reason ? <span className="block text-ink-muted">{l.reason}</span> : null}
                      </li>
                    ))}
                </ol>
              </Panel>
            </div>
          </div>
        );
      }}
    </AdminPage>
  );
}

function MessageRow({ message: m }: { message: Message }) {
  const unsent = m.status === "queued" || m.status === "failed";
  return (
    <>
      <p className="font-medium text-ink">
        {m.template} · {m.channel} · <span className={m.status === "failed" ? "text-danger" : undefined}>{m.status}</span>
        {m.audience === "admin" ? " · to admin" : ""}
      </p>
      <p className="text-ink-subtle">{formatPakistanDateTime(m.sent_at ?? m.created_at)}{m.error ? ` · ${m.error}` : ""}</p>
      <details className="mt-1">
        <summary className="cursor-pointer text-brand">Show text</summary>
        <p className="mt-1 whitespace-pre-wrap break-words text-ink-muted">{m.body}</p>
      </details>
      {m.channel === "whatsapp" && m.audience === "student" && m.recipient && m.body ? (
        <div className="mt-2">
          <WhatsappFallback messageId={m.id} href={whatsappLink(m.recipient, m.body)} unsent={unsent} />
        </div>
      ) : null}
    </>
  );
}

/** Only the actions the current status allows. */
function actionsFor(a: Application): ActionSpec[] {
  const name: ActionSpec = { decision: "edit_name", label: "Edit name", confirm: "Change the name printed on the certificate?", input: "Full name", initial: a.full_name };
  const reject: ActionSpec = { decision: "reject", label: "Reject", confirm: "Reject this application? This can't be undone.", input: "Reason (the student will see it)" };
  switch (a.status) {
    case "needs_review":
      return [
        { decision: "approve", label: "Approve", confirm: "Did you find this transaction in the bank or wallet app? Approving confirms the seat and messages the student.", style: "primary" },
        { decision: "request_info", label: "Request info", confirm: "Ask the student for something more?", input: "What do you need? (the student will see it)" },
        reject,
        name,
      ];
    case "scholarship_review":
      return [
        { decision: "approve", label: "Approve", confirm: "Did the reference confirm this? Approving gives a free seat and messages the student.", style: "primary" },
        reject,
        name,
      ];
    case "confirmed":
      return [
        { decision: "resend", label: "Resend confirmation", confirm: "Send the confirmation again?" },
        { decision: "next_cohort", label: "Move to next cohort", confirm: "Move this student to the next cohort?" },
        name,
        { decision: "cancel", label: "Mark cancelled", confirm: "Cancel this seat? The student loses access.", input: "Reason" },
        { decision: "refund", label: "Mark refunded", confirm: "Mark as refunded? Do the refund itself in the bank, wallet or Stripe. The student loses access.", input: "Reason" },
      ];
    case "waitlisted":
      return [{ decision: "offer_seat", label: "Offer a seat", confirm: "Offer a seat? Their payment window starts now.", style: "primary" }, name];
    default:
      return [name];
  }
}
