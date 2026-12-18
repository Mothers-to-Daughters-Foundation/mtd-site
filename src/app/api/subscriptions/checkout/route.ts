import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPlanById } from "@/lib/supabase/plans";
import { activateSubscription } from "@/lib/supabase/subscriptions";
import { getStripe, stripeCurrency } from "@/lib/stripe";
import {
  billingOptions,
  isPaidPlan,
  planFitsMember,
  possibleAges,
  priceFor,
} from "@/lib/plan-eligibility";
import { z } from "zod";

const checkoutSchema = z.object({
  tierId: z.string().uuid(),
  /** Defaults to the plan's annual price when it has one. */
  cycle: z.enum(["monthly", "yearly"]).optional(),
});

/**
 * Start paying for a plan, monthly or yearly. Only plans that fit the member's
 * role and age group are allowed. Paid plans return a Stripe Checkout URL; the Stripe webhook unlocks the plan once payment goes through.
 * The Free plan needs no payment and is switched on here.
 */
export async function POST(req: NextRequest) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const parsed = checkoutSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
    }

    const plan = await getPlanById(parsed.data.tierId);
    if (!plan || !plan.is_active) {
      return NextResponse.json({ error: "Plan not found or inactive" }, { status: 404 });
    }

    // Plans depend on role and age group; age is required to choose one.
    const admin = createAdminClient();
    const { data: profile } = await admin
      .from("user_profiles")
      .select("role, birth_year, full_name, stripe_customer_id")
      .eq("id", user.id)
      .single();
    const role = profile?.role ?? "mentee";
    if (role !== "admin") {
      const ages = possibleAges(profile?.birth_year);
      if (ages.length === 0) {
        return NextResponse.json(
          { error: "Add your date of birth first. Plans depend on your age group." },
          { status: 400 }
        );
      }
      if (!planFitsMember(plan, role, ages)) {
        return NextResponse.json(
          { error: "That plan isn't available for your role or age group." },
          { status: 403 }
        );
      }
    }

    const returnBase = `${req.nextUrl.origin}/dashboard/${role === "mentor" ? "mentor" : "mentee"}/subscription`;

    if (!isPaidPlan(plan)) {
      // Don't leave a paid plan billing in the background.
      const { data: current } = await admin
        .from("subscriptions")
        .select("stripe_subscription_id, auto_renew")
        .eq("user_id", user.id)
        .eq("is_current", true)
        .maybeSingle();
      if (current?.stripe_subscription_id && current.auto_renew) {
        return NextResponse.json(
          { error: "Cancel your paid plan first (Manage billing). You can switch to Free once it ends." },
          { status: 409 }
        );
      }
      const result = await activateSubscription({ userId: user.id, planId: plan.id });
      if (!result.ok) {
        return NextResponse.json({ error: result.error ?? "Could not switch plans." }, { status: 400 });
      }
      return NextResponse.json({ url: `${returnBase}?checkout=free` });
    }

    const options = billingOptions(plan);
    const cycle = parsed.data.cycle ?? options[0];
    if (!options.includes(cycle)) {
      return NextResponse.json(
        { error: cycle === "monthly" ? "This plan is annual only." : "This plan is monthly only." },
        { status: 400 }
      );
    }

    const stripe = getStripe();
    if (!stripe) {
      return NextResponse.json(
        { error: "Online payments aren't set up yet. Please contact the M2D team." },
        { status: 503 }
      );
    }

    // Reuse the member's Stripe customer so their payment history stays in one place.
    let customerId = profile?.stripe_customer_id as string | null;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email,
        name: profile?.full_name ?? undefined,
        metadata: { user_id: user.id },
      });
      customerId = customer.id;
      await admin.from("user_profiles").update({ stripe_customer_id: customerId }).eq("id", user.id);
    }

    const metadata = { user_id: user.id, plan_id: plan.id, billing_cycle: cycle };
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      client_reference_id: user.id,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: stripeCurrency(),
            unit_amount: priceFor(plan, cycle),
            recurring: { interval: cycle === "yearly" ? "year" : "month" },
            product_data: {
              name: `${plan.name} membership`,
              metadata: { plan_id: plan.id },
            },
          },
        },
      ],
      metadata,
      subscription_data: { metadata },
      allow_promotion_codes: true,
      success_url: `${returnBase}?checkout=success`,
      cancel_url: `${returnBase}?checkout=cancelled`,
    });

    if (!session.url) throw new Error("Stripe returned no checkout URL");
    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error("[subscriptions/checkout POST]", error);
    return NextResponse.json({ error: "Could not start checkout. Please try again." }, { status: 500 });
  }
}
