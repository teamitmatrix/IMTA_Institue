import { highRiskFlags } from "@/lib/payments/checks";
import type { ProofView } from "@/lib/admin/queries";
import { cn } from "@/lib/utils/cn";

const pill = "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold";

/** Flags (red when high risk), or the green badge for a receipt that passed every check. */
export function Flags({ view }: { view: ProofView }) {
  if (view.proof.processed_at === null) return <span className={cn(pill, "bg-surface-sunken text-ink-muted")}>Checking…</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {view.looksGood ? <span className={cn(pill, "bg-success-soft text-success")}>Looks good</span> : null}
      {view.proof.flags.map((flag) => {
        const high = highRiskFlags.some((f) => f === flag);
        return (
          <span key={flag} className={cn(pill, high ? "bg-danger text-white" : "bg-danger-soft text-danger")}>
            {high ? "High risk: " : ""}
            {flag}
          </span>
        );
      })}
      {view.extraction?.looks_edited ? <span className={cn(pill, "bg-danger-soft text-danger")}>May be edited</span> : null}
    </span>
  );
}
