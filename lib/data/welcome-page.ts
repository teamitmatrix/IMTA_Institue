import "server-only";
import { isSupabaseAdminConfigured } from "@/lib/env/server";
import { createAdminClient } from "@/lib/supabase/admin";

export interface WelcomePageData {
  name: string;
  program: { name: string; startDate: string; scheduleText: string | null };
  zoom: string | null;
  community: string | null;
  checklist: string[];
  sessions: { id: string; type: "orientation" | "class"; number: number; title: string; startsAt: string; durationMinutes: number; recordingUrl: string | null; isOver: boolean }[];
}

const httpsUrl = (value: unknown) => (typeof value === "string" && value.startsWith("https://") ? value : null);

/** The student page. null unless the token belongs to a confirmed student. */
export async function readWelcomePage(token: string): Promise<WelcomePageData | null> {
  if (!/^[0-9a-f]{64}$/.test(token) || !isSupabaseAdminConfigured()) return null;
  const admin = createAdminClient();
  const { data: app, error } = await admin.from("applications").select("full_name, program_id, status").eq("welcome_token", token).maybeSingle();
  if (error) throw new Error(`welcome page read failed: ${error.code}`);
  if (app?.status !== "confirmed") return null;

  const [program, sessions, settings] = await Promise.all([
    admin.from("programs").select("slug, name, start_date, schedule_text").eq("id", app.program_id).single(),
    admin.from("sessions").select("*").eq("program_id", app.program_id).order("starts_at"),
    admin.from("site_settings").select("key, value").in("key", ["program_links", "setup_checklist"]),
  ]);
  if (program.error || sessions.error || settings.error) throw new Error("welcome page details could not be read");

  const values = new Map(settings.data.map((row) => [row.key, row.value]));
  const links = (values.get("program_links") as Record<string, { zoom?: unknown; community?: unknown } | undefined> | null)?.[program.data.slug];
  const checklist = values.get("setup_checklist");
  return {
    name: app.full_name,
    program: { name: program.data.name, startDate: program.data.start_date, scheduleText: program.data.schedule_text },
    zoom: httpsUrl(links?.zoom),
    community: httpsUrl(links?.community),
    checklist: Array.isArray(checklist) ? checklist.filter((item): item is string => typeof item === "string") : [],
    sessions: sessions.data.map((s) => ({
      id: s.id,
      type: s.type,
      number: s.number,
      title: s.title,
      startsAt: s.starts_at,
      durationMinutes: s.duration_minutes,
      recordingUrl: httpsUrl(s.recording_url),
      isOver: Date.parse(s.starts_at) + s.duration_minutes * 60_000 < Date.now(),
    })),
  };
}
