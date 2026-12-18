import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { rollbackNewUser, saveNewUserProfile } from '@/lib/supabase/new-user';
import { rateLimit } from '@/lib/rateLimit';

// Name and age are collected during onboarding, not at sign-up.
const registerSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  joinCode: z.string({ error: 'Enter your join code' }).trim().min(1, 'Enter your join code'),
});

const BAD_CODE =
  "That join code isn't valid. It may have expired or been used up. Ask the M2D team for a new one.";

// Sign-up is invite-only: every new account needs a join code an admin made
// (Dashboard > Join Codes). The code decides the role: mentee or mentor.

export async function POST(req: NextRequest) {
  // Rate limit: 10 registrations per IP per hour
  const ip = req.headers.get('x-forwarded-for') ?? req.headers.get('x-real-ip') ?? 'unknown';
  if (!rateLimit(`register:${ip}`, 10, 60 * 60 * 1000)) {
    return NextResponse.json(
      { error: 'Too many requests. Please try again later.' },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0].message },
        { status: 400 }
      );
    }

    const { email, password, joinCode } = parsed.data;

    const supabase = createAdminClient();

    // Claim a place on the code first. This is atomic, so two people can't
    // both take the last use of a code.
    const { data: redeemed, error: codeError } = await supabase.rpc('redeem_join_code', {
      p_code: joinCode,
    });
    const claim = (Array.isArray(redeemed) ? redeemed[0] : redeemed) as
      | { code_id: string; code_role: string }
      | null
      | undefined;
    const joinCodeId = claim?.code_id;
    const role = claim?.code_role === 'mentor' ? 'mentor' : 'mentee';
    if (codeError) {
      console.error('[register] join code error', codeError);
      return NextResponse.json({ error: 'Could not check the join code. Try again.' }, { status: 500 });
    }
    if (!joinCodeId) {
      return NextResponse.json({ error: BAD_CODE }, { status: 400 });
    }
    const releaseCode = () => supabase.rpc('release_join_code', { p_id: joinCodeId });

    // Free access lasts as long as the join code: a member who doesn't take a
    // paid plan keeps their account until the code expires.
    const { data: codeRow } = await supabase
      .from('join_codes')
      .select('expires_at')
      .eq('id', joinCodeId)
      .maybeSingle();
    const freeUntil = codeRow?.expires_at ?? null;

    // Create the auth user via Supabase Admin API (auto-confirms email)
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    if (authError) {
      await releaseCode();
      if (authError.code === 'email_exists' || /already/i.test(authError.message)) {
        return NextResponse.json(
          { error: 'An account with this email already exists' },
          { status: 409 }
        );
      }
      console.error('[register] auth error', authError);
      return NextResponse.json({ error: authError.message }, { status: 400 });
    }

    const user = authData.user;

    // Save the user profile row so the dashboard can find the role
    const { error: profileError } = await saveNewUserProfile(supabase, {
      id: user.id,
      role,
      join_code_id: joinCodeId,
      free_until: freeUntil,
      onboarding_completed: false,
    });

    if (profileError) {
      // Roll back so the email can be used to register again
      console.error('[register] profile insert error', profileError);
      await rollbackNewUser(supabase, user.id);
      await releaseCode();
      return NextResponse.json({ error: 'Failed to create user profile' }, { status: 500 });
    }

    return NextResponse.json(
      {
        message: 'Account created successfully',
        user: { id: user.id, email, role },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('[register]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
