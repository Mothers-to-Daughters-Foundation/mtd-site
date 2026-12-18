import { describe, it, expect } from 'vitest';
import { needsOnboarding } from './onboarding';

describe('needsOnboarding', () => {
  it('is true for a mentee or mentor who has not completed onboarding', () => {
    expect(needsOnboarding('mentee', false)).toBe(true);
    expect(needsOnboarding('mentor', false)).toBe(true);
  });
  it('is false once onboarding is done', () => {
    expect(needsOnboarding('mentee', true)).toBe(false);
    expect(needsOnboarding('mentor', true)).toBe(false);
  });
  it('is false for admins', () => {
    expect(needsOnboarding('admin', false)).toBe(false);
  });
});
