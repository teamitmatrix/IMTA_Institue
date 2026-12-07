import { CheckCircle2, Clock, GraduationCap, Hourglass, ScanSearch, XCircle, type LucideIcon } from "lucide-react";
import type { Stage } from "@/lib/admin/dashboard-summary";
import { stageOf } from "@/lib/admin/dashboard-summary";
import type { ApplicationStatus } from "@/types/enrollment";
import { cn } from "@/lib/utils/cn";

/** Fee state as icon + label, never colour alone. */
const look: Record<Stage, { label: string; icon: LucideIcon; tone: string }> = {
  enrolled: { label: "Paid · enrolled", icon: CheckCircle2, tone: "bg-success-soft text-success" },
  paid: { label: "Paid · confirming", icon: CheckCircle2, tone: "bg-success-soft text-success" },
  inReview: { label: "Payment in review", icon: ScanSearch, tone: "bg-brand-soft text-brand-ink" },
  awaitingPayment: { label: "Fee pending", icon: Clock, tone: "bg-warning-soft text-warning" },
  scholarship: { label: "Scholarship request", icon: GraduationCap, tone: "bg-brand-soft text-brand-ink" },
  waitlisted: { label: "Waitlist", icon: Hourglass, tone: "bg-surface-sunken text-ink-muted" },
  closed: { label: "Closed", icon: XCircle, tone: "bg-surface-sunken text-ink-muted" },
};

export function stageLook(stage: Stage) {
  return look[stage];
}

export function StatusChip({ stage, status, className }: { stage?: Stage; status?: ApplicationStatus; className?: string }) {
  const { label, icon: Icon, tone } = look[stage ?? (status ? stageOf[status] : "closed")];
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold", tone, className)}>
      <Icon aria-hidden className="size-3.5" strokeWidth={2} />
      {label}
    </span>
  );
}
