import type Stripe from "stripe";
import { getStripe } from "@/lib/payments/stripe";
import { handleStripeEvent } from "@/lib/payments/stripe-events";

export const maxDuration = 60;

/** Stripe webhook. Anything without a valid signature is rejected. */
export async function POST(request: Request): Promise<Response> {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = request.headers.get("stripe-signature");
  if (!stripe || !secret) return new Response("Not configured", { status: 503 });
  if (!signature) return new Response("Missing signature", { status: 400 });

  let event: Stripe.Event;
  try {
    // The raw body: parsing it first would break the signature.
    event = stripe.webhooks.constructEvent(await request.text(), signature, secret);
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  try {
    await handleStripeEvent(event);
    return Response.json({ received: true });
  } catch (error) {
    console.error("[stripe] event failed:", event.id, error instanceof Error ? error.message : error);
    return new Response("Try again", { status: 500 });
  }
}
