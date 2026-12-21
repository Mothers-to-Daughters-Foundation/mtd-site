/**
 * Only same-site paths are allowed after sign-in, so a crafted link can't send
 * someone to another website.
 */
export function safeNextPath(next: string | null | undefined, fallback = '/dashboard'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback;
  return next;
}
