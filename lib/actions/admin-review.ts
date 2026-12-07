"use server";

import { refresh } from "next/cache";
import { getStaff } from "@/lib/admin/auth";
import * as review from "@/lib/admin/review";

export type Decision =
  | "approve"
  | "request_info"
  | "reject"
  | "cancel"
  | "refund"
  | "offer_seat"
  | "resend"
  | "edit_name"
  | "next_cohort"
  | "mark_sent";

const actions: Record<Decision, (id: string, actor: string, text: string) => Promise<review.ReviewResult>> = {
  approve: review.approve,
  request_info: review.requestInfo,
  reject: review.reject,
  cancel: (id, actor, text) => review.cancel(id, actor, text, "cancelled"),
  refund: (id, actor, text) => review.cancel(id, actor, text, "refunded"),
  offer_seat: review.offerSeat,
  resend: review.resendConfirmation,
  edit_name: review.editName,
  next_cohort: review.moveToNextCohort,
  mark_sent: (id, actor) => review.markSentByHand(id, actor),
};

/** Every staff decision. The role is checked here, on the server, every time. */
export async function decide(decision: Decision, id: string, text = ""): Promise<review.ReviewResult> {
  const staff = await getStaff();
  if (!staff) return { ok: false, message: "Your session has ended. Please sign in again." };
  if (!Object.hasOwn(actions, decision) || typeof id !== "string" || typeof text !== "string") return { ok: false, message: "Unknown action." };
  try {
    const result = await actions[decision](id, staff.email, text);
    refresh();
    return result;
  } catch (error) {
    console.error(`[admin] ${decision} failed:`, error instanceof Error ? error.message : error);
    return { ok: false, message: "Something went wrong. Please try again." };
  }
}
