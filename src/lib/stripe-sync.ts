import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { activateSubscription } from "@/lib/supabase/subscriptions";
import { idOf, isLiveStripeStatus, mapStripeStatus, paidThrough } from "@/lib/stripe";

export type SyncResult =
  | { ok: true; action: "activated" | "updated" | "superseded" | "ignored" }
  | { ok: false; error: string };

/**
 * Bring our subscriptions table in line with one Stripe subscription. Always
 * called with a freshly retrieved subscription, so events arriving late or out
 * of order can't roll anything back, and running it twice changes nothing.
 */
export async function syncStripeSubscription(
  stripe: Stripe,
  sub: Stripe.Subscription
): Promise<SyncResult> {
  const admin = createAdminClient();
  const customerId = idOf(sub.customer);

  let userId = sub.metadata?.user_id || null;
  let planId = sub.metadata?.plan_id || null;
  if (!userId || !planId) {
    const { data: row } = await admin
      .from("subscriptions")
      .select("user_id, plan_id")
      .eq("stripe_subscription_id", sub.id)
      .maybeSingle();
    userId ??= row?.user_id ?? null;
    planId ??= row?.plan_id ?? null;
  }
  if (!userId || !planId) {
    // Not one of ours (e.g. made by hand in the Stripe dashboard).
    return { ok: true, action: "ignored" };
  }

  if (customerId) {
    await admin
      .from("user_profiles")
      .update({ stripe_customer_id: customerId })
      .eq("id", userId)
      .is("stripe_customer_id", null);
  }

  const status = mapStripeStatus(sub.status);

  if (status === "active" || status === "trial") {
    // One membership per person: the newest live subscription wins and any
    // older one (e.g. after switching plans) is cancelled so it stops billing.
    if (customerId) {
      const { data: others } = await stripe.subscriptions.list({
        customer: customerId,
        status: "all",
        limit: 20,
      });
      const live = others.filter((s) => isLiveStripeStatus(s.status) && s.metadata?.user_id === userId);
      const newest = live.reduce<Stripe.Subscription | null>(
        (a, b) => (!a || b.created > a.created ? b : a),
        null
      );
      if (newest && newest.id !== sub.id && newest.created > sub.created) {
        await stripe.subscriptions.cancel(sub.id).catch((e) =>
          console.error("[stripe-sync] cancel superseded", sub.id, e)
        );
        return { ok: true, action: "superseded" };
      }
      for (const old of live) {
        if (old.id === sub.id) continue;
        await stripe.subscriptions.cancel(old.id).catch((e) =>
          console.error("[stripe-sync] cancel older", old.id, e)
        );
      }
    }

    const interval = sub.items.data[0]?.price?.recurring?.interval;
    const result = await activateSubscription({
      userId,
      planId,
      billingCycle: interval === "year" ? "yearly" : "monthly",
      expiresAt: paidThrough(sub) ?? undefined,
      autoRenew: !sub.cancel_at_period_end && !sub.cancel_at,
      stripeSubscriptionId: sub.id,
    });
    if (!result.ok) return { ok: false, error: result.error ?? "Activation failed." };

    if (status === "trial") {
      await admin
        .from("subscriptions")
        .update({ status: "trial" })
        .eq("stripe_subscription_id", sub.id);
    }
    return { ok: true, action: "activated" };
  }

  // Paused, cancelled or expired: update the row for this subscription only,
  // so an old subscription's events never touch a newer membership.
  const ended = status === "cancelled" || status === "expired";
  const { error } = await admin
    .from("subscriptions")
    .update({
      status,
      auto_renew: false,
      expires_at: paidThrough(sub),
      ...(ended
        ? {
            is_current: false,
            cancelled_at: sub.canceled_at
              ? new Date(sub.canceled_at * 1000).toISOString()
              : new Date().toISOString(),
          }
        : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("stripe_subscription_id", sub.id);
  if (error) return { ok: false, error: error.message };
  return { ok: true, action: "updated" };
}
