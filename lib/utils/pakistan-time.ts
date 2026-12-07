/** Dates for staff and students, in Pakistan time (UTC+5, no DST). */
const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Karachi", ...options });
const dayFormat = part({ weekday: "short", day: "numeric", month: "short", year: "numeric" });
const timeFormat = part({ hour: "numeric", minute: "2-digit", hour12: true });

/** "8:00 pm PKT" */
export function formatPakistanTime(iso: string): string {
  return `${timeFormat.format(new Date(iso)).toLowerCase()} PKT`;
}

/** "Mon, 11 Jan 2027, 8:00 pm PKT" */
export function formatPakistanDateTime(iso: string): string {
  return `${dayFormat.format(new Date(iso))}, ${formatPakistanTime(iso)}`;
}

/** "3 h 20 min", "2 d 4 h" */
export function formatWait(sinceIso: string, now: Date): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - Date.parse(sinceIso)) / 60_000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  if (days > 0) return `${days} d ${hours} h`;
  return hours > 0 ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}
