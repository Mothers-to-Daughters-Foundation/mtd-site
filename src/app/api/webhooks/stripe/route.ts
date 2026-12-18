import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe, subscriptionIdFromEvent } from "@/lib/stripe";
import { syncStripeSubscription } from "@/lib/stripe-sync";

export const dynamic = "force-dynamic";

/**
 * Stripe calls this after checkout, on each renewal, and when a subscription
 * changes or ends. Set the endpoint up in Stripe (Developers > Webhooks) and
 * put its signing secret in STRIPE_WEBHOOK_SECRET.
 */
export async function POST(req: NextRequest) {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) {
    console.error("[webhooks/stripe] STRIPE_SECRET_KEY or STRIPE_WEBHOOK_SECRET is not set");
    return NextResponse.json({ error: "Stripe is not configured." }, { status: 503 });
  }

  const signature = req.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing signature." }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    // The signature covers the exact bytes Stripe sent, so read the raw body.
    event = stripe.webhooks.constructEvent(await req.text(), signature, secret);
  } catch {
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  const subscriptionId = subscriptionIdFromEvent(event);
  if (!subscriptionId) return NextResponse.json({ received: true });

  try {
    // Always read the current state rather than trusting the event's copy.
    const sub = await stripe.subscriptions.retrieve(subscriptionId);
    const result = await syncStripeSubscription(stripe, sub);
    if (!result.ok) {
      console.error("[webhooks/stripe] sync failed", event.id, result.error);
      // 500 makes Stripe retry later.
      return NextResponse.json({ error: "Sync failed." }, { status: 500 });
    }
    return NextResponse.json({ received: true, action: result.action });
  } catch (error) {
    console.error("[webhooks/stripe]", event.id, error);
    return NextResponse.json({ error: "Webhook handler failed." }, { status: 500 });
  }
}
