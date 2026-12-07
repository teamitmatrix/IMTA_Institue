import type { ReactNode } from "react";
import * as actions from "@/lib/actions/admin-settings";
import { readSettings, type ProgramRow } from "@/lib/admin/queries";
import { lastDayInPakistan } from "@/lib/enrollment/display";
import { formatPakistanDateTime } from "@/lib/utils/pakistan-time";
import type { ProgramPrices } from "@/types/enrollment";
import { AdminPage, Panel } from "@/components/admin/shell";
import { SettingsForm } from "@/components/admin/settings-form";

export const metadata = { title: "Settings" };

const control = "mt-1 block w-full rounded-control border border-line-strong bg-surface px-3 py-2 text-sm font-normal text-ink";

function Input({ name, label, value, type = "text", hint, ...rest }: { name: string; label: string; value?: string | number | null; type?: string; hint?: string; required?: boolean; step?: string }) {
  return (
    <label className="block text-sm font-semibold text-ink">
      {label}
      <input name={name} type={type} defaultValue={value ?? ""} className={control} {...rest} />
      {hint ? <span className="text-xs font-normal text-ink-subtle">{hint}</span> : null}
    </label>
  );
}

function Area({ name, label, value, hint }: { name: string; label: string; value: string; hint?: string }) {
  return (
    <label className="block text-sm font-semibold text-ink">
      {label}
      <textarea name={name} defaultValue={value} rows={3} className={control} />
      {hint ? <span className="text-xs font-normal text-ink-subtle">{hint}</span> : null}
    </label>
  );
}

function Select({ name, label, options, value }: { name: string; label: string; options: [string, string][]; value?: string }) {
  return (
    <label className="block text-sm font-semibold text-ink">
      {label}
      <select name={name} defaultValue={value} className={control}>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

function Check({ name, label, checked }: { name: string; label: string; checked: boolean }) {
  return (
    <label className="flex items-center gap-2.5 text-sm font-semibold text-ink">
      <input name={name} type="checkbox" defaultChecked={checked} className="size-5 accent-brand" />
      {label}
    </label>
  );
}

const Grid = ({ children }: { children: ReactNode }) => <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>;
const Hidden = ({ name, value }: { name: string; value: string }) => <input type="hidden" name={name} value={value} />;

function Toggle({ kind, id, on, label }: { kind: string; id: string; on: boolean; label: string }) {
  return (
    <SettingsForm action={actions.toggle} submit={label} small>
      <Hidden name="kind" value={kind} />
      <Hidden name="key" value={id} />
      <Hidden name="on" value={String(on)} />
    </SettingsForm>
  );
}

function ProgramFields({ program: p }: { program: ProgramRow }) {
  const prices = p.prices as unknown as ProgramPrices;
  return (
    <>
      <Hidden name="id" value={p.id} />
      <Grid>
        <Input name="name" label="Name" value={p.name} required />
        <Input name="start_date" label="Start date" type="date" value={p.start_date} required />
        <Input name="end_date" label="End date" type="date" value={p.end_date} />
        <Input name="schedule_text" label="Schedule text" value={p.schedule_text} hint="e.g. Mon, Wed, Fri · 8–10 pm PKT" />
        <Input name="seat_limit" label="Seat limit" type="number" value={p.seat_limit} hint="Empty = no limit" />
        <Input name="scholarship_limit" label="Scholarship seats" type="number" value={p.scholarship_limit} />
        <Input name="early_until" label="Early bird until" type="date" value={p.early_bird_ends_at ? lastDayInPakistan(p.early_bird_ends_at) : ""} hint="Last day, Pakistan time" />
      </Grid>
      <Grid>
        <Input name="pk_regular" label="PKR regular" type="number" step="any" value={prices.PK.regular} required />
        <Input name="pk_early" label="PKR early bird" type="number" step="any" value={prices.PK.early} />
        <Input name="pk_group" label="PKR group" type="number" step="any" value={prices.PK.group} />
        <Input name="usd_regular" label="USD regular" type="number" step="any" value={prices.INTL.USD.regular} required />
        <Input name="usd_early" label="USD early bird" type="number" step="any" value={prices.INTL.USD.early} />
        <span className="hidden lg:block" />
        <Input name="sar_regular" label="SAR regular" type="number" step="any" value={prices.INTL.SAR?.regular} hint="Empty = Saudi Arabia pays USD" />
        <Input name="sar_early" label="SAR early bird" type="number" step="any" value={prices.INTL.SAR?.early} />
      </Grid>
      <Check name="is_open" label="Open for enrolment" checked={p.is_open} />
    </>
  );
}

function AccountFields({ account }: { account?: { id: string; method: string; account_title: string; account_number: string; bank_name: string | null; instructions: string | null; receiver_names: string[]; receiver_last4: string[]; is_active: boolean } }) {
  return (
    <>
      {account ? <Hidden name="id" value={account.id} /> : null}
      <Grid>
        <Select name="method" label="Method" value={account?.method} options={[["bank", "Bank"], ["jazzcash", "JazzCash"], ["easypaisa", "Easypaisa"]]} />
        <Input name="account_title" label="Account title" value={account?.account_title} required />
        <Input name="account_number" label="IBAN or number" value={account?.account_number} required />
        <Input name="bank_name" label="Bank name" value={account?.bank_name} />
        <Input name="receiver_names" label="Receiver names on receipts" value={account?.receiver_names.join(", ")} hint="Exactly as receipts show them, separated by commas" />
        <Input name="receiver_last4" label="Last 4 digits" value={account?.receiver_last4.join(", ")} />
      </Grid>
      <Input name="instructions" label="Extra instructions" value={account?.instructions} />
      <Check name="is_active" label="Show to students" checked={account?.is_active ?? true} />
    </>
  );
}

/** Admin only. Saving updates the public site at once; no deploy. */
export default function SettingsPage() {
  return (
    <AdminPage title="Settings" role="admin" description="Prices, dates, payment accounts, class links, sessions and staff. Changes go live at once.">
      {async () => {
        const s = await readSettings();
        const text = (key: string) => (typeof s.values.get(key) === "string" || typeof s.values.get(key) === "number" ? String(s.values.get(key)) : "");
        const list = (key: string, joiner = ", ") => (Array.isArray(s.values.get(key)) ? (s.values.get(key) as string[]).join(joiner) : "");
        const on = (key: string) => s.values.get(key) === true;
        const links = (s.values.get("program_links") ?? {}) as Record<string, { zoom?: string | null; community?: string | null } | undefined>;
        const programNames = new Map(s.programs.map((p) => [p.id, `${p.name} (cohort ${p.cohort})`]));

        return (
          <div className="space-y-6">
            {s.programs.map((p) => (
              <Panel key={p.id} title={`${programNames.get(p.id)}${p.is_current ? " · current" : ""}`}>
                <SettingsForm action={actions.saveProgram}>
                  <ProgramFields program={p} />
                </SettingsForm>
                {p.is_current ? null : (
                  <div className="mt-3">
                    <SettingsForm action={actions.makeCurrent} submit="Make current" small>
                      <Hidden name="id" value={p.id} />
                    </SettingsForm>
                  </div>
                )}
                {p.is_current ? (
                  <details className="mt-4">
                    <summary className="cursor-pointer text-sm font-semibold text-brand">Add the next cohort</summary>
                    <div className="mt-4">
                      <SettingsForm action={actions.addCohort} submit="Add cohort">
                        <ProgramFields program={p} />
                      </SettingsForm>
                    </div>
                  </details>
                ) : null}
              </Panel>
            ))}

            <Panel title="Payment accounts">
              <div className="space-y-8">
                {s.accounts.map((account) => (
                  <SettingsForm key={account.id} action={actions.saveAccount}>
                    <AccountFields account={account} />
                  </SettingsForm>
                ))}
                <details>
                  <summary className="cursor-pointer text-sm font-semibold text-brand">Add an account</summary>
                  <div className="mt-4">
                    <SettingsForm action={actions.saveAccount} submit="Add account">
                      <AccountFields />
                    </SettingsForm>
                  </div>
                </details>
              </div>
            </Panel>

            <Panel title="Class links and setup checklist">
              <SettingsForm action={actions.saveLinks}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input name="professionals_zoom" label="Professionals: Zoom link" type="url" value={links.professionals?.zoom} />
                  <Input name="professionals_community" label="Professionals: community link" type="url" value={links.professionals?.community} />
                  <Input name="students_zoom" label="Students: Zoom link" type="url" value={links.students?.zoom} />
                  <Input name="students_community" label="Students: community link" type="url" value={links.students?.community} />
                </div>
                <Area name="setup_checklist" label="Setup checklist" value={list("setup_checklist", "\n")} hint="One step per line" />
              </SettingsForm>
            </Panel>

            <Panel title="Sessions">
              <ul className="mb-6 divide-y divide-line text-sm">
                {s.sessions.map((session) => (
                  <li key={session.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <span>
                      <span className="font-semibold text-ink">
                        {session.type} {session.number}: {session.title}
                      </span>
                      <span className="block text-ink-subtle">
                        {programNames.get(session.program_id)} · {formatPakistanDateTime(session.starts_at)} · {session.duration_minutes} min
                      </span>
                    </span>
                    <Toggle kind="session" id={session.id} on={false} label="Delete" />
                  </li>
                ))}
              </ul>
              <SettingsForm action={actions.saveSession} submit="Add session">
                <Grid>
                  <Select name="program_id" label="Program" options={[...programNames]} />
                  <Select name="type" label="Type" options={[["class", "Class"], ["orientation", "Orientation"]]} />
                  <Input name="number" label="Number" type="number" required />
                  <Input name="title" label="Title" required />
                  <Input name="starts" label="Starts (Pakistan time)" type="datetime-local" required />
                  <Input name="duration_minutes" label="Minutes" type="number" value={120} required />
                </Grid>
              </SettingsForm>
            </Panel>

            <Panel title="Group and referral codes">
              <ul className="mb-6 divide-y divide-line text-sm">
                {s.codes.map((code) => (
                  <li key={code.code} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <span>
                      <span className="font-semibold text-ink">{code.code}</span>{" "}
                      <span className="text-ink-muted">
                        {code.kind}, {code.type}
                        {code.value ? ` ${code.value}${code.currency ? ` ${code.currency}` : "%"}` : ""}
                        {code.program_id ? `, ${programNames.get(code.program_id)}` : ", any program"}
                        {code.is_active ? "" : ", off"}
                      </span>
                    </span>
                    <Toggle kind="code" id={code.code} on={!code.is_active} label={code.is_active ? "Turn off" : "Turn on"} />
                  </li>
                ))}
              </ul>
              <SettingsForm action={actions.saveCode} submit="Add code">
                <Grid>
                  <Input name="code" label="Code" required />
                  <Select name="kind" label="Kind" options={[["group", "Group"], ["referral", "Referral"]]} />
                  <Select name="program_id" label="Program" options={[["", "Any"], ...programNames]} />
                  <Select name="type" label="Discount" options={[["group_price", "Group price"], ["percent", "Percent off"], ["amount", "Amount off"]]} />
                  <Input name="value" label="Value" type="number" step="any" hint="For percent or amount" />
                  <Select name="currency" label="Currency" options={[["", "–"], ["PKR", "PKR"], ["USD", "USD"], ["SAR", "SAR"]]} />
                  <Input name="max_uses" label="Maximum uses" type="number" />
                  <Input name="expires_on" label="Last day" type="date" />
                </Grid>
              </SettingsForm>
            </Panel>

            <Panel title="General">
              <SettingsForm action={actions.saveGeneral}>
                <Grid>
                  <Input name="payment_reminder_hours" label="Reminder after (hours)" type="number" value={text("payment_reminder_hours")} required />
                  <Input name="payment_expiry_hours" label="Expires after (hours)" type="number" value={text("payment_expiry_hours")} required />
                  <Input name="review_alert_hours" label="Review alert after (hours)" type="number" value={text("review_alert_hours")} required />
                  <Input name="student_email_suffixes" label="University email endings" value={list("student_email_suffixes")} required />
                  <Input name="notification_email" label="Admin alert email" type="email" value={text("notification_email")} />
                  <Input name="team_inquiry_email" label="Team-lead inbox" type="email" value={text("team_inquiry_email")} />
                  <Input name="admin_alert_numbers" label="Admin WhatsApp numbers" value={list("admin_alert_numbers")} hint="e.g. +923001234567, separated by commas" />
                </Grid>
                <div className="space-y-2">
                  <Check name="whatsapp_enabled" label="Send WhatsApp automatically (after Meta approves the templates)" checked={on("whatsapp_enabled")} />
                  <Check name="applications_open" label="Applications open" checked={on("applications_open")} />
                  <Check name="corporate_inquiries_open" label="Team requests open" checked={on("corporate_inquiries_open")} />
                </div>
              </SettingsForm>
            </Panel>

            <Panel title="Staff">
              <ul className="mb-6 divide-y divide-line text-sm">
                {s.staff.map((member) => (
                  <li key={member.email} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <span className="text-ink">
                      {member.email} · {member.role}
                      {member.is_active ? "" : " · removed"}
                    </span>
                    <Toggle kind="staff" id={member.email} on={!member.is_active} label={member.is_active ? "Remove" : "Add back"} />
                  </li>
                ))}
              </ul>
              <SettingsForm action={actions.saveStaff} submit="Add or change">
                <Grid>
                  <Input name="email" label="IMTA email" type="email" required />
                  <Select name="role" label="Role" options={[["coordinator", "Coordinator"], ["admin", "Admin"]]} />
                </Grid>
              </SettingsForm>
            </Panel>

            <Panel title="Recent changes">
              <ol className="space-y-3 text-sm">
                {s.log.map((entry) => (
                  <li key={entry.id}>
                    <span className="font-medium text-ink">{entry.action}</span>
                    <span className="block text-ink-subtle">
                      {entry.actor} · {formatPakistanDateTime(entry.at)}
                    </span>
                    {entry.detail ? <span className="block break-words text-ink-muted">{entry.detail}</span> : null}
                  </li>
                ))}
              </ol>
            </Panel>
          </div>
        );
      }}
    </AdminPage>
  );
}
