import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyStudent } from "@/lib/notifications/student";
import { formatPakistanTime } from "@/lib/utils/pakistan-time";

/**
 * Reminds confirmed students about an hour before a session. The job runs
 * hourly, so it takes sessions starting 30 to 90 minutes from now; the message
 * log keeps it to one reminder per student and session.
 */
export async function remindClasses(now: Date): Promise<number> {
  const admin = createAdminClient();
  const at = (minutes: number) => new Date(now.getTime() + minutes * 60_000).toISOString();
  const { data: sessions, error } = await admin.from("sessions").select("*").gt("starts_at", at(30)).lte("starts_at", at(90));
  if (error) throw new Error(error.message);

  let reminded = 0;
  for (const session of sessions) {
    for (let from = 0; ; from += 500) {
      const { data: students, error: studentsError } = await admin
        .from("applications")
        .select("id")
        .eq("program_id", session.program_id)
        .eq("status", "confirmed")
        .order("id")
        .range(from, from + 499);
      if (studentsError) throw new Error(studentsError.message);
      // In small groups: quick enough for a class, gentle on the providers.
      for (let i = 0; i < students.length; i += 10) {
        await Promise.all(
          students.slice(i, i + 10).map(({ id }) =>
            notifyStudent(id, "class_reminder", {
              once: session.id,
              extra: {
                session_number: String(session.number),
                session_title: session.title,
                time: formatPakistanTime(session.starts_at),
              },
            }),
          ),
        );
      }
      reminded += students.length;
      if (students.length < 500) break;
    }
  }
  return reminded;
}
