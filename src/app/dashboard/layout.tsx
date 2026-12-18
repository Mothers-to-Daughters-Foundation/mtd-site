"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import DashboardSidebar from "@/components/dashboard/DashboardSidebar";
import { NotificationProvider } from "@/providers/NotificationProvider";
import { createClient } from "@/lib/supabase/client";

import styles from "./layout.module.css";

const supabase = createClient();

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  // Set when a free member's access ends within two weeks.
  const [freeEnds, setFreeEnds] = useState<{ until: string; role: string } | null>(null);

  useEffect(() => {
    async function checkUser() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace("/login");
        return;
      }

      // A deactivated account can't sign in again; this ends a session that
      // was already open when an admin deactivated it.
      const { data: profile } = await supabase
        .from("user_profiles")
        .select("deactivated_at, role")
        .eq("id", user.id)
        .maybeSingle();
      if (profile?.deactivated_at) {
        await supabase.auth.signOut();
        router.replace("/login?deactivated=1");
        return;
      }

      // Free access ends with the join code. Past that date with no
      // membership, the server deactivates the account and we sign out.
      const access = await fetch("/api/me/free-access")
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
      if (access?.kind === "expired") {
        await supabase.auth.signOut();
        router.replace("/login?expired=1");
        return;
      }
      if (access?.kind === "free" && access.endingSoon && access.until) {
        setFreeEnds({ until: access.until, role: profile?.role ?? "mentee" });
      }

      setLoading(false);
    }

    checkUser();
  }, [router]);

  if (loading) {
    return (
      <div className={styles.loading}>
        Loading...
      </div>
    );
  }

  return (
    <NotificationProvider>
      <div className={styles.layout}>
        <DashboardSidebar />

        <main className={styles.main}>
          {freeEnds && (
            <div className={styles.freeBanner} role="status">
              <span>
                Your free access ends on{" "}
                <strong>
                  {new Date(freeEnds.until).toLocaleDateString("en-US", {
                    month: "long",
                    day: "numeric",
                    year: "numeric",
                  })}
                </strong>
                . Choose a membership to keep your account.
              </span>
              <Link href={`/dashboard/${freeEnds.role}/subscription`} className={styles.freeBannerLink}>
                See memberships
              </Link>
            </div>
          )}
          {children}
        </main>
      </div>
    </NotificationProvider>
  );
}