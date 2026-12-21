import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkAge } from '@/lib/age';
import { activateSubscription } from '@/lib/supabase/subscriptions';
import { billingOptions, isPaidPlan, planFitsMember } from '@/lib/plan-eligibility';
import {
  BUSINESS_EXPERIENCE_OPTIONS,
  CAREER_GOAL_OPTIONS,
  MOTIVATION_OPTIONS,
  OPPORTUNITY_OPTIONS,
  SUCCESS_OPTIONS,
  optionValues,
} from '@/lib/onboarding-options';

const choices = (options: Parameters<typeof optionValues>[0]) =>
  z.array(z.enum(optionValues(options))).max(options.length).default([]);
const otherText = z.string().trim().max(500).default('');

// Asked of everyone. Age is required: no date of birth, no account.
const common = {
  fullName: z.string().trim().min(1, 'Enter your name.').max(120),
  dateOfBirth: z.string({ error: 'Enter your date of birth.' }).trim().min(1, 'Enter your date of birth.'),
  // Option values plus any the member typed in herself.
  interests: z
    .array(z.string().trim().min(1).max(60))
    .min(1, 'Pick at least one area.')
    .max(40),
  businessExperience: z.enum(BUSINESS_EXPERIENCE_OPTIONS, {
    error: 'Select your years of business experience.',
  }),
  aboutMe: z.string().trim().max(2000).default(''),
  // A plan id, or 'free' to continue without paying until the join code expires.
  planId: z.union([z.literal('free'), z.string().uuid()], { error: 'Choose a plan.' }),
  billingCycle: z.enum(['monthly', 'yearly']).optional(),
};

const menteeSchema = z
  .object({
    ...common,
    motivations: choices(MOTIVATION_OPTIONS).refine((v) => v.length > 0, {
      message: 'Pick at least one reason for joining.',
    }),
    careerGoals: choices(CAREER_GOAL_OPTIONS),
    careerGoalsOther: otherText,
    successValues: choices(SUCCESS_OPTIONS),
    successOther: otherText,
    opportunityValues: choices(OPPORTUNITY_OPTIONS),
    opportunityOther: otherText,
  })
  .refine((b) => b.careerGoals.length > 0 || b.careerGoalsOther, {
    message: 'Pick at least one career goal or describe your own.',
  })
  .refine((b) => b.successValues.length > 0 || b.successOther, {
    message: 'Pick at least one answer about success or describe your own.',
  })
  .refine((b) => b.opportunityValues.length > 0 || b.opportunityOther, {
    message: 'Pick at least one thing you look for or describe your own.',
  });

const mentorSchema = z.object({
  ...common,
  expertise: z.string().trim().min(1, 'Tell us what you can help with.').max(1000),
});

const orNull = (s: string) => s || null;

/** Save onboarding answers for a new mentee or mentor, then start payment. */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from('user_profiles')
    .select('role')
    .eq('id', user.id)
    .single();
  const role = profile?.role;
  if (role !== 'mentee' && role !== 'mentor') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const raw = await request.json().catch(() => null);
  const parsed = (role === 'mentor' ? mentorSchema : menteeSchema).safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  }
  const body = parsed.data;

  const age = checkAge(body.dateOfBirth);
  if (!age.ok) {
    return NextResponse.json(
      { error: age.message, reason: age.reason },
      { status: age.reason === 'too_young' ? 403 : 400 }
    );
  }

  const stayFree = body.planId === 'free';
  let plan: {
    id: string;
    monthly_price: number | string;
    yearly_price: number | string | null;
    is_active: boolean;
    audience: string | null;
    min_age: number | null;
    max_age: number | null;
  } | null = null;
  let cycle: 'monthly' | 'yearly' | undefined;
  if (!stayFree) {
    const { data } = await admin
      .from('plans')
      .select('id, monthly_price, yearly_price, is_active, audience, min_age, max_age')
      .eq('id', body.planId)
      .single();
    plan = data;
    if (!plan || !plan.is_active) {
      return NextResponse.json({ error: 'Plan not found.' }, { status: 400 });
    }
    if (!planFitsMember(plan, role, [age.age])) {
      return NextResponse.json(
        { error: "That plan isn't available for your age group. Please choose another." },
        { status: 400 }
      );
    }
    const options = billingOptions(plan);
    cycle = body.billingCycle ?? options[0];
    if (isPaidPlan(plan) && (!cycle || !options.includes(cycle))) {
      return NextResponse.json({ error: 'Choose annual or monthly.' }, { status: 400 });
    }
  }

  const fields: Record<string, unknown> = {
    full_name: body.fullName,
    birth_year: age.birthYear,
    age_confirmed_at: new Date().toISOString(),
    business_experience: body.businessExperience,
    onboarding_completed: true,
  };
  if ('expertise' in body) {
    // Mentors: areas they mentor in, what they help with, and a short bio.
    fields.career_areas = body.interests;
    fields.expertise = body.expertise;
    fields.bio = orNull(body.aboutMe);
  } else {
    fields.interests = body.interests;
    fields.motivations = body.motivations;
    fields.career_goals = body.careerGoals;
    fields.career_goals_other = orNull(body.careerGoalsOther);
    fields.success_values = body.successValues;
    fields.success_other = orNull(body.successOther);
    fields.opportunity_values = body.opportunityValues;
    fields.opportunity_other = orNull(body.opportunityOther);
    fields.about_me = orNull(body.aboutMe);
  }

  const { error: updateError } = await admin.from('user_profiles').update(fields).eq('id', user.id);
  if (updateError) {
    console.error('[onboarding] profile update', updateError);
    return NextResponse.json({ error: 'Could not save your profile.' }, { status: 500 });
  }

  // Keep the name in auth metadata too; the dashboard sidebar reads it.
  const { error: metaError } = await admin.auth.admin.updateUserById(user.id, {
    user_metadata: { full_name: body.fullName },
  });
  if (metaError) console.error('[onboarding] auth metadata update', metaError);

  const home = `/dashboard/${role}`;
  // Free: no membership; access lasts until the join code expires.
  if (!plan) {
    return NextResponse.json({ redirect: home });
  }
  if (!isPaidPlan(plan)) {
    await activateSubscription({ userId: user.id, planId: plan.id });
    return NextResponse.json({ redirect: home });
  }

  // Paid: onboarding is done; the client starts Stripe Checkout next.
  return NextResponse.json({ next: 'checkout', planId: plan.id, cycle, home });
}
