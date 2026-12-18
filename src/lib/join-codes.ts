import { randomInt } from 'crypto';

/** No 0/O, 1/I/L: codes are read aloud and typed from screenshots. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export interface JoinCode {
  id: string;
  code: string;
  role: 'mentee' | 'mentor';
  label: string | null;
  max_uses: number | null;
  uses: number;
  expires_at: string | null;
  revoked_at: string | null;
  created_by: string | null;
  created_at: string;
}

export type JoinCodeStatus = 'active' | 'used_up' | 'expired' | 'revoked';

/** A new random code like "K7PX-M3QD" (8 characters, about 850 billion options). */
export function generateJoinCode(): string {
  let raw = '';
  for (let i = 0; i < 8; i++) raw += ALPHABET[randomInt(ALPHABET.length)];
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

/** What a person typed, made comparable: upper case, no spaces or dashes. */
export function normalizeJoinCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function joinCodeStatus(code: JoinCode, now: Date = new Date()): JoinCodeStatus {
  if (code.revoked_at) return 'revoked';
  if (code.expires_at && new Date(code.expires_at).getTime() <= now.getTime()) return 'expired';
  if (code.max_uses !== null && code.uses >= code.max_uses) return 'used_up';
  return 'active';
}
