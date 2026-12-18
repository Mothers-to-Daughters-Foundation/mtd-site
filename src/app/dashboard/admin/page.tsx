import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getRecentAuditLogs } from "@/lib/models/audit";
import { getUserLookup } from "@/lib/models/userLookup";
import styles from "./page.module.css";

export const metadata = {
  title: "Admin Dashboard",
};

export default async function AdminDashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("user_profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!profile || profile.role !== "admin") {
    redirect("/dashboard");
  }

  const [
    recentActivity,
    usersResult,
    mentorsResult,
    menteesResult,
    legacyResult,
  ] = await Promise.all([
    getRecentAuditLogs(8),

    supabase.from("user_profiles").select("*", { count: "exact", head: true }),

    supabase
      .from("user_profiles")
      .select("*", { count: "exact", head: true })
      .eq("role", "mentor"),

    supabase
      .from("user_profiles")
      .select("*", { count: "exact", head: true })
      .eq("role", "mentee"),

    // Mentors switched off for matching (legacy members).
    supabase
      .from("user_profiles")
      .select("*", { count: "exact", head: true })
      .eq("role", "mentor")
      .eq("available_for_matching", false),
  ]);
  const legacyCount = legacyResult.error ? 0 : legacyResult.count ?? 0;

  const actorIds = Array.from(
    new Set(
      recentActivity
        .map((activity) => activity.user_id)
        .filter((id): id is string => Boolean(id))
    )
  );
  const userMap = new Map(
    (await getUserLookup(actorIds)).map((u) => [
      u.id,
      u.full_name ?? "Unknown User",
    ])
  );

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1>Admin Dashboard</h1>

          <p>
            Welcome back. Here&apos;s what&apos;s happening inside M2D today.
          </p>
        </div>
      </div>

      <div className={styles.statsGrid}>
        <StatCard
          title="Users"
          value={usersResult.count ?? 0}
        />

        <StatCard
          title="Mentors"
          value={mentorsResult.count ?? 0}
          note={`${(mentorsResult.count ?? 0) - legacyCount} active for matching · ${legacyCount} legacy`}
        />

        <StatCard
          title="Mentees"
          value={menteesResult.count ?? 0}
        />
      </div>


      <section className={styles.activitySection}>
  <h2 className={styles.sectionTitle}>Recent Activity</h2>

  <div className={styles.activityCard}>
    {recentActivity.length === 0 ? (
      <p className={styles.emptyActivity}>
        No recent activity.
      </p>
    ) : (
      <ul className={styles.activityList}>
        {recentActivity.map((activity) => (
          <li
            key={activity.id}
            className={styles.activityItem}
          >
            <div className={styles.activityIcon}>
              {getActivityIcon(activity.action)}
            </div>

            <div className={styles.activityContent}>
              <div className={styles.activityDescription}>
                <strong>
                  {userMap.get(activity.user_id ?? "") ?? "Unknown User"}
                </strong>{" "}
                • {activity.description}
              </div>

              <div className={styles.activityTime}>
                {formatRelativeTime(activity.created_at)}
              </div>
            </div>
          </li>
        ))}
      </ul>
    )}
  </div>
</section>


      <div className={styles.sectionGrid}>
        <div className={styles.panel}>
          <h2>Quick Actions</h2>

          <div className={styles.actions}>
            <Link href="/dashboard/admin/users">
              Manage Users
            </Link>

            <Link href="/dashboard/admin/matches">
              Manage Matches
            </Link>

            <Link href="/dashboard/admin/resources">
              Share Resources
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({
  title,
  value,
  note,
}: {
  title: string;
  value: number;
  note?: string;
}) {
  return (
    <div className={styles.card}>
      <h3>{title}</h3>

      <span>{value}</span>

      {note && <p className={styles.cardNote}>{note}</p>}
    </div>
  );
}


function getActivityIcon(action: string) {
  switch (action.toLowerCase()) {
    case "create":
      return "🟢";

    case "update":
      return "✏️";

    case "delete":
      return "🗑️";

    case "download":
      return "⬇️";

    default:
      return "📌";
  }
}


function formatRelativeTime(dateString: string) {
  const now = new Date();
  const date = new Date(dateString);

  const seconds = Math.floor(
    (now.getTime() - date.getTime()) / 1000
  );

  if (seconds < 60) return "Just now";

  const minutes = Math.floor(seconds / 60);

  if (minutes < 60)
    return `${minutes} minute${minutes > 1 ? "s" : ""} ago`;

  const hours = Math.floor(minutes / 60);

  if (hours < 24)
    return `${hours} hour${hours > 1 ? "s" : ""} ago`;

  const days = Math.floor(hours / 24);

  if (days === 1) return "Yesterday";

  if (days < 7)
    return `${days} days ago`;

  return date.toLocaleDateString();
}