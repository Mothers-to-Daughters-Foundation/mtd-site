import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth-guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateJoinCode } from "@/lib/join-codes";

const createSchema = z.object({
  role: z.enum(["mentee", "mentor"]).default("mentee"),
  label: z.string().trim().max(120).optional(),
  maxUses: z.number().int().positive().max(100000).nullable().optional(),
  expiresInDays: z.number().int().positive().max(3650).nullable().optional(),
});

/** All join codes, newest first. */
export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { data, error } = await createAdminClient()
    .from("join_codes")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("[admin/join-codes GET]", error);
    return NextResponse.json({ error: "Could not load join codes." }, { status: 500 });
  }
  return NextResponse.json({ codes: data ?? [] });
}

/** Generate a new code. */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const parsed = createSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  }
  const { role, label, maxUses, expiresInDays } = parsed.data;
  const expiresAt = expiresInDays
    ? new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000).toISOString()
    : null;

  const admin = createAdminClient();
  // A clash is very unlikely; try a few times rather than fail.
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data, error } = await admin
      .from("join_codes")
      .insert({
        code: generateJoinCode(),
        role,
        label: label || null,
        max_uses: maxUses ?? null,
        expires_at: expiresAt,
        created_by: auth.user.id,
      })
      .select("*")
      .single();
    if (!error) return NextResponse.json({ code: data }, { status: 201 });
    if (error.code !== "23505") {
      console.error("[admin/join-codes POST]", error);
      return NextResponse.json({ error: "Could not create the code." }, { status: 500 });
    }
  }
  return NextResponse.json({ error: "Could not create a unique code. Try again." }, { status: 500 });
}
