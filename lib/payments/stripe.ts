import "server-only";
import Stripe from "stripe";
import { siteUrl } from "@/lib/env/public";
import { createAdminClient } from "@/lib/supabase/admin";

export function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  return key ? new Stripe(key, { maxNetworkRetries: 2, timeout: 15_000 }) : null;
}

/** USD and SAR both have two decimals. */
export function toMinorUnits(amount: number): number {
  return Math.round(amount * 100);
}

export type CheckoutResult = { kind: "redirect"; url: string } | { kind: "paid" } | { kind: "unavailable" };

/**
 * A Checkout link for a submitted application, at the price saved on it.
 * Reuses an open session, so one application can't be paid twice from two tabs.
 * Never throws.
 */
export async function startCheckout(applicationId: string): Promise<CheckoutResult> {
  const stripe = getStripe();
  if (!stripe) return { kind: "unavailable" };
  try {
    const admin = createAdminClient();
    const { data: app, error } = await admin.from("applications").select("*").eq("id", applicationId).single();
    if (error) throw new Error(error.message);
    if (app.status !== "submitted" || app.payment_method !== "stripe") return { kind: "unavailable" };

    if (app.stripe_checkout_session_id) {
      const existing = await stripe.checkout.sessions.retrieve(app.stripe_checkout_session_id);
      if (existing.status === "open" && existing.url) return { kind: "redirect", url: existing.url };
      if (existing.status === "complete") return { kind: "paid" };
    }

    const { data: program, error: programError } = await admin.from("programs").select("name").eq("id", app.program_id).single();
    if (programError) throw new Error(programError.message);

    const metadata = { application_id: app.id };
    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        // Cards settle at once; slower methods could pay after the hold has ended.
        allowed_payment_method_types: ["card"],
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: app.price_currency.toLowerCase(),
              unit_amount: toMinorUnits(Number(app.price_amount)),
              product_data: { name: program.name },
            },
          },
        ],
        customer_email: app.email,
        client_reference_id: app.public_ref,
        metadata,
        payment_intent_data: { metadata },
        success_url: `${siteUrl}/pay/${app.token}`,
        cancel_url: `${siteUrl}/pay/${app.token}`,
      },
      // Two clicks at once get the same session.
      { idempotencyKey: `checkout:${app.id}:${app.stripe_checkout_session_id ?? "first"}` },
    );
    if (!session.url) return { kind: "unavailable" };

    const { error: saveError } = await admin
      .from("applications")
      .update({ stripe_checkout_session_id: session.id })
      .eq("id", app.id);
    if (saveError) throw new Error(saveError.message);
    return { kind: "redirect", url: session.url };
  } catch (error) {
    console.error("[stripe] checkout failed:", error instanceof Error ? error.message : error);
    return { kind: "unavailable" };
  }
}

/**
 * Closes the Checkout session before a seat is released, so nobody can pay for
 * a seat that is gone. False = already paid or unsure: don't expire yet.
 */
export async function closeCheckout(sessionId: string): Promise<boolean> {
  const stripe = getStripe();
  if (!stripe) return false;
  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.status === "complete") return false;
    if (session.status === "open") await stripe.checkout.sessions.expire(sessionId);
    return true;
  } catch (error) {
    console.error("[stripe] session could not be closed:", error instanceof Error ? error.message : error);
    return false;
  }
}
