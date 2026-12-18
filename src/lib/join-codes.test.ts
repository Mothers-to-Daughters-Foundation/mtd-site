import { describe, expect, it } from 'vitest';
import { generateJoinCode, joinCodeStatus, normalizeJoinCode, type JoinCode } from './join-codes';

const base: JoinCode = {
  id: '1',
  code: 'ABCD-EFGH',
  role: 'mentee',
  label: null,
  max_uses: null,
  uses: 0,
  expires_at: null,
  revoked_at: null,
  created_by: null,
  created_at: '2026-12-01T00:00:00Z',
};
const now = new Date('2026-12-18T12:00:00Z');

describe('generateJoinCode', () => {
  it('makes XXXX-XXXX codes without look-alike characters', () => {
    const codes = new Set(Array.from({ length: 200 }, generateJoinCode));
    expect(codes.size).toBe(200);
    for (const c of codes) expect(c).toMatch(/^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
  });
});

describe('normalizeJoinCode', () => {
  it('ignores case, spaces and dashes', () => {
    expect(normalizeJoinCode(' abcd efgh ')).toBe('ABCDEFGH');
    expect(normalizeJoinCode('ab-cd-ef-gh')).toBe('ABCDEFGH');
  });
});

describe('joinCodeStatus', () => {
  it('is active with no limits', () => {
    expect(joinCodeStatus(base, now)).toBe('active');
  });
  it('is used up at its limit', () => {
    expect(joinCodeStatus({ ...base, max_uses: 3, uses: 2 }, now)).toBe('active');
    expect(joinCodeStatus({ ...base, max_uses: 3, uses: 3 }, now)).toBe('used_up');
  });
  it('expires', () => {
    expect(joinCodeStatus({ ...base, expires_at: '2026-12-18T11:59:59Z' }, now)).toBe('expired');
    expect(joinCodeStatus({ ...base, expires_at: '2026-12-19T00:00:00Z' }, now)).toBe('active');
  });
  it('revoked wins over everything', () => {
    expect(joinCodeStatus({ ...base, revoked_at: '2026-12-10T00:00:00Z', max_uses: 1, uses: 1 }, now)).toBe('revoked');
  });
});
