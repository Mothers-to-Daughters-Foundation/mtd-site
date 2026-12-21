import { describe, expect, it } from 'vitest';
import {
  formatPhone,
  normalizeTelegram,
  parsePhone,
  phoneProblem,
  telHref,
  whatsappHref,
} from './contact';

describe('parsePhone', () => {
  it('reads the stored format', () => {
    expect(parsePhone('+234 8031234567')).toEqual({ code: '234', number: '8031234567' });
  });
  it('prefers the longer Caribbean code', () => {
    expect(parsePhone('+18765551234')).toEqual({ code: '1876', number: '5551234' });
  });
  it('keeps a spaced +1 number as Canada / US', () => {
    expect(parsePhone('+1 4165550123')).toEqual({ code: '1', number: '4165550123' });
  });
  it('defaults old free-typed numbers to +1', () => {
    expect(parsePhone('(416) 555-0123')).toEqual({ code: '1', number: '4165550123' });
  });
  it('handles empty', () => {
    expect(parsePhone(null)).toEqual({ code: '1', number: '' });
  });
});

describe('formatPhone', () => {
  it('joins code and digits', () => {
    expect(formatPhone({ code: '44', number: '7700 900123' })).toBe('+44 7700900123');
  });
  it('is empty without a number', () => {
    expect(formatPhone({ code: '44', number: '' })).toBe('');
  });
});

describe('phoneProblem', () => {
  it('allows empty', () => expect(phoneProblem({ code: '1', number: '' })).toBe(''));
  it('rejects too short', () => expect(phoneProblem({ code: '1', number: '12' })).not.toBe(''));
  it('accepts a normal number', () => expect(phoneProblem({ code: '1', number: '4165550123' })).toBe(''));
});

describe('links', () => {
  it('tel and WhatsApp use digits only', () => {
    expect(telHref('+234 8031234567')).toBe('tel:+2348031234567');
    expect(whatsappHref('+234 8031234567')).toBe('https://wa.me/2348031234567');
  });
});

describe('normalizeTelegram', () => {
  it('strips @', () => expect(normalizeTelegram('@amara_lewis')).toBe('amara_lewis'));
  it('reads a t.me link', () => expect(normalizeTelegram('https://t.me/amara_lewis')).toBe('amara_lewis'));
  it('rejects short or odd names', () => {
    expect(normalizeTelegram('abc')).toBe('');
    expect(normalizeTelegram('bad name!')).toBe('');
  });
});
