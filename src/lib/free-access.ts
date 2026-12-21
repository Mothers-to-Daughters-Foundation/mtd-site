/**
 * Free access: a member who signs up without paying can use the site until
 * their join code's expiry (saved as user_profiles.free_until). A current
 * membership, paid or granted by an admin, overrides it. Once free access
 * ends with no membership, the account is deactivated. Pure, no I/O.
 */

export type FreeAccessSubscription = {
  status: string;
  expires_at: string | null;
} | null;

export type FreeAccessState =
  /** Admins: never limited. */
  | { kind: 'exempt' }
  /** Has a current membership (paid or granted). */
  | { kind: 'member'; until: string | null }
  /** On free access. until = null means it never ends. */
  | { kind: 'free'; until: string | null; endingSoon: boolean }
  /** Free access has ended and there is no membership. */
  | { kind: 'expired'; endedAt: string };

/** Days before the end when members start seeing a warning. */
export const FREE_WARNING_DAYS = 14;

const DAY_MS = 24 * 60 * 60 * 1000;

/** A membership counts while it is active (or a trial) and not past its end. */
export function membershipIsCurrent(sub: FreeAccessSubscription, now: Date): boolean {
  if (!sub) return false;
  if (sub.status !== 'active' && sub.status !== 'trial') return false;
  return !sub.expires_at || new Date(sub.expires_at).getTime() > now.getTime();
}

export function freeAccessState(
  role: string,
  freeUntil: string | null,
  sub: FreeAccessSubscription,
  now: Date
): FreeAccessState {
  if (role === 'admin') return { kind: 'exempt' };
  if (membershipIsCurrent(sub, now)) {
    return { kind: 'member', until: sub?.expires_at ?? null };
  }
  if (!freeUntil) return { kind: 'free', until: null, endingSoon: false };
  const end = new Date(freeUntil).getTime();
  if (end <= now.getTime()) return { kind: 'expired', endedAt: freeUntil };
  return {
    kind: 'free',
    until: freeUntil,
    endingSoon: end - now.getTime() <= FREE_WARNING_DAYS * DAY_MS,
  };
}

/** Durations offered when an admin grants a membership. */
export const GRANT_DURATIONS = [
  { value: '1m', label: '1 month', months: 1 },
  { value: '3m', label: '3 months', months: 3 },
  { value: '6m', label: '6 months', months: 6 },
  { value: '12m', label: '1 year', months: 12 },
] as const;

export type GrantDuration = (typeof GRANT_DURATIONS)[number]['value'] | 'date' | 'forever';

/**
 * End of a grant: months from now, the end of a chosen day (UTC), or null for
 * no end. Returns an error message for a date that isn't in the future.
 */
export function grantEnd(
  duration: GrantDuration,
  date: string | undefined,
  now: Date
): { ok: true; until: string | null } | { ok: false; error: string } {
  if (duration === 'forever') return { ok: true, until: null };
  if (duration === 'date') {
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return { ok: false, error: 'Pick an end date.' };
    }
    const end = new Date(`${date}T23:59:59.000Z`);
    if (Number.isNaN(end.getTime())) return { ok: false, error: 'Pick an end date.' };
    if (end.getTime() <= now.getTime()) {
      return { ok: false, error: 'The end date must be in the future.' };
    }
    return { ok: true, until: end.toISOString() };
  }
  const option = GRANT_DURATIONS.find((d) => d.value === duration);
  if (!option) return { ok: false, error: 'Choose how long the membership lasts.' };
  const end = new Date(now);
  const day = end.getUTCDate();
  end.setUTCMonth(end.getUTCMonth() + option.months);
  // Jan 31 + 1 month would roll into March; stop at the month's last day.
  if (end.getUTCDate() !== day) end.setUTCDate(0);
  return { ok: true, until: end.toISOString() };
}
