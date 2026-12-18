/** Which membership plans a member may choose, from her role and age. */

export type PlanRules = {
  audience?: string | null;
  min_age?: number | null;
  max_age?: number | null;
};

export type PlanPrices = {
  monthly_price?: number | string | null;
  yearly_price?: number | string | null;
};

export type BillingCycle = 'monthly' | 'yearly';

const num = (v: number | string | null | undefined) => Number(v ?? 0) || 0;

/** A plan costs money if either its monthly or annual price is above 0. */
export function isPaidPlan(plan: PlanPrices | null | undefined): boolean {
  return !!plan && (num(plan.monthly_price) > 0 || num(plan.yearly_price) > 0);
}

/** The ways a plan can be paid for, cheapest-over-a-year first. */
export function billingOptions(plan: PlanPrices): BillingCycle[] {
  const options: BillingCycle[] = [];
  if (num(plan.yearly_price) > 0) options.push('yearly');
  if (num(plan.monthly_price) > 0) options.push('monthly');
  return options;
}

/** Price in cents for one billing period. */
export function priceFor(plan: PlanPrices, cycle: BillingCycle): number {
  return cycle === 'yearly' ? num(plan.yearly_price) : num(plan.monthly_price);
}

export function planFitsAge(plan: PlanRules, age: number): boolean {
  if (plan.min_age != null && age < plan.min_age) return false;
  if (plan.max_age != null && age > plan.max_age) return false;
  return true;
}

/**
 * Whether a member may choose this plan. `ages` is every age she could be:
 * one exact age right after onboarding, or two (see possibleAges) when only
 * the birth year is known. Age is required: with no age, nothing fits.
 */
export function planFitsMember(plan: PlanRules, role: string, ages: number[]): boolean {
  if (plan.audience && plan.audience !== role) return false;
  if (ages.length === 0) return false;
  return ages.some((age) => planFitsAge(plan, age));
}

/** We keep only the birth year, so she is one of two ages today. */
export function possibleAges(birthYear: number | null | undefined, now = new Date()): number[] {
  if (!birthYear) return [];
  const upper = now.getUTCFullYear() - birthYear;
  return [upper - 1, upper];
}

/** "Ages 18 to 29", "Ages 40 and over", or null for any age. */
export function ageRangeLabel(plan: PlanRules): string | null {
  const { min_age: min, max_age: max } = plan;
  if (min != null && max != null) return `Ages ${min} to ${max}`;
  if (min != null) return `Ages ${min} and over`;
  if (max != null) return `Up to age ${max}`;
  return null;
}

/** Format cents as "$1,000" or "$25.50". */
export function formatPrice(cents: number): string {
  const dollars = cents / 100;
  return `$${dollars.toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(dollars) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}
