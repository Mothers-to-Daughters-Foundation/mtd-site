import { describe, expect, it } from 'vitest';
import { isDisabledPath } from './features';

describe('isDisabledPath', () => {
  it.each([
    '/dashboard/messages',
    '/dashboard/mentee/sessions',
    '/dashboard/mentor/availability',
    '/dashboard/sessions/123',
    '/dashboard/availability',
  ])('blocks %s', (p) => expect(isDisabledPath(p)).toBe(true));
  it.each(['/dashboard/mentee', '/dashboard/mentor/mentees', '/dashboard/mentee/profile', '/events'])(
    'allows %s',
    (p) => expect(isDisabledPath(p)).toBe(false)
  );
});

describe('AI matching switch', () => {
  it('is off for launch', async () => {
    const { FEATURES } = await import('./features');
    expect(FEATURES.aiMatching).toBe(false);
  });
});
