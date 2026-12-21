import { createAdminClient } from "./admin";

export type ContactDetails = {
  id: string;
  name: string;
  email: string;
  phone: string;
  whatsapp: string;
  telegram: string;
};

/**
 * Contact details for the given users, for showing a mentor to their mentee
 * and the other way round. Callers must only pass people in an active
 * mentorship with the viewer. Reads with the service role because email lives
 * in auth.users.
 */
export async function getContactDetails(ids: string[]): Promise<Map<string, ContactDetails>> {
  const out = new Map<string, ContactDetails>();
  if (ids.length === 0) return out;
  const admin = createAdminClient();

  let profiles: { data: Record<string, string | null>[] | null; error: unknown } = await admin
    .from("user_profiles")
    .select("id, full_name, phone, whatsapp, telegram")
    .in("id", ids);
  if (profiles.error) {
    // Before migration 0021 there are no whatsapp or telegram columns.
    profiles = await admin.from("user_profiles").select("id, full_name, phone").in("id", ids);
  }
  const { data: emails } = await admin.from("admin_users").select("id, email").in("id", ids);
  const emailOf = new Map((emails ?? []).map((r) => [r.id as string, (r.email as string) ?? ""]));

  for (const p of profiles.data ?? []) {
    const id = p.id as string;
    out.set(id, {
      id,
      name: p.full_name ?? "",
      email: emailOf.get(id) ?? "",
      phone: p.phone ?? "",
      whatsapp: p.whatsapp ?? "",
      telegram: p.telegram ?? "",
    });
  }
  return out;
}
