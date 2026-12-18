import {
  normalizeTelegram,
  telegramHref,
  telHref,
  whatsappHref,
} from '@/lib/contact';
import type { ContactDetails } from '@/lib/supabase/contacts';
import styles from './ContactDetailsList.module.css';

/** Ways to reach a mentor or mentee: email, phone, WhatsApp, Telegram. */
export default function ContactDetailsList({
  contact,
  firstName,
}: {
  contact: ContactDetails;
  /** Used in the note when they haven't added a number. */
  firstName: string;
}) {
  const telegram = normalizeTelegram(contact.telegram);
  const rows: { label: string; text: string; href: string; external?: boolean }[] = [];
  if (contact.email) rows.push({ label: 'Email', text: contact.email, href: `mailto:${contact.email}` });
  if (contact.phone) rows.push({ label: 'Phone', text: contact.phone, href: telHref(contact.phone) });
  if (contact.whatsapp) {
    rows.push({ label: 'WhatsApp', text: contact.whatsapp, href: whatsappHref(contact.whatsapp), external: true });
  }
  if (telegram) rows.push({ label: 'Telegram', text: `@${telegram}`, href: telegramHref(telegram), external: true });

  return (
    <div>
      <dl className={styles.list}>
        {rows.map((r) => (
          <div key={r.label} className={styles.row}>
            <dt className={styles.label}>{r.label}</dt>
            <dd className={styles.value}>
              <a
                href={r.href}
                {...(r.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
              >
                {r.text}
              </a>
            </dd>
          </div>
        ))}
      </dl>
      {!contact.phone && !contact.whatsapp && !telegram && (
        <p className={styles.note}>
          {firstName || 'They'} hasn&apos;t added a phone, WhatsApp or Telegram yet. Email works in
          the meantime.
        </p>
      )}
    </div>
  );
}
