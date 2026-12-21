'use client';

import { useId } from 'react';
import {
  COUNTRY_CODES,
  digitsOnly,
  formatPhone,
  parsePhone,
  phoneProblem,
} from '@/lib/contact';
import styles from './ContactFields.module.css';

export type ContactValues = {
  /** Stored format: "+<code> <digits>", or ''. */
  phone: string;
  whatsapp: string;
  /** Username without @. */
  telegram: string;
  /** WhatsApp uses the phone number. */
  whatsappSame: boolean;
};

/** Form values from what's stored. Same-as-phone only when they match. */
export function contactFromStored(p: {
  phone?: string | null;
  whatsapp?: string | null;
  telegram?: string | null;
}): ContactValues {
  const phone = p.phone ?? '';
  const whatsapp = p.whatsapp ?? '';
  return { phone, whatsapp, telegram: p.telegram ?? '', whatsappSame: whatsapp === phone };
}

/** What to save: clean numbers, WhatsApp copied from phone when the box is ticked. */
export function contactToStored(v: ContactValues) {
  const phone = formatPhone(parsePhone(v.phone));
  return {
    phone: phone || null,
    whatsapp: (v.whatsappSame ? phone : formatPhone(parsePhone(v.whatsapp))) || null,
    telegram: v.telegram.trim() || null,
  };
}

/** Is everything valid enough to save? Returns the first problem, or ''. */
export function contactProblem(v: ContactValues): string {
  const phone = phoneProblem(parsePhone(v.phone));
  if (phone) return `Phone: ${phone}`;
  const wa = v.whatsappSame ? '' : phoneProblem(parsePhone(v.whatsapp));
  if (wa) return `WhatsApp: ${wa}`;
  if (v.telegram && !/^[A-Za-z0-9_]{5,32}$/.test(v.telegram)) {
    return 'Telegram: use your username, 5 to 32 letters, numbers or underscores.';
  }
  return '';
}

function PhoneField({
  label,
  value,
  onChange,
  hint,
}: {
  label: string;
  value: string;
  onChange: (stored: string) => void;
  hint: string;
}) {
  const id = useId();
  const parts = parsePhone(value);
  const problem = phoneProblem(parts);
  return (
    <fieldset className={styles.fieldset}>
      <legend className={styles.label}>{label}</legend>
      <div className={styles.phoneRow}>
        <select
          aria-label={`${label} country code`}
          value={parts.code}
          onChange={(e) => onChange(formatPhone({ code: e.target.value, number: parts.number }) || `+${e.target.value} `)}
          className={styles.code}
        >
          {COUNTRY_CODES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.label}
            </option>
          ))}
        </select>
        <input
          id={id}
          aria-label={`${label} number`}
          aria-describedby={`${id}-hint`}
          aria-invalid={problem ? true : undefined}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          placeholder="Digits only"
          value={parts.number}
          onChange={(e) =>
            onChange(formatPhone({ code: parts.code, number: digitsOnly(e.target.value) }) || '')
          }
          className={styles.number}
        />
      </div>
      <p id={`${id}-hint`} className={problem ? styles.error : styles.hint}>
        {problem || hint}
      </p>
    </fieldset>
  );
}

/**
 * Phone (with country code), WhatsApp and Telegram. Your mentor or mentees
 * see these, along with your email.
 */
export default function ContactFields({
  value,
  onChange,
}: {
  value: ContactValues;
  onChange: (next: ContactValues) => void;
}) {
  const telegramId = useId();
  const sameAsPhone = value.whatsappSame;

  return (
    <div className={styles.wrap}>
      <p className={styles.intro}>
        Your mentor or mentees see these, with your email, so you can reach each other directly.
      </p>
      <PhoneField
        label="Phone"
        value={value.phone}
        hint="Choose your country, then type the number without the country code."
        onChange={(phone) => onChange({ ...value, phone })}
      />

      <label className={styles.check}>
        <input
          type="checkbox"
          checked={sameAsPhone}
          onChange={(e) => onChange({ ...value, whatsappSame: e.target.checked })}
        />
        My WhatsApp is this same number
      </label>
      {!sameAsPhone && (
        <PhoneField
          label="WhatsApp"
          value={value.whatsapp}
          hint="The number your WhatsApp account uses. Leave it empty if you don't use WhatsApp."
          onChange={(whatsapp) => onChange({ ...value, whatsapp })}
        />
      )}

      <div className={styles.field}>
        <label htmlFor={telegramId} className={styles.label}>
          Telegram username <span className={styles.optional}>(optional)</span>
        </label>
        <div className={styles.handle}>
          <span aria-hidden="true">@</span>
          <input
            id={telegramId}
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={value.telegram}
            onChange={(e) =>
              onChange({ ...value, telegram: e.target.value.trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?t\.me\//i, '') })
            }
            placeholder="username"
          />
        </div>
      </div>
    </div>
  );
}
