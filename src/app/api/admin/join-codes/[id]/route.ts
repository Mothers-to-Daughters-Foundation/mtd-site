import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth-guards";
import { createAdminClient } from "@/lib/supabase/admin";

const schema = z.object({ revoked: z.boolean() });

/** Revoke a code (it stops working at once) or restore it. */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Send { revoked: true | false }." }, { status: 400 });
  }

  const { data, error } = await createAdminClient()
    .from("join_codes")
    .update({ revoked_at: parsed.data.revoked ? new Date().toISOString() : null })
    .eq("id", params.id)
    .select("*")
    .maybeSingle();

  if (error) {
    console.error("[admin/join-codes PATCH]", error);
    return NextResponse.json({ error: "Could not update the code." }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: "Code not found." }, { status: 404 });
  return NextResponse.json({ code: data });
}
