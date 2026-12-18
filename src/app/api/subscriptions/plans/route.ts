import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPublicPlans, type Plan } from "@/lib/supabase/plans";
import {
  ageRangeLabel,
  billingOptions,
  planFitsMember,
  possibleAges,
} from "@/lib/plan-eligibility";
import { checkAge } from "@/lib/age";

function planFeatures(plan: Plan): string[] {
  // Approved wording: membership gives eligibility, never a guaranteed match.
  const features: string[] = [];
  if (plan.audience !== "mentor") features.push("Eligible for a structured mentorship cohort");
  features.push("Member dashboard, programming and community");
  if (plan.resource_access) features.push("Resource library access");
  if (plan.priority_support) features.push("Priority support");
  return features;
}

/**
 * The membership plans this member may choose, in the shape the onboarding
 * and subscription pages expect: only plans for her role and age group.
 *
 * ?dob=YYYY-MM-DD lets onboarding ask with the exact birth date she just
 * entered (not saved yet). Otherwise her saved birth year is used. With no
 * age at all, no plans are returned and needsAge is true.
 */
export async function GET(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { data: profile } = await createAdminClient()
      .from("user_profiles")
      .select("role, birth_year, free_until")
      .eq("id", user.id)
      .single();
    const role = profile?.role ?? "mentee";

    const dob = new URL(req.url).searchParams.get("dob");
    let ages: number[] = [];
    if (dob) {
      const age = checkAge(dob);
      if (age.ok) ages = [age.age];
    } else {
      ages = possibleAges(profile?.birth_year);
    }

    const all = await getPublicPlans();
    const plans = role === "admin" ? all : all.filter((p) => planFitsMember(p, role, ages));

    return NextResponse.json({
      needsAge: role !== "admin" && ages.length === 0,
      // When free access (no paid plan) would end; null = it never ends.
      freeUntil: profile?.free_until ?? null,
      plans: plans.map((plan) => ({
        _id: plan.id,
        name: plan.name,
        description: plan.description ?? "",
        pricePerMonth: Number(plan.monthly_price) || 0,
        pricePerYear: Number(plan.yearly_price) || 0,
        billing: billingOptions(plan),
        ageLabel: ageRangeLabel(plan),
        audience: plan.audience,
        features: planFeatures(plan),
        isActive: plan.is_active,
      })),
    });
  } catch (error) {
    console.error("[subscriptions/plans GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
