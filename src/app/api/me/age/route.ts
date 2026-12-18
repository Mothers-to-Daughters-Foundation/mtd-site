import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkAge } from "@/lib/age";

const schema = z.object({ dateOfBirth: z.string().trim() });

/**
 * Save a member's age (birth year only) when it's missing, e.g. for members
 * who joined before age was required. Plans depend on the age group.
 */
export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter your date of birth." }, { status: 400 });
  }
  const age = checkAge(parsed.data.dateOfBirth);
  if (!age.ok) {
    return NextResponse.json({ error: age.message }, { status: age.reason === "too_young" ? 403 : 400 });
  }

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from("user_profiles")
    .select("birth_year")
    .eq("id", user.id)
    .single();
  // Once set, only the M2D team can change it (it decides the price).
  if (profile?.birth_year) {
    return NextResponse.json({ error: "Your age is already on file. Contact us to change it." }, { status: 409 });
  }

  const { error } = await admin
    .from("user_profiles")
    .update({ birth_year: age.birthYear, age_confirmed_at: new Date().toISOString() })
    .eq("id", user.id);
  if (error) {
    console.error("[me/age]", error);
    return NextResponse.json({ error: "Could not save. Try again." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
