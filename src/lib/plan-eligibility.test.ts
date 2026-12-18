import { describe, expect, it } from 'vitest';
import {
  ageRangeLabel,
  billingOptions,
  formatPrice,
  isPaidPlan,
  planFitsMember,
  possibleAges,
  priceFor,
} from './plan-eligibility';

// The November 2026 playbook plans (standard rates, cents).
const young = { audience: 'mentee', min_age: 18, max_age: 29, monthly_price: 3000, yearly_price: 30000 };
const thirties = { audience: 'mentee', min_age: 30, max_age: 39, monthly_price: 6000, yearly_price: 60000 };
const mentor = { audience: 'mentor', min_age: null, max_age: null, monthly_price: 10000, yearly_price: 100000 };
const patron = { audience: 'mentor', min_age: null, max_age: null, monthly_price: 0, yearly_price: 200000 };

describe('planFitsMember', () => {
  it('offers mentees only the plan for their age group', () => {
    expect(planFitsMember(young, 'mentee', [24])).toBe(true);
    expect(planFitsMember(thirties, 'mentee', [24])).toBe(false);
    expect(planFitsMember(young, 'mentee', [35])).toBe(false);
    expect(planFitsMember(thirties, 'mentee', [35])).toBe(true);
    expect(planFitsMember(young, 'mentee', [29])).toBe(true);
    expect(planFitsMember(thirties, 'mentee', [30])).toBe(true);
  });

  it('keeps mentor plans for mentors and mentee plans for mentees', () => {
    expect(planFitsMember(mentor, 'mentee', [45])).toBe(false);
    expect(planFitsMember(patron, 'mentor', [60])).toBe(true);
    expect(planFitsMember(young, 'mentor', [24])).toBe(false);
  });

  it('offers nothing without an age', () => {
    expect(planFitsMember(young, 'mentee', [])).toBe(false);
    expect(planFitsMember(mentor, 'mentor', [])).toBe(false);
  });

  it('lets a plan with no audience or ages fit anyone with an age', () => {
    expect(planFitsMember({ audience: null }, 'mentee', [50])).toBe(true);
  });

  it('allows either possible age when only the birth year is known', () => {
    // Born 1997, checked in 2027: she is 29 or 30.
    const ages = possibleAges(1997, new Date('2027-01-15T00:00:00Z'));
    expect(ages).toEqual([29, 30]);
    expect(planFitsMember(young, 'mentee', ages)).toBe(true);
    expect(planFitsMember(thirties, 'mentee', ages)).toBe(true);
    expect(possibleAges(null)).toEqual([]);
  });
});

describe('prices and billing', () => {
  it('treats annual-only plans as paid', () => {
    expect(isPaidPlan(patron)).toBe(true);
    expect(isPaidPlan({ monthly_price: 0, yearly_price: null })).toBe(false);
    expect(isPaidPlan(null)).toBe(false);
  });

  it('lists annual first, and only the cycles a plan has', () => {
    expect(billingOptions(young)).toEqual(['yearly', 'monthly']);
    expect(billingOptions(patron)).toEqual(['yearly']);
    expect(priceFor(young, 'yearly')).toBe(30000);
    expect(priceFor(young, 'monthly')).toBe(3000);
  });

  it('formats prices and age labels', () => {
    expect(formatPrice(100000)).toBe('$1,000');
    expect(formatPrice(2550)).toBe('$25.50');
    expect(ageRangeLabel(young)).toBe('Ages 18 to 29');
    expect(ageRangeLabel({ min_age: 40 })).toBe('Ages 40 and over');
    expect(ageRangeLabel(mentor)).toBeNull();
  });
});
