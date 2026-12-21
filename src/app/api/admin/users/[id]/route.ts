import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-guards";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  checkCanRemove,
  deleteUserCompletely,
  setUserActive,
} from "@/lib/supabase/user-admin";
import { createAuditLog } from "@/lib/audit";
import { activateSubscription } from "@/lib/supabase/subscriptions";
import { grantEnd } from "@/lib/free-access";
import { loadFreeAccess } from "@/lib/supabase/free-access";
import { z } from "zod";

const schema = z.union([
  z.object({ role: z.enum(["admin", "mentor", "mentee"]) }),
  z.object({ active: z.boolean() }),
  z.object({
    grant: z.object({
      planId: z.string({ error: "Choose a plan." }).uuid("Choose a plan."),
      duration: z.enum(["1m", "3m", "6m", "12m", "date", "forever"], {
        error: "Choose how long the membership lasts.",
      }),
      date: z.string().optional(),
    }),
  }),
  z.object({ availableForMatching: z.boolean() }),
]);

const deleteSchema = z.object({ confirmEmail: z.string().trim().min(1) });

type Ctx = { params: { id: string } };

/** Change a user's role, or deactivate / reactivate them. */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  }

  const admin = createAdminClient();
  const body = parsed.data;

  // Mentors only: switched off = legacy member (kept, but not matched).
  if ("availableForMatching" in body) {
    const { data: target } = await admin
      .from("user_profiles")
      .select("role")
      .eq("id", params.id)
      .maybeSingle();
    if (target?.role !== "mentor") {
      return NextResponse.json({ error: "Only mentors can be switched on or off for matching." }, { status: 400 });
    }
    const { error } = await admin
      .from("user_profiles")
      .update({ available_for_matching: body.availableForMatching })
      .eq("id", params.id);
    if (error) {
      console.error("[admin/users PATCH matching]", error);
      return NextResponse.json({ error: "Could not update matching." }, { status: 500 });
    }
    await createAuditLog({
      userId: auth.user.id,
      action: body.availableForMatching ? "mentor_matching_on" : "mentor_matching_off",
      tableName: "user_profiles",
      recordId: params.id,
      description: body.availableForMatching
        ? "Mentor set active for matching"
        : "Mentor set as legacy member (off for matching)",
      newValues: { available_for_matching: body.availableForMatching },
    });
    return NextResponse.json({ availableForMatching: body.availableForMatching });
  }

  // Grant a member a membership by hand (sponsored or comped) for a set time.
  // Full access starts on their next page load and ends on the chosen date.
  if ("grant" in body) {
    const { planId, duration, date } = body.grant;
    const end = grantEnd(duration, date, new Date());
    if (!end.ok) return NextResponse.json({ error: end.error }, { status: 400 });

    const { data: target } = await admin
      .from("user_profiles")
      .select("role, deactivated_reason")
      .eq("id", params.id)
      .maybeSingle();
    if (!target) return NextResponse.json({ error: "User not found." }, { status: 404 });
    if (target.role === "admin") {
      return NextResponse.json({ error: "Admins already have full access." }, { status: 400 });
    }

    // A card-paying member's plan lives in Stripe; overriding it here would
    // leave Stripe charging them for the old one.
    const { data: current } = await admin
      .from("subscriptions")
      .select("stripe_subscription_id, auto_renew")
      .eq("user_id", params.id)
      .eq("is_current", true)
      .maybeSingle();
    if (current?.stripe_subscription_id && current.auto_renew) {
      return NextResponse.json(
        {
          error:
            "This member pays by card through Stripe. Cancel their subscription in Stripe first, then set the plan here.",
        },
        { status: 409 }
      );
    }
    const result = await activateSubscription({
      userId: params.id,
      planId,
      billingCycle: "yearly",
      expiresAt: end.until,
      autoRenew: false,
      grantedBy: auth.user.id,
    });
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });

    // A member whose free access had ended gets their account back.
    if (target.deactivated_reason === "free_expired") {
      const { error } = await setUserActive(admin, params.id, true);
      if (error) console.error("[admin/users grant reactivate]", error);
    }

    await createAuditLog({
      userId: auth.user.id,
      action: "grant_membership",
      tableName: "subscriptions",
      recordId: params.id,
      description: end.until
        ? `Granted a membership until ${end.until.slice(0, 10)}`
        : "Granted a membership with no end date",
      newValues: { planId, until: end.until },
    });
    return NextResponse.json({ planId, until: end.until, status: "active" });
  }

  // Deactivating, or taking away admin, must not lock the panel out.
  const removing = "active" in body ? !body.active : body.role !== "admin";
  if (removing) {
    const guard = await checkCanRemove(admin, auth.user.id, params.id);
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  if ("active" in body) {
    if (body.active) {
      // Reactivating alone would be undone on their next visit: their free
      // access is still over. A membership grant brings them back instead.
      const state = await loadFreeAccess(admin, params.id);
      if (state.kind === "expired") {
        return NextResponse.json(
          {
            error:
              "This member's free access has ended. Use Grant access to give them a membership; that reactivates the account.",
          },
          { status: 409 }
        );
      }
    }
    const { error } = await setUserActive(admin, params.id, body.active);
    if (error) return NextResponse.json({ error }, { status: 500 });
    await createAuditLog({
      userId: auth.user.id,
      action: body.active ? "reactivate_user" : "deactivate_user",
      tableName: "user_profiles",
      recordId: params.id,
      description: body.active ? "Reactivated a user" : "Deactivated a user",
    });
    return NextResponse.json({ active: body.active });
  }

  const { data, error } = await auth.supabase
    .from("user_profiles")
    .update({ role: body.role })
    .eq("id", params.id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

/**
 * Permanently delete a user and their data. The admin must retype the user's
 * email, so a stray click can't do it.
 */
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const parsed = deleteSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Type the user's email to confirm." }, { status: 400 });
  }

  const admin = createAdminClient();
  const guard = await checkCanRemove(admin, auth.user.id, params.id);
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

  const { data: target } = await admin.auth.admin.getUserById(params.id);
  const email = target?.user?.email ?? "";
  if (!email || email.toLowerCase() !== parsed.data.confirmEmail.toLowerCase()) {
    return NextResponse.json({ error: "The email doesn't match this user." }, { status: 400 });
  }

  const { error } = await deleteUserCompletely(admin, params.id);
  if (error) {
    console.error("[admin/users DELETE]", params.id, error);
    return NextResponse.json({ error }, { status: 500 });
  }

  // No name or email in the log: the point of deleting is that it's gone.
  await createAuditLog({
    userId: auth.user.id,
    action: "delete_user",
    tableName: "user_profiles",
    recordId: params.id,
    description: "Permanently deleted a user and their data",
  });

  return NextResponse.json({ deleted: true });
}
