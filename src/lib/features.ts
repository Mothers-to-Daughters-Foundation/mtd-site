/**
 * Switches for features that are built but turned off.
 *
 * Messaging and scheduling (sessions and availability) are off: mentors and
 * mentees contact each other directly by email, phone, WhatsApp or Telegram.
 * Their pages, routes and code stay in place; set a switch to true to bring
 * the feature back (its nav links, pages and the chat dock return with it).
 */
export const FEATURES = {
  messaging: false,
  scheduling: false,
} as const;

/** Dashboard paths that belong to a switched-off feature. */
export function isDisabledPath(pathname: string): boolean {
  if (!FEATURES.messaging && pathname.startsWith('/dashboard/messages')) return true;
  if (!FEATURES.scheduling) {
    return /^\/dashboard\/(mentee\/|mentor\/)?(sessions|availability)(\/|$)/.test(pathname);
  }
  return false;
}
