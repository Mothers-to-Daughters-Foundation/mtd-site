import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { safeNextPath } from '@/lib/safe-next';

const OTP_TYPES: EmailOtpType[] = ['email', 'magiclink', 'signup', 'invite', 'recovery', 'email_change'];

/**
 * Where the sign-in email's link lands. It accepts both link styles Supabase
 * can send:
 * - `?token_hash=...&type=email`: from the custom email template; works in any
 *   browser or device.
 * - `?code=...`: from the default template; works only in the browser that
 *   asked for the link.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const next = safeNextPath(url.searchParams.get('next'));
  const tokenHash = url.searchParams.get('token_hash');
  const type = url.searchParams.get('type') as EmailOtpType | null;
  const code = url.searchParams.get('code');

  const supabase = await createClient();
  let error: { message: string } | null = null;

  if (tokenHash && type && OTP_TYPES.includes(type)) {
    ({ error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash }));
  } else if (code) {
    ({ error } = await supabase.auth.exchangeCodeForSession(code));
  } else {
    error = { message: url.searchParams.get('error_description') ?? 'missing token' };
  }

  if (!error) return NextResponse.redirect(new URL(next, request.url));

  const reason = /banned/i.test(error.message) ? 'deactivated=1' : 'link=invalid';
  return NextResponse.redirect(new URL(`/login?${reason}`, request.url));
}
