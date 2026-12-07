import Link from "next/link";
import { readCounters, readQueue, type QueueItem } from "@/lib/admin/queries";
import { formatMoney } from "@/lib/enrollment/money";
import { formatWait } from "@/lib/utils/pakistan-time";
import { AdminPage, Panel } from "@/components/admin/shell";
import { Flags } from "@/components/admin/flags";

export const metadata = { title: "Queue" };

const statusLabel: Record<string, string> = {
  needs_review: "Needs review",
  info_requested: "Waiting for student",
  scholarship_review: "Scholarship request",
};

/** Operations: counters, then everything waiting for a decision, oldest first. */
export default function QueuePage() {
  return (
    <AdminPage title="Review queue" description="Payment screenshots, missing details and scholarship requests waiting for a decision. Oldest first.">
      {async () => {
        const [queue, counters] = await Promise.all([readQueue(), readCounters()]);
        const now = new Date();
        return (
          <>
            <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {counters.programs.map((p) => (
                <Counter key={p.name} label={p.name} value={`${p.confirmed} / ${p.seatLimit ?? "no limit"}`} note={p.scholarshipLimit > 0 ? `Scholarship seats used: ${p.scholarships} / ${p.scholarshipLimit}` : "Confirmed seats"} />
              ))}
              <Counter label="Revenue confirmed" value={counters.revenue.map((r) => formatMoney(r.currency, r.amount)).join(" · ") || "None yet"} />
              <Counter label="Pending reviews" value={String(counters.pending)} />
              <Counter label="Unsent messages" value={String(counters.unsent)} href="/admin/messages" />
            </ul>

            {queue.length === 0 ? <Panel className="mt-6">Nothing is waiting. Well done.</Panel> : null}
            <ul className="mt-6 grid gap-4 lg:grid-cols-2">
              {queue.map((item) => (
                <li key={item.application.id}>
                  <QueueCard item={item} now={now} />
                </li>
              ))}
            </ul>
          </>
        );
      }}
    </AdminPage>
  );
}

function Counter({ label, value, note, href }: { label: string; value: string; note?: string; href?: string }) {
  return (
    <li className="rounded-xl border border-line bg-surface p-4">
      <p className="text-sm text-ink-subtle">{href ? <Link href={href} className="underline underline-offset-2">{label}</Link> : label}</p>
      <p className="mt-1 text-lg font-semibold text-ink">{value}</p>
      {note ? <p className="text-xs text-ink-subtle">{note}</p> : null}
    </li>
  );
}

function QueueCard({ item: { application: a, program, latestProof }, now }: { item: QueueItem; now: Date }) {
  const extracted = latestProof?.extraction;
  return (
    <Link
      href={`/admin/applications/${a.id}`}
      prefetch={false}
      className="flex h-full gap-4 rounded-2xl border border-line bg-surface p-4 shadow-card transition-colors hover:border-brand"
    >
      {latestProof?.url && !latestProof.isPdf ? (
        // eslint-disable-next-line @next/next/no-img-element -- private file; the optimizer would cache it
        <img src={latestProof.url} alt="Payment screenshot" referrerPolicy="no-referrer" className="h-32 w-20 shrink-0 rounded-lg border border-line object-cover object-top" />
      ) : (
        <span className="grid h-32 w-20 shrink-0 place-items-center rounded-lg bg-surface-sunken text-xs text-ink-subtle">{latestProof?.isPdf ? "PDF" : "No file"}</span>
      )}
      <span className="min-w-0 flex-1 space-y-1.5">
        <span className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="truncate font-semibold text-ink">{a.full_name}</span>
          <span className="text-xs text-ink-subtle">waiting {formatWait(a.status_changed_at, now)}</span>
        </span>
        <span className="block text-sm text-ink-muted">
          {program} · {a.region} · {a.public_ref}
        </span>
        <span className="block text-sm font-medium text-ink">{statusLabel[a.status]}</span>
        {a.is_scholarship ? null : (
          <span className="block text-sm text-ink-muted">
            Expected {formatMoney(a.price_currency, Number(a.price_amount))}
            {extracted?.amount != null ? ` · read ${formatMoney(extracted.currency ?? "PKR", extracted.amount)}` : ""}
          </span>
        )}
        {latestProof ? <Flags view={latestProof} /> : null}
      </span>
    </Link>
  );
}
