"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  ExternalLink,
  FileText,
  GraduationCap,
  Inbox,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Settings,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";

export type NavCounts = { queue: number; unsent: number; unassigned: number };

type Item = { href: string; label: string; icon: LucideIcon; hint: string; count?: keyof NavCounts; adminOnly?: boolean };

/** Grouped the way the work flows: overview, admissions, teaching, contact, setup. */
const groups: { title: string; items: Item[] }[] = [
  { title: "Overview", items: [{ href: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard, hint: "Fees, students and teachers at a glance" }] },
  {
    title: "Admissions",
    items: [
      { href: "/admin", label: "Review queue", icon: Inbox, hint: "Payments and requests waiting for you", count: "queue" },
      { href: "/admin/applications", label: "Applications", icon: FileText, hint: "Every application, search and export" },
    ],
  },
  {
    title: "Teaching",
    items: [
      { href: "/admin/students", label: "Students", icon: GraduationCap, hint: "Enrolled students and their teacher", count: "unassigned" },
      { href: "/admin/teachers", label: "Teachers", icon: Users, hint: "Availability and workload" },
    ],
  },
  {
    title: "Contact",
    items: [
      { href: "/admin/messages", label: "Messages", icon: MessageSquare, hint: "Emails and WhatsApp not sent yet", count: "unsent" },
      { href: "/admin/team", label: "Team leads", icon: Building2, hint: "Company training requests" },
    ],
  },
  { title: "Setup", items: [{ href: "/admin/settings", label: "Settings", icon: Settings, hint: "Prices, dates, accounts, staff", adminOnly: true }] },
];

/** The current page: an exact match, or a page inside it (never /admin for everything). */
function isActive(pathname: string, href: string) {
  if (href === "/admin") return pathname === "/admin" || pathname.startsWith("/admin/applications/");
  if (href === "/admin/applications") return pathname === "/admin/applications";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function Links({ isAdmin, counts }: { isAdmin: boolean; counts: NavCounts }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin" className="space-y-6">
      {groups.map((group) => {
        const items = group.items.filter((item) => !item.adminOnly || isAdmin);
        if (items.length === 0) return null;
        return (
          <div key={group.title}>
            <p className="px-3 text-[0.6875rem] font-semibold uppercase tracking-wider text-on-navy-muted/80">{group.title}</p>
            <ul className="mt-2 space-y-1">
              {items.map((item) => {
                const active = isActive(pathname, item.href);
                const count = item.count ? counts[item.count] : 0;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      prefetch={false}
                      aria-current={active ? "page" : undefined}
                      title={item.hint}
                      className={cn(
                        "group flex min-h-11 items-center gap-3 rounded-control px-3 text-sm font-medium transition-colors",
                        active ? "bg-brand text-white shadow-glow" : "text-on-navy-muted hover:bg-white/5 hover:text-white",
                      )}
                    >
                      <item.icon aria-hidden className="size-[1.125rem] shrink-0" strokeWidth={1.75} />
                      <span className="flex-1">{item.label}</span>
                      {count > 0 ? (
                        <span
                          className={cn(
                            "min-w-6 rounded-full px-1.5 py-0.5 text-center text-xs font-semibold tabular-nums",
                            active ? "bg-white/20 text-white" : item.count === "queue" ? "bg-brand text-white" : "bg-white/10 text-white",
                          )}
                        >
                          <span className="sr-only">, </span>
                          {count}
                          <span className="sr-only"> {item.count === "unassigned" ? "without a teacher" : "waiting"}</span>
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      <div>
        <a
          href="/"
          target="_blank"
          rel="noopener"
          className="flex min-h-11 items-center gap-3 rounded-control px-3 text-sm font-medium text-on-navy-muted transition-colors hover:bg-white/5 hover:text-white"
        >
          <ExternalLink aria-hidden className="size-[1.125rem] shrink-0" strokeWidth={1.75} />
          View website
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      </div>
    </nav>
  );
}

/**
 * Sidebar on large screens; a top bar with a slide-in menu on phones.
 * `logo` and `account` (with the sign-out form) are rendered on the server.
 */
export function SidebarNav({ logo, account, isAdmin, counts }: { logo: ReactNode; account: ReactNode; isAdmin: boolean; counts: NavCounts }) {
  const pathname = usePathname();
  // The page the phone menu was opened on: moving to another page closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const setOpen = (value: boolean) => setOpenOn(value ? pathname : null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpenOn(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const panel = (
    <div className="flex h-full flex-col bg-navy text-on-navy">
      <div className="flex h-header shrink-0 items-center justify-between gap-3 border-b border-navy-line px-5">
        {logo}
        <button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="grid size-11 place-items-center rounded-control text-on-navy-muted hover:bg-white/5 lg:hidden">
          <X aria-hidden className="size-5" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-6">
        <Links isAdmin={isAdmin} counts={counts} />
      </div>
      <div className="shrink-0 border-t border-navy-line p-4">{account}</div>
    </div>
  );

  return (
    <>
      {/* Phones and tablets */}
      <div className="sticky top-0 z-30 flex h-header items-center justify-between gap-3 border-b border-navy-line bg-navy px-4 lg:hidden">
        {logo}
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open menu"
          aria-expanded={open}
          aria-controls="admin-menu"
          className="relative grid size-11 place-items-center rounded-control text-white hover:bg-white/5"
        >
          <Menu aria-hidden className="size-5" />
          {counts.queue > 0 ? <span aria-hidden className="absolute right-2 top-2 size-2.5 rounded-full bg-signal" /> : null}
        </button>
      </div>
      {open ? (
        <div className="fixed inset-0 z-40 lg:hidden" id="admin-menu" role="dialog" aria-modal="true" aria-label="Admin menu">
          <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="absolute inset-0 bg-ink/50" />
          <div className="relative h-full w-72 max-w-[85vw] shadow-lift">{panel}</div>
        </div>
      ) : null}

      {/* Large screens */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{panel}</aside>
    </>
  );
}
