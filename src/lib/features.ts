/**
 * Switches for features that are built but turned off.
 *
 * Messaging and scheduling (sessions and availability) are off: mentors and
 * mentees contact each other directly by email, phone, WhatsApp or Telegram.
 * Their pages, routes and code stay in place; set a switch to true to bring
 * the feature back (its nav links, pages and the chat dock return with it).
 * Messaging would also need a way to show the other person's name: since
 * migration 0022, members can read only their own profile row.
 *
 * AI matching is off for launch: matching is rule-based, and anything unclear
 * goes to an admin to review. With it off, no mentee or mentor data is sent to
 * an AI provider, whatever API keys or AI_MATCHING_* settings are present.
 * Before turning it on, confirm the provider's data terms and update the
 * privacy policy.
 */
export const FEATURES = {
  messaging: false,
  scheduling: false,
  aiMatching: false,
} as const;

/** Dashboard paths that belong to a switched-off feature. */
export function isDisabledPath(pathname: string): boolean {
  if (!FEATURES.messaging && pathname.startsWith('/dashboard/messages')) return true;
  if (!FEATURES.scheduling) {
    return /^\/dashboard\/(mentee\/|mentor\/)?(sessions|availability)(\/|$)/.test(pathname);
  }
  return false;
}
