import { createAdminClient } from "./admin";
import { setUserActive } from "./user-admin";
import { freeAccessState, type FreeAccessState } from "../free-access";

type AdminClient = ReturnType<typeof createAdminClient>;

/** Read a member's role, free-access end and current membership. */
export async function loadFreeAccess(
  admin: AdminClient,
  userId: string,
  now = new Date()
): Promise<FreeAccessState> {
  const { data: profile } = await admin
    .from("user_profiles")
    .select("role, free_until")
    .eq("id", userId)
    .maybeSingle();
  const { data: sub } = await admin
    .from("subscriptions")
    .select("status, expires_at")
    .eq("user_id", userId)
    .eq("is_current", true)
    .maybeSingle();
  return freeAccessState(profile?.role ?? "mentee", profile?.free_until ?? null, sub ?? null, now);
}

/**
 * Check a member's free access and deactivate the account if it has ended
 * with no membership. Returns the state that was found.
 */
export async function enforceFreeAccess(
  admin: AdminClient,
  userId: string,
  now = new Date()
): Promise<FreeAccessState> {
  const state = await loadFreeAccess(admin, userId, now);
  if (state.kind === "expired") {
    const { error } = await setUserActive(admin, userId, false, "free_expired");
    if (error) console.error("[enforceFreeAccess]", userId, error);
  }
  return state;
}

/**
 * Deactivate every account whose free access has ended. Run daily, so
 * members who never sign in again are shown correctly to admins.
 */
export async function expireFreeAccounts(now = new Date()) {
  const admin = createAdminClient();
  const { data: due, error } = await admin
    .from("user_profiles")
    .select("id")
    .in("role", ["mentee", "mentor"])
    .is("deactivated_at", null)
    .lte("free_until", now.toISOString());
  if (error) return { checked: 0, deactivated: 0, error: error.message };

  let deactivated = 0;
  for (const row of due ?? []) {
    const state = await enforceFreeAccess(admin, row.id, now);
    if (state.kind === "expired") deactivated += 1;
  }
  return { checked: due?.length ?? 0, deactivated, error: null };
}
