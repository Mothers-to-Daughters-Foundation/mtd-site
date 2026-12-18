import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/stripe";

/**
 * Open Stripe's billing page, where members update their card, see receipts
 * and cancel. Returns { url } to send them to.
 */
export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const stripe = getStripe();
  if (!stripe) {
    return NextResponse.json({ error: "Online payments aren't set up yet." }, { status: 503 });
  }

  const { data: profile } = await createAdminClient()
    .from("user_profiles")
    .select("role, stripe_customer_id")
    .eq("id", user.id)
    .single();
  if (!profile?.stripe_customer_id) {
    return NextResponse.json({ error: "You don't have any card payments with us yet." }, { status: 404 });
  }

  try {
    const session = await stripe.billingPortal.sessions.create({
      customer: profile.stripe_customer_id,
      return_url: `${req.nextUrl.origin}/dashboard/${profile.role === "mentor" ? "mentor" : "mentee"}/subscription`,
    });
    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error("[subscriptions/portal POST]", error);
    return NextResponse.json({ error: "Could not open billing. Please try again." }, { status: 500 });
  }
}
