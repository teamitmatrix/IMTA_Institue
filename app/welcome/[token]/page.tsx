import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { CalendarPlus, Users, Video } from "lucide-react";
import { site } from "@/data/site";
import { readWelcomePage, type WelcomePageData } from "@/lib/data/welcome-page";
import { formatCohortDate } from "@/lib/utils/enrollment-format";
import { formatPakistanDateTime } from "@/lib/utils/pakistan-time";
import { buttonClasses } from "@/components/ui/button";
import { CheckList } from "@/components/ui/check-list";
import { Container } from "@/components/ui/container";

export const metadata: Metadata = { title: "Welcome", robots: { index: false, follow: false } };

/** A confirmed student's page. One link, so class links can change without new messages. */
export default function WelcomePage({ params }: PageProps<"/welcome/[token]">) {
  return (
    <Container className="py-14 sm:py-20">
      <div className="mx-auto max-w-2xl">
        <Suspense fallback={<p className="text-ink-muted">Loading your course…</p>}>
          <Welcome params={params} />
        </Suspense>
      </div>
    </Container>
  );
}

async function Welcome({ params }: { params: Promise<{ token: string }> }) {
  await connection();
  const { token } = await params;
  const data = await readWelcomePage(token);
  if (!data) notFound();
  const orientations = data.sessions.filter((s) => s.type === "orientation");
  const classes = data.sessions.filter((s) => s.type === "class");

  return (
    <>
      <p className="text-sm font-semibold uppercase tracking-widest text-brand">{data.program.name}</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">Welcome, {data.name}</h1>
      <p className="mt-4 text-lg leading-relaxed text-ink-muted">
        Your seat is confirmed. Classes start {formatCohortDate(data.program.startDate)}
        {data.program.scheduleText ? `, ${data.program.scheduleText}` : ""}.
      </p>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        {data.zoom ? (
          <a href={data.zoom} target="_blank" rel="noopener noreferrer" className={buttonClasses({ size: "lg" })}>
            <Video aria-hidden className="size-4" />
            Join on Zoom
          </a>
        ) : null}
        {data.sessions.length > 0 ? (
          <a href={`/welcome/${token}/calendar.ics`} className={buttonClasses({ variant: "outline", size: "lg" })}>
            <CalendarPlus aria-hidden className="size-4" />
            Add all sessions to calendar
          </a>
        ) : null}
        {data.community ? (
          <a href={data.community} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: "outline", size: "lg" })}>
            <Users aria-hidden className="size-4" />
            Join the community
          </a>
        ) : null}
      </div>
      {data.zoom ? null : <p className="mt-4 text-ink-muted">Your Zoom link will appear here before the first session.</p>}

      {data.checklist.length > 0 ? (
        <section aria-labelledby="checklist-title" className="mt-10 rounded-2xl border border-line bg-surface-muted p-6">
          <h2 id="checklist-title" className="text-xl font-semibold text-ink">
            Before the first class
          </h2>
          <CheckList items={data.checklist} className="mt-4" />
        </section>
      ) : null}

      <Schedule title="Orientation" sessions={orientations} empty={null} />
      <Schedule title="Classes" sessions={classes} empty="The class schedule will appear here soon." />

      <p className="mt-10 text-sm text-ink-muted">
        Keep this link private. Questions? Email{" "}
        <a href={`mailto:${site.contactEmail}`} className="font-semibold text-brand underline underline-offset-4">
          {site.contactEmail}
        </a>
        .
      </p>
    </>
  );
}

function Schedule({ title, sessions, empty }: { title: string; sessions: WelcomePageData["sessions"]; empty: string | null }) {
  if (sessions.length === 0 && !empty) return null;
  return (
    <section aria-label={title} className="mt-10">
      <h2 className="text-xl font-semibold text-ink">{title}</h2>
      {sessions.length === 0 ? <p className="mt-3 text-ink-muted">{empty}</p> : null}
      <ol className="mt-4 divide-y divide-line rounded-2xl border border-line bg-surface px-6 shadow-card">
        {sessions.map((session) => {
          return (
            <li key={session.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-4">
              <span className={session.isOver ? "text-ink-subtle" : "font-semibold text-ink"}>
                {session.number}. {session.title}
              </span>
              <span className="text-sm text-ink-muted">
                {formatPakistanDateTime(session.startsAt)}
                {session.recordingUrl ? (
                  <a href={session.recordingUrl} target="_blank" rel="noopener noreferrer" className="ml-3 font-semibold text-brand underline underline-offset-4">
                    Recording
                  </a>
                ) : null}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
