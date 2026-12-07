import Link from "next/link";
import * as actions from "@/lib/actions/admin-teachers";
import { readTeachers, type Teacher } from "@/lib/admin/people";
import { readProgramRows, type ProgramRow } from "@/lib/admin/queries";
import { AdminPage, Facts, Panel } from "@/components/admin/shell";
import { SettingsForm } from "@/components/admin/settings-form";

export const metadata = { title: "Teachers" };

const control = "mt-1 block w-full rounded-control border border-line-strong bg-surface px-3 py-2 text-sm font-normal text-ink";

function Input({ name, label, value, type = "text", hint, required }: { name: string; label: string; value?: string | number | null; type?: string; hint?: string; required?: boolean }) {
  return (
    <label className="block text-sm font-semibold text-ink">
      {label}
      <input name={name} type={type} defaultValue={value ?? ""} required={required} className={control} />
      {hint ? <span className="text-xs font-normal text-ink-subtle">{hint}</span> : null}
    </label>
  );
}

function TeacherFields({ teacher, programs, teaches = [] }: { teacher?: Teacher; programs: ProgramRow[]; teaches?: string[] }) {
  return (
    <>
      {teacher ? <input type="hidden" name="id" value={teacher.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Input name="full_name" label="Name" value={teacher?.full_name} required />
        <Input name="email" label="Email" type="email" value={teacher?.email} />
        <Input name="whatsapp_e164" label="WhatsApp" value={teacher?.whatsapp_e164} hint="With country code, e.g. +923001234567" />
        <Input name="max_students" label="Most students at once" type="number" value={teacher?.max_students} hint="Empty = no limit" />
        <Input name="expertise" label="Teaches" value={teacher?.expertise} hint="e.g. Prompt engineering, automation" />
        <Input name="availability" label="Available times" value={teacher?.availability} hint="e.g. Mon, Wed 8–10 pm PKT" />
      </div>
      <fieldset>
        <legend className="text-sm font-semibold text-ink">Programs they can teach</legend>
        <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2">
          {programs.map((p) => (
            <label key={p.id} className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" name="program_ids" value={p.id} defaultChecked={teaches.includes(p.id)} className="size-5 accent-brand" />
              {p.name} (cohort {p.cohort})
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block text-sm font-semibold text-ink">
        Notes
        <textarea name="notes" defaultValue={teacher?.notes ?? ""} rows={2} className={control} />
      </label>
      <label className="flex items-center gap-2.5 text-sm font-semibold text-ink">
        <input name="is_available" type="checkbox" defaultChecked={teacher?.is_available ?? true} className="size-5 accent-brand" />
        Available for new students
      </label>
    </>
  );
}

function Switch({ id, field, on, label }: { id: string; field: "is_available" | "is_active"; on: boolean; label: string }) {
  return (
    <SettingsForm action={actions.switchTeacher} submit={label} small>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="field" value={field} />
      <input type="hidden" name="on" value={String(on)} />
    </SettingsForm>
  );
}

/** Coordinators see the list; only an Admin adds or changes teachers. */
export default function TeachersPage() {
  return (
    <AdminPage title="Teachers" description="Who teaches which program, when they are free, and how many students they have.">
      {async (staff) => {
        const [teachers, programs] = await Promise.all([readTeachers(), readProgramRows()]);
        const programName = new Map(programs.map((p) => [p.id, `${p.name} (${p.cohort})`]));
        const isAdmin = staff.role === "admin";
        return (
          <div className="space-y-6">
            {isAdmin ? (
              <Panel>
                <details>
                  <summary className="cursor-pointer font-semibold text-brand">Add a teacher</summary>
                  <div className="mt-4">
                    <SettingsForm action={actions.saveTeacher} submit="Add teacher">
                      <TeacherFields programs={programs} />
                    </SettingsForm>
                  </div>
                </details>
              </Panel>
            ) : null}

            {teachers.length === 0 ? <Panel>No teachers yet.{isAdmin ? " Add the first one above." : " An Admin can add them."}</Panel> : null}
            <ul className="grid gap-4 lg:grid-cols-2">
              {teachers.map((t) => {
                const full = t.max_students !== null && t.students >= t.max_students;
                const state = !t.is_active ? "Archived" : !t.is_available ? "Not available" : full ? "Full" : "Available";
                return (
                  <li key={t.id}>
                    <Panel className={`h-full ${t.is_active ? "" : "opacity-70"}`}>
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-lg font-semibold text-ink">{t.full_name}</h2>
                        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${state === "Available" ? "bg-success-soft text-success" : "bg-surface-sunken text-ink-muted"}`}>{state}</span>
                      </div>
                      <Facts
                        rows={[
                          [
                            "Students",
                            <Link key="s" href={`/admin/students?teacher=${t.id}`} prefetch={false} className="underline underline-offset-2">
                              {t.students}
                              {t.max_students ? ` of ${t.max_students}` : ""}
                            </Link>,
                          ],
                          ["Programs", t.programIds.map((id) => programName.get(id)).join(", ")],
                          ["Teaches", t.expertise],
                          ["Available times", t.availability],
                          ["Email", t.email],
                          ["WhatsApp", t.whatsapp_e164],
                          ["Notes", t.notes],
                        ]}
                      />
                      {isAdmin ? (
                        <div className="mt-4 space-y-4">
                          <div className="flex flex-wrap gap-2">
                            {t.is_active ? <Switch id={t.id} field="is_available" on={!t.is_available} label={t.is_available ? "Mark not available" : "Mark available"} /> : null}
                            <Switch id={t.id} field="is_active" on={!t.is_active} label={t.is_active ? "Archive" : "Bring back"} />
                          </div>
                          <details>
                            <summary className="cursor-pointer text-sm font-semibold text-brand">Edit</summary>
                            <div className="mt-4">
                              <SettingsForm action={actions.saveTeacher}>
                                <TeacherFields teacher={t} programs={programs} teaches={t.programIds} />
                              </SettingsForm>
                            </div>
                          </details>
                        </div>
                      ) : null}
                    </Panel>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      }}
    </AdminPage>
  );
}
