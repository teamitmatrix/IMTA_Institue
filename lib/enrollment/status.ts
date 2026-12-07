import type { ApplicationStatus } from "@/types/enrollment";

/**
 * Status lifecycle (Build Spec). The database enforces the same rules in
 * allowed_next_statuses() / holds_seat(); tests keep the two in step.
 */
export const allowedNextStatuses: Record<ApplicationStatus, readonly ApplicationStatus[]> = {
  submitted: ["payment_submitted", "paid", "scholarship_review", "expired"],
  payment_submitted: ["needs_review"],
  needs_review: ["confirmed", "rejected", "info_requested"],
  info_requested: ["payment_submitted", "expired"],
  paid: ["confirmed"],
  scholarship_review: ["confirmed", "rejected"],
  confirmed: ["cancelled", "refunded"],
  rejected: [],
  waitlisted: ["submitted"],
  expired: ["submitted"],
  cancelled: [],
  refunded: [],
};

export const seatHoldingStatuses: readonly ApplicationStatus[] = [
  "submitted",
  "payment_submitted",
  "needs_review",
  "info_requested",
  "paid",
  "scholarship_review",
  "confirmed",
];

export function canTransition(from: ApplicationStatus, to: ApplicationStatus): boolean {
  return allowedNextStatuses[from].includes(to);
}
