'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BUSINESS_EXPERIENCE_OPTIONS,
  CAREER_GOAL_OPTIONS,
  INTEREST_OPTIONS,
  MOTIVATION_OPTIONS,
  OPPORTUNITY_OPTIONS,
  SUCCESS_OPTIONS,
  type Option,
} from '@/lib/onboarding-options';
import { MIN_MEMBER_AGE, checkAge } from '@/lib/age';
import { formatPrice } from '@/lib/plan-eligibility';
import styles from './onboarding.module.css';

type Role = 'mentee' | 'mentor';
type Cycle = 'monthly' | 'yearly';

type Plan = {
  _id: string;
  name: string;
  description: string;
  pricePerMonth: number;
  pricePerYear: number;
  billing: Cycle[];
  ageLabel: string | null;
};

type Answers = {
  fullName: string;
  dateOfBirth: string;
  interests: string[];
  motivations: string[];
  careerGoals: string[];
  careerGoalsOther: string;
  successValues: string[];
  successOther: string;
  opportunityValues: string[];
  opportunityOther: string;
  businessExperience: string;
  aboutMe: string;
  expertise: string;
  planId: string;
  billingCycle: Cycle | '';
};

type ListKey = 'interests' | 'motivations' | 'careerGoals' | 'successValues' | 'opportunityValues';
type TextKey = 'careerGoalsOther' | 'successOther' | 'opportunityOther' | 'aboutMe' | 'expertise';

type Step =
  | { id: 'intro' }
  | { id: 'name' }
  | { id: 'birthdate' }
  | {
      id: ListKey;
      title: (first: string) => string;
      help: string;
      options: Option[];
      other?: TextKey;
      otherPlaceholder?: string;
      allowCustom?: boolean;
      compact?: boolean;
    }
  | { id: 'experience' }
  | { id: 'expertise' }
  | { id: 'about' }
  | { id: 'plan' };

const MENTEE_STEPS: Step[] = [
  { id: 'intro' },
  { id: 'name' },
  { id: 'birthdate' },
  {
    id: 'interests',
    title: (first) => `Nice to meet you${first ? `, ${first}` : ''}! What are your interests?`,
    help: 'Select as many as you’d like.',
    options: INTEREST_OPTIONS,
    allowCustom: true,
    compact: true,
  },
  {
    id: 'motivations',
    title: () => 'What are your primary motivations for exploring Mothers to Daughters?',
    help: 'Select all that apply.',
    options: MOTIVATION_OPTIONS,
  },
  {
    id: 'careerGoals',
    title: () => 'What are your career goals?',
    help: 'Select all that apply, and add your own if you like.',
    options: CAREER_GOAL_OPTIONS,
    other: 'careerGoalsOther',
    otherPlaceholder: 'Anything else you’re working toward? (optional)',
  },
  {
    id: 'successValues',
    title: () => 'What does success mean to you?',
    help: 'Select all that apply, and add your own if you like.',
    options: SUCCESS_OPTIONS,
    other: 'successOther',
    otherPlaceholder: 'In your own words… (optional)',
  },
  {
    id: 'opportunityValues',
    title: () => 'What do you look for in your next career opportunity?',
    help: 'Select all that apply, and add your own if you like.',
    options: OPPORTUNITY_OPTIONS,
    other: 'opportunityOther',
    otherPlaceholder: 'Something else that matters to you? (optional)',
  },
  { id: 'experience' },
  { id: 'about' },
  { id: 'plan' },
];

// Mentors: the areas they mentor in are saved as career areas.
const MENTOR_STEPS: Step[] = [
  { id: 'intro' },
  { id: 'name' },
  { id: 'birthdate' },
  {
    id: 'interests',
    title: (first) => `Welcome${first ? `, ${first}` : ''}! Which areas can you mentor in?`,
    help: 'Select as many as you’d like. We use these to match you with mentees.',
    options: INTEREST_OPTIONS,
    allowCustom: true,
    compact: true,
  },
  { id: 'expertise' },
  { id: 'experience' },
  { id: 'about' },
  { id: 'plan' },
];

/** The plan step's "continue free" choice. */
const FREE = 'free';

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
}

export default function OnboardingForm({
  initialName = '',
  role = 'mentee',
}: {
  initialName?: string;
  role?: Role;
}) {
  const STEPS = role === 'mentor' ? MENTOR_STEPS : MENTEE_STEPS;
  const QUESTION_COUNT = STEPS.length - 1; // the intro isn't numbered
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Answers>({
    fullName: initialName,
    dateOfBirth: '',
    interests: [],
    motivations: [],
    careerGoals: [],
    careerGoalsOther: '',
    successValues: [],
    successOther: '',
    opportunityValues: [],
    opportunityOther: '',
    businessExperience: '',
    aboutMe: '',
    expertise: '',
    planId: '',
    billingCycle: '',
  });
  const [customInterest, setCustomInterest] = useState('');
  const [plans, setPlans] = useState<Plan[] | null>(null);
  // When free access ends if they don't pay (their join code's expiry).
  const [freeUntil, setFreeUntil] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const focusRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null);

  const step = STEPS[index];
  const first = answers.fullName.trim().split(/\s+/)[0] ?? '';

  // Plans depend on role and age group, so load them for the birth date given.
  const dob = answers.dateOfBirth;
  useEffect(() => {
    if (step.id !== 'plan') return;
    setPlans(null);
    fetch(`/api/subscriptions/plans?dob=${encodeURIComponent(dob)}`)
      .then((r) => (r.ok ? r.json() : { plans: [] }))
      .then((data) => {
        setFreeUntil(typeof data.freeUntil === 'string' ? data.freeUntil : null);
        setPlans(Array.isArray(data.plans) ? data.plans : []);
      })
      .catch(() => setPlans([]));
  }, [step.id, dob]);

  const choosePlan = useCallback((plan: Plan) => {
    setAnswers((a) => ({
      ...a,
      planId: plan._id,
      billingCycle: plan.billing.includes(a.billingCycle as Cycle)
        ? a.billingCycle
        : plan.billing[0] ?? '',
    }));
  }, []);
  const chosenPlan = plans?.find((p) => p._id === answers.planId);
  const stayFree = answers.planId === FREE;
  const chooseFree = useCallback(() => {
    setAnswers((a) => ({ ...a, planId: FREE, billingCycle: '' }));
  }, []);

  // Focus the text box of each text step as it appears.
  useEffect(() => {
    setError('');
    const t = setTimeout(() => focusRef.current?.focus(), 50);
    return () => clearTimeout(t);
  }, [index]);

  const set = <K extends keyof Answers>(key: K, value: Answers[K]) =>
    setAnswers((a) => ({ ...a, [key]: value }));

  const toggle = useCallback((key: ListKey, value: string) => {
    setAnswers((a) => ({
      ...a,
      [key]: a[key].includes(value) ? a[key].filter((v) => v !== value) : [...a[key], value],
    }));
  }, []);

  function addCustomInterest() {
    const v = customInterest.trim();
    if (v && !answers.interests.includes(v)) toggle('interests', v);
    setCustomInterest('');
  }

  const validate = useCallback((): string => {
    switch (step.id) {
      case 'name':
        return answers.fullName.trim() ? '' : 'Please tell us your name.';
      case 'birthdate': {
        const age = checkAge(answers.dateOfBirth);
        return age.ok ? '' : age.message;
      }
      case 'interests':
        return answers.interests.length ? '' : 'Pick at least one interest.';
      case 'motivations':
        return answers.motivations.length ? '' : 'Pick at least one.';
      case 'careerGoals':
      case 'successValues':
      case 'opportunityValues':
        return answers[step.id].length || (step.other && answers[step.other].trim())
          ? ''
          : 'Pick at least one, or describe your own.';
      case 'experience':
        return answers.businessExperience ? '' : 'Choose one.';
      case 'expertise':
        return answers.expertise.trim() ? '' : 'Tell us what you can help with.';
      case 'plan':
        if (stayFree) return '';
        if (!answers.planId || !chosenPlan) return 'Choose a plan.';
        return chosenPlan.billing.length && !answers.billingCycle ? 'Choose annual or monthly.' : '';
      default:
        return '';
    }
  }, [answers, step, chosenPlan, stayFree]);

  const submit = useCallback(async () => {
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...answers,
          fullName: answers.fullName.trim(),
          billingCycle: answers.billingCycle || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Something went wrong.');
        setSaving(false);
        return;
      }
      if (data.redirect) {
        window.location.href = data.redirect;
        return;
      }
      if (data.next === 'checkout') {
        const c = await fetch('/api/subscriptions/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tierId: data.planId, cycle: data.cycle }),
        });
        const cd = await c.json().catch(() => ({}));
        // Checkout returns Stripe's payment page ({ url }). If that fails, the
        // Membership page lets them try again.
        window.location.href = (c.ok && cd.url) || `/dashboard/${role}/subscription`;
        return;
      }
      window.location.href = `/dashboard/${role}`;
    } catch {
      setError('Something went wrong. Please try again.');
      setSaving(false);
    }
  }, [answers, role]);

  const next = useCallback(() => {
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    if (index === STEPS.length - 1) {
      void submit();
    } else {
      setIndex((i) => i + 1);
    }
  }, [index, submit, validate, STEPS.length]);

  const back = () => setIndex((i) => Math.max(0, i - 1));

  // Typeform-style keys: Enter continues, letters pick options.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (saving) return;
      const typing = isTyping(e.target);
      if (e.key === 'Enter') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT') return; // the form's own submit handles it
        if (tag === 'TEXTAREA' && !(e.metaKey || e.ctrlKey)) return; // new line
        e.preventDefault();
        next();
        return;
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1) return;
      const i = LETTERS.indexOf(e.key.toUpperCase());
      if (i < 0) return;
      if ('options' in step && i < step.options.length) {
        toggle(step.id, step.options[i].value);
      } else if (step.id === 'experience' && i < BUSINESS_EXPERIENCE_OPTIONS.length) {
        setAnswers((a) => ({ ...a, businessExperience: BUSINESS_EXPERIENCE_OPTIONS[i] }));
      } else if (step.id === 'plan' && plans && i < plans.length) {
        choosePlan(plans[i]);
      } else if (step.id === 'plan' && plans && i === plans.length) {
        chooseFree();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, plans, saving, step, toggle, choosePlan, chooseFree]);

  const customInterests = useMemo(
    () => answers.interests.filter((v) => !INTEREST_OPTIONS.some((o) => o.value === v)),
    [answers.interests]
  );

  const progress = Math.round((index / (STEPS.length - 1)) * 100);
  const isLast = index === STEPS.length - 1;

  return (
    <div className={styles.shell}>
      <div className={styles.progress} aria-hidden="true">
        <div className={styles.progressBar} style={{ width: `${progress}%` }} />
      </div>

      <form
        className={styles.stage}
        onSubmit={(e) => {
          e.preventDefault();
          next();
        }}
        aria-live="polite"
      >
        <div key={step.id} className={styles.step}>
          {step.id === 'intro' ? (
            <div className={styles.intro}>
              <p className={styles.introKicker}>Mothers to Daughters</p>
              <h1 className={styles.introTitle}>Let&apos;s get to know you a little more!</h1>
              <p className={styles.help}>
                {role === 'mentor'
                  ? 'A few quick questions help us match you with the right mentees. It takes about three minutes.'
                  : 'A few quick questions help us pair you with the right mentor. It takes about three minutes.'}
              </p>
            </div>
          ) : (
            <p className={styles.counter}>
              {index} <span aria-hidden="true">→</span>
              <span className={styles.srOnly}> of {QUESTION_COUNT}</span>
            </p>
          )}

          {step.id === 'name' && (
            <>
              <label htmlFor="ob-name" className={styles.question}>
                First thing&apos;s first: what is your full name?
              </label>
              <input
                id="ob-name"
                ref={focusRef}
                className={styles.lineInput}
                value={answers.fullName}
                onChange={(e) => set('fullName', e.target.value)}
                placeholder="Type your answer here…"
                autoComplete="name"
                maxLength={120}
              />
            </>
          )}

          {step.id === 'birthdate' && (
            <>
              <label htmlFor="ob-dob" className={styles.question}>
                Thanks{first ? `, ${first}` : ''}! What is your date of birth?
              </label>
              <p className={styles.help}>
                Required. Members must be {MIN_MEMBER_AGE} or older, and membership prices depend
                on your age group. We only keep your birth year.
              </p>
              <input
                id="ob-dob"
                ref={focusRef}
                type="date"
                className={styles.lineInput}
                value={answers.dateOfBirth}
                onChange={(e) => set('dateOfBirth', e.target.value)}
                max={new Date().toISOString().slice(0, 10)}
                required
                aria-required="true"
                autoComplete="bday"
              />
            </>
          )}

          {'options' in step && (
            <fieldset className={styles.fieldset}>
              <legend className={styles.question}>{step.title(first)}</legend>
              <p className={styles.help}>{step.help}</p>
              <div className={`${styles.options} ${step.compact ? styles.optionsGrid : ''}`}>
                {step.options.map((o, i) => {
                  const on = answers[step.id].includes(o.value);
                  return (
                    <button
                      type="button"
                      key={o.value}
                      className={`${styles.option} ${on ? styles.optionOn : ''}`}
                      aria-pressed={on}
                      onClick={() => toggle(step.id, o.value)}
                    >
                      <span className={styles.key} aria-hidden="true">
                        {LETTERS[i]}
                      </span>
                      <span className={styles.emoji} aria-hidden="true">
                        {o.emoji}
                      </span>
                      <span className={styles.optionLabel}>{o.label}</span>
                      {on && (
                        <span className={styles.check} aria-hidden="true">
                          ✓
                        </span>
                      )}
                    </button>
                  );
                })}
                {step.allowCustom &&
                  customInterests.map((v) => (
                    <button
                      type="button"
                      key={v}
                      className={`${styles.option} ${styles.optionOn}`}
                      aria-pressed
                      onClick={() => toggle('interests', v)}
                    >
                      <span className={styles.emoji} aria-hidden="true">
                        ✨
                      </span>
                      <span className={styles.optionLabel}>{v}</span>
                      <span className={styles.check} aria-hidden="true">
                        ✕
                      </span>
                    </button>
                  ))}
              </div>

              {step.allowCustom && (
                <div className={styles.addRow}>
                  <input
                    className={styles.lineInput}
                    value={customInterest}
                    data-custom="true"
                    onChange={(e) => setCustomInterest(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addCustomInterest();
                      }
                    }}
                    placeholder="Something else? Type it and press Enter"
                    aria-label="Add your own interest"
                    maxLength={60}
                  />
                </div>
              )}

              {step.other && (
                <textarea
                  className={styles.textArea}
                  value={answers[step.other]}
                  onChange={(e) => set(step.other!, e.target.value)}
                  placeholder={step.otherPlaceholder}
                  aria-label={step.otherPlaceholder}
                  rows={2}
                  maxLength={500}
                />
              )}
            </fieldset>
          )}

          {step.id === 'experience' && (
            <fieldset className={styles.fieldset}>
              <legend className={styles.question}>
                How many years of business or work experience do you have?
              </legend>
              <div className={styles.options}>
                {BUSINESS_EXPERIENCE_OPTIONS.map((o, i) => {
                  const on = answers.businessExperience === o;
                  return (
                    <button
                      type="button"
                      key={o}
                      className={`${styles.option} ${on ? styles.optionOn : ''}`}
                      aria-pressed={on}
                      onClick={() => set('businessExperience', o)}
                    >
                      <span className={styles.key} aria-hidden="true">
                        {LETTERS[i]}
                      </span>
                      <span className={styles.optionLabel}>{o}</span>
                      {on && (
                        <span className={styles.check} aria-hidden="true">
                          ✓
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          {step.id === 'expertise' && (
            <>
              <label htmlFor="ob-expertise" className={styles.question}>
                What can you help mentees with?
              </label>
              <p className={styles.help}>
                A sentence or two, e.g. pricing a first product, moving into leadership, raising
                funds.
              </p>
              <textarea
                id="ob-expertise"
                ref={focusRef}
                className={styles.textArea}
                value={answers.expertise}
                onChange={(e) => set('expertise', e.target.value)}
                placeholder="Type your answer here…"
                rows={3}
                maxLength={1000}
              />
              <p className={styles.hintSmall}>Press Ctrl + Enter (⌘ + Enter on Mac) to continue.</p>
            </>
          )}

          {step.id === 'about' && (
            <>
              <label htmlFor="ob-about" className={styles.question}>
                {role === 'mentor'
                  ? 'Write a short bio for your mentees.'
                  : 'Is there anything else you’d like us to know about you?'}
              </label>
              <p className={styles.help}>Optional. Share as much or as little as you like.</p>
              <textarea
                id="ob-about"
                ref={focusRef}
                className={styles.textArea}
                value={answers.aboutMe}
                onChange={(e) => set('aboutMe', e.target.value)}
                placeholder="Type your answer here…"
                rows={4}
                maxLength={2000}
              />
              <p className={styles.hintSmall}>Press Ctrl + Enter (⌘ + Enter on Mac) to continue.</p>
            </>
          )}

          {step.id === 'plan' && (
            <fieldset className={styles.fieldset}>
              <legend className={styles.question}>Last step: choose your membership</legend>
              <p className={styles.help}>
                {(() => {
                  const age = checkAge(answers.dateOfBirth);
                  return age.ok
                    ? role === 'mentor'
                      ? 'These are the mentor memberships. Annual is the best value; monthly is the flexible option.'
                      : `These are the plans for mentees your age (${age.age}). Annual is the best value; monthly is the flexible option.`
                    : 'Plans depend on your age group.';
                })()}
              </p>
              {plans === null && <p className={styles.help}>Loading plans…</p>}
              {plans?.length === 0 && (
                <p className={styles.help}>
                  No paid plan matches your age group yet. You can continue free, and the M2D
                  team at connect@motherstodaughters.org can help you choose a membership.
                </p>
              )}
              <div className={styles.plans}>
                {plans?.map((p, i) => {
                  const on = answers.planId === p._id;
                  return (
                    <button
                      type="button"
                      key={p._id}
                      className={`${styles.planCard} ${on ? styles.optionOn : ''}`}
                      aria-pressed={on}
                      onClick={() => choosePlan(p)}
                    >
                      <span className={styles.key} aria-hidden="true">
                        {LETTERS[i]}
                      </span>
                      {p.ageLabel && <span className={styles.planAge}>{p.ageLabel}</span>}
                      <span className={styles.planName}>{p.name}</span>
                      <span className={styles.planPrice}>
                        {p.pricePerYear > 0
                          ? `${formatPrice(p.pricePerYear)}/year`
                          : p.pricePerMonth > 0
                            ? `${formatPrice(p.pricePerMonth)}/month`
                            : 'Free'}
                        {p.pricePerYear > 0 && p.pricePerMonth > 0 && (
                          <span className={styles.planAlt}>
                            {' '}
                            or {formatPrice(p.pricePerMonth)}/month
                          </span>
                        )}
                        {p.pricePerYear > 0 && !(p.pricePerMonth > 0) && (
                          <span className={styles.planAlt}> · annual only</span>
                        )}
                      </span>
                      {p.description && <span className={styles.planDesc}>{p.description}</span>}
                    </button>
                  );
                })}
                {plans && (
                  <button
                    type="button"
                    className={`${styles.planCard} ${styles.planFree} ${stayFree ? styles.optionOn : ''}`}
                    aria-pressed={stayFree}
                    onClick={chooseFree}
                  >
                    <span className={styles.key} aria-hidden="true">
                      {LETTERS[plans.length]}
                    </span>
                    <span className={styles.planName}>Continue free for now</span>
                    <span className={styles.planPrice}>$0</span>
                    <span className={styles.planDesc}>
                      {freeUntil
                        ? `Your free access lasts until ${formatDate(freeUntil)}, when your join code expires. Choose a membership before then to keep your account; after that date it is deactivated.`
                        : 'Your join code has no end date, so free access does not expire. You can choose a membership any time.'}
                    </span>
                  </button>
                )}
              </div>

              {chosenPlan && chosenPlan.billing.length > 1 && (
                <div className={styles.cycleRow} role="radiogroup" aria-label="How would you like to pay?">
                  {chosenPlan.billing.map((cycle) => {
                    const on = answers.billingCycle === cycle;
                    return (
                      <button
                        type="button"
                        key={cycle}
                        role="radio"
                        aria-checked={on}
                        className={`${styles.cycle} ${on ? styles.optionOn : ''}`}
                        onClick={() => set('billingCycle', cycle)}
                      >
                        {cycle === 'yearly'
                          ? `Annual: ${formatPrice(chosenPlan.pricePerYear)}/year (best value)`
                          : `Monthly: ${formatPrice(chosenPlan.pricePerMonth)}/month`}
                      </button>
                    );
                  })}
                </div>
              )}
            </fieldset>
          )}

          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}

          <div className={styles.actions}>
            <button type="submit" className={styles.ok} disabled={saving}>
              {step.id === 'intro'
                ? 'Let’s go'
                : isLast
                  ? saving
                    ? 'Saving…'
                    : 'Finish'
                  : 'OK ✓'}
            </button>
            <span className={styles.enterHint}>
              press <strong>Enter ↵</strong>
            </span>
          </div>
        </div>
      </form>

      {index > 0 && (
        <div className={styles.nav}>
          <button type="button" onClick={back} aria-label="Previous question" disabled={saving}>
            ↑
          </button>
          <button type="button" onClick={next} aria-label="Next question" disabled={saving}>
            ↓
          </button>
        </div>
      )}
    </div>
  );
}
