export interface CalendarEvent {
  id: string;
  title: string;
  startsAt: string;
  durationMinutes: number;
  description?: string;
  url?: string | null;
}

const stamp = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, "");
const escape = (text: string) => text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Lines longer than 75 bytes must be folded (RFC 5545). */
function fold(line: string): string {
  const parts: string[] = [];
  let part = "";
  for (const char of line) {
    if (Buffer.byteLength(part + char) > (parts.length === 0 ? 75 : 74)) {
      parts.push(part);
      part = "";
    }
    part += char;
  }
  return [...parts, part].join("\r\n ");
}

/** An iCalendar file with every session. */
export function buildCalendar(name: string, events: CalendarEvent[], now = new Date()): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//IMTA AI Institute//Classes//EN", `X-WR-CALNAME:${escape(name)}`];
  for (const event of events) {
    const start = new Date(event.startsAt);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${event.id}@institute.imta.io`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART:${stamp(start)}`,
      `DTEND:${stamp(new Date(start.getTime() + event.durationMinutes * 60_000))}`,
      `SUMMARY:${escape(event.title)}`,
      ...(event.description ? [`DESCRIPTION:${escape(event.description)}`] : []),
      ...(event.url ? [`URL:${event.url}`, `LOCATION:${escape(event.url)}`] : []),
      "END:VEVENT",
    );
  }
  return [...lines, "END:VCALENDAR", ""].map(fold).join("\r\n");
}
