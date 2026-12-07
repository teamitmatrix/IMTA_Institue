import { readWelcomePage } from "@/lib/data/welcome-page";
import { buildCalendar } from "@/lib/utils/ics";

/** All sessions as a calendar file, for the student who holds the link. */
export async function GET(_: Request, { params }: RouteContext<"/welcome/[token]/calendar.ics">): Promise<Response> {
  const data = await readWelcomePage((await params).token);
  if (!data) return new Response("Not found", { status: 404 });
  const calendar = buildCalendar(
    data.program.name,
    data.sessions.map((s) => ({
      id: s.id,
      title: `${data.program.name}: ${s.type === "orientation" ? "Orientation" : "Session"} ${s.number}, ${s.title}`,
      startsAt: s.startsAt,
      durationMinutes: s.durationMinutes,
      url: data.zoom,
    })),
  );
  return new Response(calendar, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="imta-classes.ics"',
      "Cache-Control": "private, no-store",
    },
  });
}
