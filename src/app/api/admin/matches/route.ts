import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getAllMentorships,
  createMentorship,
  updateMentorship,
} from "@/lib/supabase/mentorships";
import { requireAdmin } from "@/lib/auth-guards";
import { z } from "zod";

const createMatchSchema = z.object({
  mentor_id: z.string().uuid(),
  mentee_id: z.string().uuid(),
});

const updateMatchSchema = z.object({
  id: z.string().uuid(),
  status: z.enum([
    "active",
    "paused",
    "completed",
    "cancelled",
  ]),
});

const reassignSchema = z.object({
  id: z.string().uuid(),
  mentor_id: z.string().uuid(),
});

export async function GET() {
  const auth = await requireAdmin();

  if (!auth.ok) return auth.response;

  try {
    const matches = await getAllMentorships();

    return NextResponse.json({ matches });
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

/** Legacy members (mentors switched off) can't take new mentees. */
async function legacyMentorError(mentorId: string) {
  const { data } = await createAdminClient()
    .from("user_profiles")
    .select("available_for_matching")
    .eq("id", mentorId)
    .maybeSingle();
  return data?.available_for_matching === false
    ? NextResponse.json(
        { error: "This mentor is a legacy member and is switched off for matching. Switch her on in Users first." },
        { status: 400 }
      )
    : null;
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin();

  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();

    const parsed = createMatchSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0].message },
        { status: 400 }
      );
    }

    const blocked = await legacyMentorError(parsed.data.mentor_id);
    if (blocked) return blocked;

    const match = await createMentorship({
      mentor_id: parsed.data.mentor_id,
      mentee_id: parsed.data.mentee_id,
    });

    // A manual pairing resolves any open match review for this mentee.
    const now = new Date().toISOString();
    const { data: pending } = await auth.supabase
      .from("match_suggestions")
      .select("id, suggested_mentor_id")
      .eq("mentee_id", parsed.data.mentee_id)
      .eq("status", "pending")
      .maybeSingle();
    if (pending) {
      const { error: reviewError } = await auth.supabase
        .from("match_suggestions")
        .update({
          status:
            pending.suggested_mentor_id === parsed.data.mentor_id
              ? "approved"
              : "overridden",
          chosen_mentor_id: parsed.data.mentor_id,
          mentorship_id: match?.id ?? null,
          decided_by: auth.user.id,
          decided_at: now,
          updated_at: now,
        })
        .eq("id", pending.id);
      if (reviewError) console.error("[admin/matches POST] review", reviewError);
    }

    return NextResponse.json(
      { match },
      { status: 201 }
    );
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin();

  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();

    const reassign = reassignSchema.safeParse(body);
    if (reassign.success) {
      const blocked = await legacyMentorError(reassign.data.mentor_id);
      if (blocked) return blocked;
      const supabase = auth.supabase;
      const { data, error } = await supabase
        .from('mentorships')
        .update({ mentor_id: reassign.data.mentor_id })
        .eq('id', reassign.data.id)
        .select()
        .single();
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      return NextResponse.json({ match: data });
    }

    const parsed = updateMatchSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0].message },
        { status: 400 }
      );
    }

    const match = await updateMentorship(
      parsed.data.id,
      {
        status: parsed.data.status,
      }
    );

    return NextResponse.json({ match });
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}