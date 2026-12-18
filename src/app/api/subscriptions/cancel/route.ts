import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPlanById } from "@/lib/supabase/plans";
import { tierKind } from "@/lib/onboarding";
import { getStripe } from "@/lib/stripe";

export async function POST() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const admin = createAdminClient();
    const { data: subscription, error } = await admin
      .from("subscriptions")
      .select("id, plan_id, expires_at, stripe_subscription_id")
      .eq("user_id", user.id)
      .eq("is_current", true)
      .maybeSingle();

    if (error) throw error;

    if (!subscription) {
      return NextResponse.json({ error: "No active subscription found" }, { status: 404 });
    }

    // The Free plan has no payments, so there is nothing to cancel.
    const plan = subscription.plan_id ? await getPlanById(subscription.plan_id) : null;
    if (!plan || tierKind(plan.monthly_price) === "free") {
      return NextResponse.json({ error: "The Free plan has nothing to cancel." }, { status: 400 });
    }

    // Paid by card: stop renewing, keep access until the paid month ends.
    // Stripe then ends the subscription and the webhook marks it cancelled.
    if (subscription.stripe_subscription_id) {
      const stripe = getStripe();
      if (!stripe) {
        return NextResponse.json({ error: "Online payments aren't set up." }, { status: 503 });
      }
      await stripe.subscriptions.update(subscription.stripe_subscription_id, {
        cancel_at_period_end: true,
      });
      await admin
        .from("subscriptions")
        .update({ auto_renew: false, updated_at: new Date().toISOString() })
        .eq("id", subscription.id);
      return NextResponse.json({
        message: "Your plan won't renew.",
        endsAt: subscription.expires_at,
      });
    }

    // Set by an admin with no card payment: end it now.
    const { error: updateError } = await admin
      .from("subscriptions")
      .update({
        status: "cancelled",
        cancelled_at: new Date().toISOString(),
        auto_renew: false,
        is_current: false,
      })
      .eq("id", subscription.id);

    if (updateError) throw updateError;

    return NextResponse.json({ message: "Subscription cancelled successfully" });
  } catch (error) {
    console.error("[subscriptions/cancel POST]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
