import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

import { getAllPlans } from "@/lib/supabase/plans";

import TierEditor from "@/components/dashboard/TierEditor";
import styles from "./page.module.css";

export const metadata = {
  title: "Subscription Tiers | Admin",
};

export default async function AdminTiersPage() {
  const supabase = await createClient();

  // Get current logged in user
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Get the user's role from user_profiles
  const { data: profile } = await supabase
    .from("user_profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!profile || profile.role !== "admin") {
    redirect("/dashboard");
  }

  const plans = await getAllPlans();

  const serialized = plans.map((plan) => ({
    _id: plan.id,
    name: plan.name,
    slug: plan.slug,
    description: plan.description ?? "",
    pricePerMonth: Number(plan.monthly_price) || 0,
    pricePerYear: Number(plan.yearly_price) || 0,
    audience: plan.audience ?? null,
    minAge: plan.min_age ?? null,
    maxAge: plan.max_age ?? null,
    isActive: plan.is_active,
  }));

  return (
    <div>
      <div className={styles.header}>
        <h1 className={styles.title}>Subscription Tiers</h1>
        <p className={styles.subtitle}>
          Create and edit membership plans. Members only see plans for their role and age group. Changes take effect immediately.
        </p>
      </div>

      <TierEditor tiers={serialized} />
    </div>
  );
}