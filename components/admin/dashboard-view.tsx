import type { ReactNode } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, Banknote, Building2, CalendarClock, Clock, GraduationCap, Inbox, UserRoundX, Users, type LucideIcon } from "lucide-react";
import type { readDashboard } from "@/lib/admin/people";
import { type Money, type Stage } from "@/lib/admin/dashboard-summary";
import { formatMoney } from "@/lib/enrollment/money";
import { formatPakistanDateTime, formatWait } from "@/lib/utils/pakistan-time";
import { Panel } from "@/components/admin/shell";
import { StatusChip, stageLook } from "@/components/admin/status-chip";
import { IconTile } from "@/components/ui/icon-tile";
import { cn } from "@/lib/utils/cn";

export type DashboardData = Awaited<ReturnType<typeof readDashboard>>;

const money = (totals: Money) => totals.map((t) => formatMoney(t.currency, t.amount)).join(" · ") || "–";
const moneyLines = (totals: Money) => totals.map((t) => formatMoney(t.currency, t.amount));
/** Fee journey, in order. */
const stages: Stage[] = ["enrolled", "paid", "inReview", "awaitingPayment", "scholarship", "waitlisted", "closed"];
const link = "inline-flex items-center gap-1 text-sm font-semibold text-brand hover:text-brand-hover";

/** The dashboard's content, from data read on the server. */
export function DashboardView({ d, now }: { d: DashboardData; now: Date }) {
  const pendingCount = d.counts.awaitingPayment + d.counts.inReview;
  const attention = [
    {
      count: d.counts.inReview + d.counts.scholarship,
      label: "payments or scholarships to review",
      href: "/admin",
      icon: Inbox,
    },
    {
      count: d.teachers.unassigned,
      label: "enrolled students without a teacher",
      href: "/admin/students?teacher=none",
      icon: UserRoundX,
    },
    {
      count: d.counts.awaitingPayment,
      label: "students who haven't paid yet",
      href: "#pending",
      icon: Clock,
    },
  ].filter((item) => item.count > 0);

  return (
    <div className="space-y-6">
      {/* Headline numbers */}
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          icon={GraduationCap}
          label="Enrolled students"
          value={String(d.counts.enrolled)}
          note={`${d.totalApplications} applications in total`}
          href="/admin/students"
        />
        <Stat icon={Banknote} label="Fees received" value={moneyLines(d.received)} note={`${d.counts.enrolled + d.counts.paid} students paid`} />
        <Stat
          icon={Clock}
          label="Fees pending"
          value={moneyLines(d.pending)}
          note={`${d.counts.awaitingPayment} not paid · ${d.counts.inReview} in review`}
          href="#pending"
          warn={pendingCount > 0}
        />
        <Stat
          icon={Users}
          label="Teachers free"
          value={`${d.teachers.available} of ${d.teachers.active}`}
          note={d.teachers.unassigned ? `${d.teachers.unassigned} students need a teacher` : "Every student has a teacher"}
          href="/admin/teachers"
        />
      </ul>

      <div className="grid gap-6 xl:grid-cols-3">
        {/* Where every application stands on fees */}
        <Panel title="Fee status" description="Every application, by where it stands on payment." className="xl:col-span-2">
          <ul className="space-y-3">
            {stages.map((stage) => {
              const count = d.counts[stage];
              const share = d.totalApplications ? count / d.totalApplications : 0;
              const { label } = stageLook(stage);
              return (
                <li key={stage} className="grid grid-cols-[minmax(0,11rem)_1fr_auto] items-center gap-3 text-sm">
                  <StatusChip stage={stage} className="justify-self-start" />
                  <span className="h-2.5 rounded-full bg-surface-sunken" title={`${label}: ${count}`}>
                    <span
                      className="block h-full rounded-full bg-brand"
                      style={{
                        width: count ? `max(${(share * 100).toFixed(1)}%, 0.5rem)` : 0,
                      }}
                    />
                  </span>
                  <span className="w-16 text-right tabular-nums">
                    <span className="font-semibold text-ink">{count}</span>
                    <span className="text-ink-subtle"> · {Math.round(share * 100)}%</span>
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="mt-5 grid gap-3 border-t border-line pt-4 text-sm sm:grid-cols-2">
            <p>
              <span className="block text-ink-subtle">Received (paid and enrolled)</span>
              <span className="font-semibold text-ink">{money(d.received)}</span>
            </p>
            <p>
              <span className="block text-ink-subtle">Pending (not paid or in review)</span>
              <span className="font-semibold text-ink">{money(d.pending)}</span>
            </p>
          </div>
        </Panel>

        {/* What to do next */}
        <Panel title="Needs your attention">
          {attention.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-success">
              <span aria-hidden>✓</span> Nothing is waiting. Well done.
            </p>
          ) : (
            <ul className="space-y-2">
              {attention.map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    prefetch={false}
                    className="flex items-center gap-3 rounded-control border border-line p-3 transition-colors hover:border-brand hover:bg-brand-soft/40"
                  >
                    <IconTile icon={item.icon} size="sm" />
                    <span className="flex-1 text-sm text-ink">
                      <span className="text-base font-semibold">{item.count}</span> {item.label}
                    </span>
                    <ArrowRight aria-hidden className="size-4 text-ink-subtle" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-5 space-y-3 border-t border-line pt-4 text-sm">
            <p className="flex items-center gap-2 text-ink-muted">
              <Building2 aria-hidden className="size-4" />
              <Link href="/admin/team" prefetch={false} className="hover:text-brand">
                <span className="font-semibold text-ink">{d.newLeads}</span> company training {d.newLeads === 1 ? "request" : "requests"} in 30 days
              </Link>
            </p>
            <div>
              <p className="flex items-center gap-2 font-semibold text-ink">
                <CalendarClock aria-hidden className="size-4" /> Next classes
              </p>
              {d.upcomingSessions.length === 0 ? (
                <p className="mt-1 text-ink-subtle">None scheduled. Add them in Settings.</p>
              ) : (
                <ul className="mt-1 space-y-1">
                  {d.upcomingSessions.map((s) => (
                    <li key={s.id} className="text-ink-muted">
                      <span className="text-ink">{s.title}</span> · {d.programNames.get(s.program_id)} · {formatPakistanDateTime(s.starts_at)}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </Panel>
      </div>

      {/* Per program */}
      <Panel title="Programs" description="Seats, fee status and money per cohort.">
        {d.programs.length === 0 ? (
          <p className="text-sm text-ink-muted">No programs yet. Add them in Settings.</p>
        ) : (
          <div className="-mx-5 overflow-x-auto px-5 sm:-mx-6 sm:px-6">
            <table className="w-full min-w-[52rem] text-left text-sm">
              <caption className="sr-only">Applications per program by fee status</caption>
              <thead className="text-xs uppercase tracking-wider text-ink-subtle">
                <tr className="border-b border-line">
                  <th scope="col" className="py-2.5 pr-4 font-semibold">
                    Program
                  </th>
                  <th scope="col" className="py-2.5 pr-4 font-semibold">
                    Seats taken
                  </th>
                  <th scope="col" className="py-2.5 pr-4 text-right font-semibold">
                    Enrolled
                  </th>
                  <th scope="col" className="py-2.5 pr-4 text-right font-semibold">
                    In review
                  </th>
                  <th scope="col" className="py-2.5 pr-4 text-right font-semibold">
                    Not paid
                  </th>
                  <th scope="col" className="py-2.5 pr-4 text-right font-semibold">
                    Waitlist
                  </th>
                  <th scope="col" className="py-2.5 pr-4 font-semibold">
                    Received
                  </th>
                  <th scope="col" className="py-2.5 font-semibold">
                    Pending
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {d.programs.map((p) => {
                  const taken = p.counts.enrolled + p.counts.paid;
                  return (
                    <tr key={p.id} className="hover:bg-surface-muted">
                      <th scope="row" className="py-3 pr-4 font-semibold text-ink">
                        <Link href={`/admin/applications?program=${p.id}`} prefetch={false} className="hover:text-brand">
                          {p.name}
                        </Link>
                        <span className="block text-xs font-normal text-ink-subtle">
                          Cohort {p.cohort}
                          {p.isCurrent ? " · current" : ""}
                        </span>
                      </th>
                      <td className="py-3 pr-4">
                        {p.seatLimit ? (
                          <span className="flex items-center gap-2">
                            <span className="h-2 w-20 rounded-full bg-surface-sunken">
                              <span
                                className="block h-full rounded-full bg-brand"
                                style={{
                                  width: `${Math.min(100, (taken / p.seatLimit) * 100)}%`,
                                }}
                              />
                            </span>
                            <span className="tabular-nums text-ink-muted">
                              {taken} / {p.seatLimit}
                            </span>
                          </span>
                        ) : (
                          <span className="text-ink-muted">{taken} · no limit</span>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-right tabular-nums text-ink">{p.counts.enrolled}</td>
                      <td className="py-3 pr-4 text-right tabular-nums text-ink">{p.counts.inReview}</td>
                      <td className="py-3 pr-4 text-right tabular-nums text-ink">{p.counts.awaitingPayment}</td>
                      <td className="py-3 pr-4 text-right tabular-nums text-ink">{p.counts.waitlisted}</td>
                      <td className="py-3 pr-4 text-ink">{money(p.received)}</td>
                      <td className="py-3 text-ink">{money(p.pending)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel
          id="pending"
          title="Fees pending"
          description="Applied but not paid, or paid and waiting for review. Oldest first."
          action={
            d.pendingFees.length === 50 ? (
              <Link href="/admin/applications?status=submitted" prefetch={false} className={link}>
                See all <ArrowRight aria-hidden className="size-4" />
              </Link>
            ) : undefined
          }
        >
          {d.pendingFees.length === 0 ? <Empty>Nobody owes a fee right now.</Empty> : null}
          <ul className="divide-y divide-line">
            {d.pendingFees.map(({ application: a, expiresAt }) => (
              <Row
                key={a.id}
                href={`/admin/applications/${a.id}`}
                name={a.full_name}
                detail={`${d.programNames.get(a.program_id)} · ${a.public_ref}`}
                amount={formatMoney(a.price_currency, Number(a.price_amount))}
                chip={<StatusChip status={a.status} />}
                note={
                  a.status === "submitted"
                    ? expiresAt && Date.parse(expiresAt) > now.getTime()
                      ? `Expires ${formatPakistanDateTime(expiresAt)}`
                      : "Expiring now"
                    : `Waiting ${formatWait(a.status_changed_at, now)}`
                }
              />
            ))}
          </ul>
        </Panel>

        <Panel title="Latest payments" description="The newest students whose fee is confirmed.">
          {d.recentPayments.length === 0 ? <Empty>No payments yet.</Empty> : null}
          <ul className="divide-y divide-line">
            {d.recentPayments.map((a) => (
              <Row
                key={a.id}
                href={`/admin/applications/${a.id}`}
                name={a.full_name}
                detail={d.programNames.get(a.program_id) ?? ""}
                amount={formatMoney(a.price_currency, Number(a.price_amount))}
                chip={<StatusChip stage="enrolled" />}
                note={`${a.payment_method}${a.confirmed_at ? ` · ${formatPakistanDateTime(a.confirmed_at)}` : ""}`}
              />
            ))}
          </ul>
        </Panel>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel
          title="Students and their teachers"
          description="The newest enrolled students."
          action={
            <Link href="/admin/students" prefetch={false} className={link}>
              All students <ArrowRight aria-hidden className="size-4" />
            </Link>
          }
        >
          {d.latestStudents.length === 0 ? <Empty>No enrolled students yet.</Empty> : null}
          <ul className="divide-y divide-line">
            {d.latestStudents.map(({ application: a, teacher }) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
                <span className="min-w-0">
                  <Link href={`/admin/applications/${a.id}`} prefetch={false} className="font-semibold text-ink hover:text-brand">
                    {a.full_name}
                  </Link>
                  <span className="block text-sm text-ink-subtle">{d.programNames.get(a.program_id)}</span>
                </span>
                {teacher ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-ink">
                    <Users aria-hidden className="size-3.5" /> {teacher}
                  </span>
                ) : (
                  <Link
                    href={`/admin/students?teacher=none`}
                    prefetch={false}
                    className="inline-flex items-center gap-1.5 rounded-full bg-warning-soft px-2.5 py-1 text-xs font-semibold text-warning"
                  >
                    <AlertCircle aria-hidden className="size-3.5" /> No teacher yet
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </Panel>

        <Panel
          title="Teacher workload"
          description="Students each active teacher has now."
          action={
            <Link href="/admin/teachers" prefetch={false} className={link}>
              Manage teachers <ArrowRight aria-hidden className="size-4" />
            </Link>
          }
        >
          {d.workload.length === 0 ? <Empty>No teachers yet. Add them on the Teachers page.</Empty> : null}
          <ul className="space-y-4">
            {d.workload.map((t) => {
              const full = t.max_students !== null && t.students >= t.max_students;
              const state = !t.is_available ? "Not available" : full ? "Full" : "Available";
              return (
                <li key={t.id} className="text-sm">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <Link href={`/admin/students?teacher=${t.id}`} prefetch={false} className="font-semibold text-ink hover:text-brand">
                      {t.full_name}
                    </Link>
                    <span className="text-ink-muted">
                      <span className="font-semibold tabular-nums text-ink">{t.students}</span>
                      {t.max_students ? ` of ${t.max_students}` : ""} students ·{" "}
                      <span className={state === "Available" ? "text-success" : "text-ink-subtle"}>{state}</span>
                    </span>
                  </div>
                  {t.max_students ? (
                    <span className="mt-1.5 block h-2 rounded-full bg-surface-sunken">
                      <span
                        className={cn("block h-full rounded-full", full ? "bg-ink-subtle" : "bg-brand")}
                        style={{
                          width: `${Math.min(100, (t.students / t.max_students) * 100)}%`,
                        }}
                      />
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
  note,
  href,
  warn = false,
}: {
  icon: LucideIcon;
  label: string;
  /** Several values (one per currency) stack, each on its own line. */
  value: string | string[];
  note?: string;
  href?: string;
  warn?: boolean;
}) {
  const lines = Array.isArray(value) ? (value.length ? value : ["–"]) : [value];
  const body = (
    <>
      <span className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-ink-muted">{label}</span>
        <IconTile icon={icon} size="sm" />
      </span>
      <span className={cn("mt-3 block font-semibold tracking-tight tabular-nums", warn ? "text-warning" : "text-ink")}>
        {lines.map((line, i) => (
          <span key={line} className={cn("block", i === 0 ? "text-2xl" : "text-base")}>
            {line}
          </span>
        ))}
      </span>
      {note ? <span className="mt-1 block text-xs text-ink-subtle">{note}</span> : null}
    </>
  );
  const box = "block h-full rounded-card border border-line bg-surface p-5 shadow-card";
  return (
    <li>
      {href ? (
        <Link href={href} prefetch={false} className={cn(box, "transition-colors hover:border-brand")}>
          {body}
        </Link>
      ) : (
        <div className={box}>{body}</div>
      )}
    </li>
  );
}

function Row({ href, name, detail, amount, chip, note }: { href: string; name: string; detail: string; amount: string; chip: ReactNode; note: string }) {
  return (
    <li>
      <Link
        href={href}
        prefetch={false}
        className="-mx-2 flex items-start justify-between gap-4 rounded-control px-2 py-3 hover:bg-surface-muted"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-ink">{name}</span>
          <span className="block text-sm text-ink-subtle">{detail}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1 text-right">
          <span className="font-semibold tabular-nums text-ink">{amount}</span>
          {chip}
          <span className="text-xs text-ink-subtle">{note}</span>
        </span>
      </Link>
    </li>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-control bg-surface-muted px-4 py-6 text-center text-sm text-ink-muted">{children}</p>;
}
