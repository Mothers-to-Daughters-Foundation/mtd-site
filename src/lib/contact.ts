/** M2D support inbox, shown on every page and in every contact card. */
export const SUPPORT_EMAIL = 'connect@motherstodaughters.org';

/**
 * Country calling codes offered in phone fields. Canada and the US share +1;
 * Caribbean numbers have their own longer codes, so they are listed too.
 */
export const COUNTRY_CODES: { code: string; label: string }[] = [
  { code: '1', label: 'Canada / US (+1)' },
  { code: '44', label: 'United Kingdom (+44)' },
  { code: '234', label: 'Nigeria (+234)' },
  { code: '233', label: 'Ghana (+233)' },
  { code: '254', label: 'Kenya (+254)' },
  { code: '27', label: 'South Africa (+27)' },
  { code: '237', label: 'Cameroon (+237)' },
  { code: '256', label: 'Uganda (+256)' },
  { code: '255', label: 'Tanzania (+255)' },
  { code: '250', label: 'Rwanda (+250)' },
  { code: '251', label: 'Ethiopia (+251)' },
  { code: '243', label: 'DR Congo (+243)' },
  { code: '225', label: "Côte d'Ivoire (+225)" },
  { code: '221', label: 'Senegal (+221)' },
  { code: '263', label: 'Zimbabwe (+263)' },
  { code: '260', label: 'Zambia (+260)' },
  { code: '20', label: 'Egypt (+20)' },
  { code: '212', label: 'Morocco (+212)' },
  { code: '1876', label: 'Jamaica (+1 876)' },
  { code: '1868', label: 'Trinidad and Tobago (+1 868)' },
  { code: '1246', label: 'Barbados (+1 246)' },
  { code: '509', label: 'Haiti (+509)' },
  { code: '33', label: 'France (+33)' },
  { code: '49', label: 'Germany (+49)' },
  { code: '31', label: 'Netherlands (+31)' },
  { code: '353', label: 'Ireland (+353)' },
  { code: '61', label: 'Australia (+61)' },
  { code: '91', label: 'India (+91)' },
  { code: '971', label: 'United Arab Emirates (+971)' },
  { code: '52', label: 'Mexico (+52)' },
  { code: '55', label: 'Brazil (+55)' },
];

export const DEFAULT_COUNTRY_CODE = '1';

export type PhoneParts = { code: string; number: string };

/** Keep digits only. */
export const digitsOnly = (s: string) => s.replace(/\D/g, '');

/**
 * Split a stored phone ("+234 8031234567", or an older free-typed value) into
 * a country code and the local digits. Unknown or missing codes fall back to
 * the default, keeping whatever digits were typed.
 */
export function parsePhone(stored: string | null | undefined): PhoneParts {
  const raw = (stored ?? '').trim();
  if (!raw) return { code: DEFAULT_COUNTRY_CODE, number: '' };
  const spaced = raw.match(/^\+(\d{1,4})\s+(.*)$/);
  if (spaced && COUNTRY_CODES.some((c) => c.code === spaced[1])) {
    return { code: spaced[1], number: digitsOnly(spaced[2]) };
  }
  const digits = digitsOnly(raw);
  if (raw.startsWith('+')) {
    // Longest code first, so +1876 is Jamaica and not +1.
    const match = [...COUNTRY_CODES]
      .sort((a, b) => b.code.length - a.code.length)
      .find((c) => digits.startsWith(c.code));
    if (match) return { code: match.code, number: digits.slice(match.code.length) };
  }
  return { code: DEFAULT_COUNTRY_CODE, number: digits };
}

/** Store as "+<code> <digits>", or '' when no number was given. */
export function formatPhone(parts: PhoneParts): string {
  const number = digitsOnly(parts.number);
  return number ? `+${parts.code} ${number}` : '';
}

/** A local number is 4 to 14 digits; empty is allowed (the field is optional). */
export function phoneProblem(parts: PhoneParts): string {
  const n = digitsOnly(parts.number).length;
  if (n === 0) return '';
  if (n < 4 || n > 14) return 'Enter the number without the country code, digits only.';
  return '';
}

/** tel: link for a stored phone. */
export const telHref = (stored: string) => `tel:+${digitsOnly(stored)}`;

/** WhatsApp chat link for a stored phone: wa.me takes the full number, digits only. */
export const whatsappHref = (stored: string) => `https://wa.me/${digitsOnly(stored)}`;

/**
 * Telegram usernames are 5 to 32 letters, digits or underscores. Accepts
 * "@name", "name" or a t.me link and returns the bare name, or '' if invalid.
 */
export function normalizeTelegram(input: string | null | undefined): string {
  const raw = (input ?? '').trim().replace(/^https?:\/\/(www\.)?t\.me\//i, '').replace(/^@/, '');
  return /^[A-Za-z0-9_]{5,32}$/.test(raw) ? raw : '';
}

export const telegramHref = (username: string) => `https://t.me/${username}`;
