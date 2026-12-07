import Link from "next/link";
import * as actions from "@/lib/actions/admin-teachers";
import { canTake } from "@/lib/admin/dashboard-summary";
import { parseStudentFilters, readStudents, readTeachers } from "@/lib/admin/people";
import { readProgramRows } from "@/lib/admin/queries";
import { formatMoney } from "@/lib/enrollment/money";
import { formatPakistanDateTime } from "@/lib/utils/pakistan-time";
import { AdminPage, Panel } from "@/components/admin/shell";
import { SettingsForm } from "@/components/admin/settings-form";
import { buttonClasses } from "@/components/ui/button";

export const metadata = { title: "Students" };

const control = "h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-sm text-ink";

/** Enrolled students, what they paid, and their teacher. */
export default function StudentsPage({ searchParams }: PageProps<"/admin/students">) {
  return (
    <AdminPage title="Enrolled students" description="Students whose fee is confirmed, what they paid, and their teacher.">
      {async () => {
        const filters = parseStudentFilters(await searchParams);
        const [programs, teachers, students] = await Promise.all([readProgramRows(), readTeachers(), readStudents(filters)]);
        const programName = new Map(programs.map((p) => [p.id, `${p.name} (cohort ${p.cohort})`]));
        const teacherName = new Map(teachers.map((t) => [t.id, t.full_name]));
        const current = programs.filter((p) => p.is_current);

        return (
          <div className="space-y-6">
            <Panel>
              <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="text-xs font-semibold text-ink-subtle lg:col-span-2">
                  Name, email, phone or reference
                  <input name="search" type="search" defaultValue={filters.search ?? ""} maxLength={100} className={control} />
                </label>
                <label className="text-xs font-semibold text-ink-subtle">
                  Program
                  <select name="program" defaultValue={filters.program ?? ""} className={control}>
                    <option value="">All</option>
                    {[...programName].map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-semibold text-ink-subtle">
                  Teacher
                  <select name="teacher" defaultValue={filters.teacher ?? ""} className={control}>
                    <option value="">All</option>
                    <option value="none">No teacher yet</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.full_name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
                  <button type="submit" className={buttonClasses({ size: "sm" })}>
                    Show
                  </button>
                  <Link href="/admin/students" prefetch={false} className={buttonClasses({ size: "sm", variant: "outline" })}>
                    Clear
                  </Link>
                </div>
              </form>
            </Panel>

            {current.length > 0 ? (
              <Panel title="Assign teachers automatically">
                <p className="mb-4 max-w-2xl text-sm text-ink-muted">
                  Gives every enrolled student without a teacher the available teacher of that program with the most free room. Students who already have a teacher keep them.
                </p>
                <div className="flex flex-wrap gap-4">
                  {current.map((p) => (
                    <SettingsForm key={p.id} action={actions.autoAssign} submit={`Assign for ${p.name}`} small>
                      <input type="hidden" name="program_id" value={p.id} />
                    </SettingsForm>
                  ))}
                </div>
              </Panel>
            ) : null}

            <p className="text-sm text-ink-muted">
              {students.length} {students.length === 1 ? "student" : "students"}
            </p>
            {students.length === 0 ? <Panel>No enrolled students match.</Panel> : null}
            <ul className="grid gap-4 lg:grid-cols-2">
              {students.map(({ application: a, teacherId, assignedAt }) => {
                const options = teachers.filter((t) => t.id === teacherId || canTake(t, a.program_id));
                return (
                  <li key={a.id}>
                    <Panel className="h-full text-sm">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                        <Link href={`/admin/applications/${a.id}`} prefetch={false} className="text-base font-semibold text-ink underline-offset-2 hover:underline">
                          {a.full_name}
                        </Link>
                        <span className="text-ink-subtle">{a.public_ref}</span>
                      </div>
                      <p className="mt-1 text-ink-muted">
                        {programName.get(a.program_id)} · {a.country_code}
                      </p>
                      <p className="text-ink-muted">
                        {a.is_scholarship ? "Scholarship" : `${formatMoney(a.price_currency, Number(a.price_amount))} by ${a.payment_method}`}
                        {a.confirmed_at ? ` · enrolled ${formatPakistanDateTime(a.confirmed_at)}` : ""}
                      </p>
                      <p className="break-words text-ink-muted">
                        {a.email} · {a.whatsapp_e164}
                      </p>
                      <div className="mt-3 border-t border-line pt-3">
                        <p className="mb-2 font-semibold text-ink">
                          Teacher: {teacherId ? teacherName.get(teacherId) : <span className="text-danger">not assigned</span>}
                          {assignedAt ? <span className="font-normal text-ink-subtle"> · since {formatPakistanDateTime(assignedAt)}</span> : null}
                        </p>
                        <SettingsForm action={actions.assignTeacher} submit="Save teacher" small>
                          <input type="hidden" name="application_id" value={a.id} />
                          <label className="sr-only" htmlFor={`teacher-${a.id}`}>
                            Teacher for {a.full_name}
                          </label>
                          <select id={`teacher-${a.id}`} name="teacher_id" defaultValue={teacherId ?? ""} className="h-9 max-w-full rounded-control border border-line-strong bg-surface px-2 text-sm text-ink">
                            <option value="">No teacher</option>
                            {options.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.full_name} ({t.students}
                                {t.max_students ? ` / ${t.max_students}` : ""} students)
                              </option>
                            ))}
                          </select>
                        </SettingsForm>
                        {options.length === 0 ? <p className="mt-2 text-xs text-ink-subtle">No available teacher teaches this program. Add one on the Teachers page.</p> : null}
                      </div>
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
