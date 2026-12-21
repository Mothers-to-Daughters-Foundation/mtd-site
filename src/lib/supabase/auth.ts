import { createClient } from "./client";

const supabase = createClient();

/**
 * Members sign in with a link sent to their email; there are no passwords.
 * `shouldCreateUser: false` keeps sign-up invite-only: accounts are created by
 * /api/auth/register, which checks the join code.
 */
export async function sendMagicLink(email: string, next = "/dashboard") {
  const redirect = new URL("/auth/confirm", window.location.origin);
  redirect.searchParams.set("next", next);
  return await supabase.auth.signInWithOtp({
    email: email.trim(),
    options: { shouldCreateUser: false, emailRedirectTo: redirect.toString() },
  });
}

/** Supabase answers this way when the email has no account. */
export function isUnknownAccountError(message: string): boolean {
  return /signups? not allowed|user not found/i.test(message);
}

/** Supabase limits how often a link can be sent to one address. */
export function isRateLimitError(message: string, status?: number): boolean {
  return status === 429 || /rate limit|for security purposes/i.test(message);
}

export async function signOut() {
  return await supabase.auth.signOut();
}

export async function getCurrentUser() {
  return await supabase.auth.getUser();
}

export async function getCurrentSession() {
  return await supabase.auth.getSession();
}
