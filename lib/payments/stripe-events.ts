import "server-only";
import type Stripe from "stripe";
import type { Database } from "@/types/database";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyAdmin, notifyStudent } from "@/lib/notifications/student";
import { toMinorUnits } from "@/lib/payments/stripe";
import { ProgramFullError, transition } from "@/lib/payments/status";

type Application = Database["public"]["Tables"]["applications"]["Row"];
type Json = Database["public"]["Tables"]["stripe_events"]["Row"]["payload"];

/**
 * Handles a verified event once. A repeat of a finished event does nothing; a
 * repeat of one that failed half-way continues (every step is safe to redo).
 * Throws on database trouble, so Stripe retries.
 */
export async function handleStripeEvent(event: Stripe.Event): Promise<void> {
  if (event.type !== "checkout.session.completed" && event.type !== "charge.refunded") return;
  const admin = createAdminClient();

  const { error: insertError } = await admin
    .from("stripe_events")
    .insert({ event_id: event.id, type: event.type, payload: JSON.parse(JSON.stringify(event)) as Json });
  if (insertError && insertError.code !== "23505") throw new Error(`event could not be saved: ${insertError.message}`);
  if (insertError) {
    const { data, error } = await admin.from("stripe_events").select("processed_at").eq("event_id", event.id).single();
    if (error) throw new Error(`event could not be read: ${error.message}`);
    if (data.processed_at) return;
  }

  const applicationId =
    event.type === "checkout.session.completed" ? await onPaid(event.data.object, event.id) : await onRefunded(event.data.object, event.id);

  const { error } = await admin
    .from("stripe_events")
    .update({ application_id: applicationId, processed_at: new Date().toISOString() })
    .eq("event_id", event.id);
  if (error) throw new Error(`event could not be finished: ${error.message}`);
}

async function findApplication(column: "id" | "stripe_payment_intent_id", value: string): Promise<Application | null> {
  const { data, error } = await createAdminClient().from("applications").select("*").eq(column, value).maybeSingle();
  if (error) throw new Error(`application could not be read: ${error.message}`);
  return data;
}

async function onPaid(session: Stripe.Checkout.Session, eventId: string): Promise<string | null> {
  if (session.payment_status !== "paid") return null;
  const id = session.metadata?.application_id;
  const app = id && /^[0-9a-f-]{36}$/.test(id) ? await findApplication("id", id) : null;
  if (!app) {
    console.error("[stripe] paid session without an application:", session.id);
    return null;
  }
  const problem = (text: string) => notifyAdmin(app.id, "admin_payment_problem", { once: eventId, extra: { problem: text } });

  const paymentIntent = typeof session.payment_intent === "string" ? session.payment_intent : (session.payment_intent?.id ?? null);
  if (app.stripe_payment_intent_id && paymentIntent !== app.stripe_payment_intent_id) {
    await problem("It was paid a second time; one payment should be refunded.");
    return app.id;
  }
  if (session.currency?.toUpperCase() !== app.price_currency || session.amount_total !== toMinorUnits(Number(app.price_amount))) {
    await problem("The amount paid does not match the application, so the seat was not confirmed.");
    return app.id;
  }
  if (paymentIntent && !app.stripe_payment_intent_id) {
    const { error } = await createAdminClient().from("applications").update({ stripe_payment_intent_id: paymentIntent }).eq("id", app.id);
    if (error) throw new Error(`payment could not be linked: ${error.message}`);
  }

  // Paid just as the hold ran out: take the seat back if there still is one.
  if (app.status === "expired") {
    try {
      await transition(app.id, "expired", "submitted", "system", "Card payment arrived after the hold ended");
    } catch (error) {
      if (!(error instanceof ProgramFullError)) throw error;
      await problem("It was paid after the seat was released and the program is full. Refund it or add a seat.");
      return app.id;
    }
  }
  await transition(app.id, "submitted", "paid");
  await transition(app.id, "paid", "confirmed");

  const latest = await findApplication("id", app.id);
  if (latest?.status === "confirmed") await notifyStudent(app.id, "enrolment_confirmed");
  else if (latest?.status !== "refunded") await problem(`It was paid but its status is ${latest?.status}.`);
  return app.id;
}

async function onRefunded(charge: Stripe.Charge, eventId: string): Promise<string | null> {
  const paymentIntent = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
  const app = paymentIntent ? await findApplication("stripe_payment_intent_id", paymentIntent) : null;
  // A partial refund keeps the seat.
  if (!app || !charge.refunded) return app?.id ?? null;

  if (!(await transition(app.id, "confirmed", "refunded", "system", "Refunded in Stripe"))) {
    const status = (await findApplication("id", app.id))?.status;
    // Already cancelled or refunded is fine; anything else needs a person.
    if (status !== "refunded" && status !== "cancelled") {
      await notifyAdmin(app.id, "admin_payment_problem", { once: eventId, extra: { problem: `It was refunded but its status is ${status}.` } });
    }
  }
  return app.id;
}
