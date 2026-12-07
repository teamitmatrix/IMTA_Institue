import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { LogOut } from "lucide-react";
import { signOut } from "@/lib/actions/admin-auth";
import { requireStaff, type Staff, type StaffRole } from "@/lib/admin/auth";
import { readNavCounts } from "@/lib/admin/people";
import { Logo } from "@/components/layout/logo";
import { SidebarNav } from "@/components/admin/sidebar-nav";

/** Every admin page: checks the role before anything else is read, then renders. */
export function AdminPage({
  title,
  description,
  role = "coordinator",
  children,
}: {
  title: string;
  /** One line under the title saying what the page is for. */
  description?: string;
  role?: StaffRole;
  children: (staff: Staff) => Promise<ReactNode>;
}) {
  return (
    <Suspense fallback={<p className="p-8 text-ink-muted lg:pl-72">Loading…</p>}>
      <Guarded title={title} description={description} role={role} render={children} />
    </Suspense>
  );
}

async function Guarded({ title, description, role, render }: { title: string; description?: string; role: StaffRole; render: (staff: Staff) => Promise<ReactNode> }) {
  await connection();
  const staff = await requireStaff(role);
  const [content, counts] = await Promise.all([render(staff), readNavCounts()]);
  return (
    <>
      <SidebarNav
        isAdmin={staff.role === "admin"}
        counts={counts}
        logo={<Logo inverted href="/admin/dashboard" label="IMTA Admin dashboard" />}
        account={
          <form action={signOut} className="flex items-center gap-3">
            <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-brand text-sm font-semibold uppercase text-white">
              {staff.email.charAt(0)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-white">{staff.email}</span>
              <span className="block text-xs capitalize text-on-navy-muted">{staff.role}</span>
            </span>
            <button type="submit" aria-label="Sign out" title="Sign out" className="grid size-11 place-items-center rounded-control text-on-navy-muted hover:bg-white/5 hover:text-white">
              <LogOut aria-hidden className="size-[1.125rem]" />
            </button>
          </form>
        }
      />
      <main className="lg:pl-64">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
          <header className="mb-6 sm:mb-8">
            <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{title}</h1>
            {description ? <p className="mt-1.5 max-w-2xl text-sm text-ink-muted sm:text-base">{description}</p> : null}
          </header>
          {content}
        </div>
      </main>
    </>
  );
}

export function Panel({
  title,
  description,
  action,
  children,
  className,
  id,
}: {
  title?: string;
  description?: string;
  /** A link or button on the right of the title, e.g. "See all". */
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section id={id} className={`scroll-mt-24 rounded-card border border-line bg-surface p-5 shadow-card sm:p-6 ${className ?? ""}`}>
      {title ? (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
          <div>
            <h2 className="text-lg font-semibold text-ink">{title}</h2>
            {description ? <p className="mt-0.5 text-sm text-ink-muted">{description}</p> : null}
          </div>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Facts({ rows }: { rows: [label: string, value: ReactNode][] }) {
  return (
    <dl className="divide-y divide-line text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex flex-wrap justify-between gap-x-6 gap-y-0.5 py-2.5">
          <dt className="text-ink-subtle">{label}</dt>
          <dd className="max-w-full break-words font-medium text-ink">{value || "–"}</dd>
        </div>
      ))}
    </dl>
  );
}
