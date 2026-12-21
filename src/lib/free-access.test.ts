import { describe, expect, it } from 'vitest';
import { freeAccessState, grantEnd, membershipIsCurrent } from './free-access';

const now = new Date('2026-12-18T12:00:00Z');
const active = (expires_at: string | null) => ({ status: 'active', expires_at });

describe('membershipIsCurrent', () => {
  it('counts an active membership with no end', () => {
    expect(membershipIsCurrent(active(null), now)).toBe(true);
  });
  it('counts one that ends later', () => {
    expect(membershipIsCurrent(active('2027-01-01T00:00:00Z'), now)).toBe(true);
  });
  it('does not count one that has ended', () => {
    expect(membershipIsCurrent(active('2026-12-01T00:00:00Z'), now)).toBe(false);
  });
  it('does not count a cancelled one', () => {
    expect(membershipIsCurrent({ status: 'cancelled', expires_at: null }, now)).toBe(false);
  });
  it('does not count no membership', () => {
    expect(membershipIsCurrent(null, now)).toBe(false);
  });
});

describe('freeAccessState', () => {
  it('never limits admins', () => {
    expect(freeAccessState('admin', '2026-01-01T00:00:00Z', null, now).kind).toBe('exempt');
  });
  it('a current membership wins over an ended free period', () => {
    const s = freeAccessState('mentee', '2026-12-01T00:00:00Z', active('2027-06-01T00:00:00Z'), now);
    expect(s).toEqual({ kind: 'member', until: '2027-06-01T00:00:00Z' });
  });
  it('free with no end date never expires', () => {
    expect(freeAccessState('mentee', null, null, now)).toEqual({
      kind: 'free',
      until: null,
      endingSoon: false,
    });
  });
  it('free and far from the end', () => {
    const s = freeAccessState('mentor', '2027-03-01T00:00:00Z', null, now);
    expect(s).toMatchObject({ kind: 'free', endingSoon: false });
  });
  it('warns in the last two weeks', () => {
    const s = freeAccessState('mentee', '2026-12-28T00:00:00Z', null, now);
    expect(s).toMatchObject({ kind: 'free', endingSoon: true });
  });
  it('expires once the end passes with no membership', () => {
    const s = freeAccessState('mentee', '2026-12-18T11:59:59Z', null, now);
    expect(s).toEqual({ kind: 'expired', endedAt: '2026-12-18T11:59:59Z' });
  });
  it('expires when a granted membership has also ended', () => {
    const s = freeAccessState('mentee', '2026-11-01T00:00:00Z', active('2026-12-10T00:00:00Z'), now);
    expect(s.kind).toBe('expired');
  });
});

describe('grantEnd', () => {
  it('adds months', () => {
    expect(grantEnd('3m', undefined, now)).toEqual({ ok: true, until: '2027-03-18T12:00:00.000Z' });
  });
  it('stops at the end of a short month', () => {
    const r = grantEnd('1m', undefined, new Date('2027-01-31T10:00:00Z'));
    expect(r).toEqual({ ok: true, until: '2027-02-28T10:00:00.000Z' });
  });
  it('no end', () => {
    expect(grantEnd('forever', undefined, now)).toEqual({ ok: true, until: null });
  });
  it('runs to the end of a chosen day', () => {
    expect(grantEnd('date', '2027-05-01', now)).toEqual({ ok: true, until: '2027-05-01T23:59:59.000Z' });
  });
  it('rejects a past date', () => {
    expect(grantEnd('date', '2026-12-01', now).ok).toBe(false);
  });
  it('rejects a missing date', () => {
    expect(grantEnd('date', undefined, now).ok).toBe(false);
  });
});
