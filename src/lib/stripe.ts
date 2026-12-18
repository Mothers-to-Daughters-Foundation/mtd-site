import Stripe from "stripe";
import type { Subscription } from "@/lib/supabase/subscriptions";

let client: Stripe | null = null;

/** Server-side Stripe client, or null when STRIPE_SECRET_KEY isn't set. */
export function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  client ??= new Stripe(key, { appInfo: { name: "m2d-site" } });
  return client;
}

/** Three-letter currency for membership charges. */
export function stripeCurrency(): string {
  return (process.env.STRIPE_CURRENCY || "usd").toLowerCase();
}

/**
 * How a Stripe subscription status shows up on our side. Only active and
 * trial unlock the mentee features, so a failed renewal (past_due) pauses
 * access until the card is fixed and Stripe collects.
 */
export function mapStripeStatus(status: Stripe.Subscription.Status): Subscription["status"] {
  switch (status) {
    case "active":
      return "active";
    case "trialing":
      return "trial";
    case "canceled":
      return "cancelled";
    case "incomplete_expired":
      return "expired";
    case "past_due":
    case "unpaid":
    case "incomplete":
    case "paused":
    default:
      return "paused";
  }
}

/** Statuses where Stripe may still charge the customer. */
export function isLiveStripeStatus(status: Stripe.Subscription.Status): boolean {
  return ["active", "trialing", "past_due", "unpaid", "incomplete", "paused"].includes(status);
}

/** End of the period the member has paid for, as an ISO string. */
export function paidThrough(sub: Stripe.Subscription): string | null {
  const end = sub.items.data[0]?.current_period_end;
  return end ? new Date(end * 1000).toISOString() : null;
}

/** Id of a Stripe object that may be expanded or just an id. */
export function idOf(value: string | { id: string } | null | undefined): string | null {
  if (!value) return null;
  return typeof value === "string" ? value : value.id;
}

/** Which subscription an event is about, if any. */
export function subscriptionIdFromEvent(event: Stripe.Event): string | null {
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object;
      return session.mode === "subscription" ? idOf(session.subscription) : null;
    }
    case "invoice.paid":
    case "invoice.payment_failed": {
      const invoice = event.data.object;
      return idOf(invoice.parent?.subscription_details?.subscription);
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed":
      return event.data.object.id;
    default:
      return null;
  }
}
