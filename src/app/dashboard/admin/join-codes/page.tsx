export const dynamic = "force-dynamic";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { JoinCode } from "@/lib/join-codes";
import JoinCodeManager from "./JoinCodeManager";
import styles from "./page.module.css";

export const metadata = { title: "Join Codes | Admin" };

export default async function AdminJoinCodesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("user_profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  if (profile?.role !== "admin") redirect("/dashboard");

  const { data, error } = await createAdminClient()
    .from("join_codes")
    .select("*")
    .order("created_at", { ascending: false })
    .returns<JoinCode[]>();

  return (
    <div>
      <div className={styles.header}>
        <h1 className={styles.title}>Join codes</h1>
        <p className={styles.subtitle}>
          {error
            ? "Could not load join codes. Has migration 0018 been applied?"
            : "New members need a join code to create an account. Each code is for mentees or mentors, and the account gets that role. Make a code, then send the person the code or the sign-up link."}
        </p>
      </div>
      <JoinCodeManager initialCodes={data ?? []} />
    </div>
  );
}
