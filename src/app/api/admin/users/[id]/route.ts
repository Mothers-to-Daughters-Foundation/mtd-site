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
import { z } from "zod";

const schema = z.union([
  z.object({ role: z.enum(["admin", "mentor", "mentee"]) }),
  z.object({ active: z.boolean() }),
  z.object({ planId: z.string().uuid() }),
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

  // Put a member on a plan by hand, e.g. a sponsored or comped membership.
  // Takes effect on their next page load.
  if ("planId" in body) {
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
    const result = await activateSubscription({ userId: params.id, planId: body.planId });
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
    await createAuditLog({
      userId: auth.user.id,
      action: "set_user_plan",
      tableName: "subscriptions",
      recordId: params.id,
      description: "Set a member's plan",
      newValues: { planId: body.planId },
    });
    return NextResponse.json({ planId: body.planId, status: "active" });
  }

  // Deactivating, or taking away admin, must not lock the panel out.
  const removing = "active" in body ? !body.active : body.role !== "admin";
  if (removing) {
    const guard = await checkCanRemove(admin, auth.user.id, params.id);
    if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  if ("active" in body) {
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
