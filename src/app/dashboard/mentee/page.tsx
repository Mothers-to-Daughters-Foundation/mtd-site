export const dynamic = "force-dynamic";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserById } from "@/lib/supabase/users";
import { getSubscriptionByUserId } from "@/lib/supabase/subscriptions";
import { getMentorshipByMentee } from "@/lib/supabase/mentorships";
import { getPlanById } from "@/lib/supabase/plans";
import { isPaidPlan } from "@/lib/plan-eligibility";
import { getContactDetails } from "@/lib/supabase/contacts";
import { SUPPORT_EMAIL } from "@/lib/contact";
import ContactDetailsList from "@/components/contact/ContactDetailsList";

import styles from "./page.module.css";

export default async function MenteeDashboard() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const profile = await getUserById(user.id);

  if (!profile) redirect("/login");

  if (
    profile.role !== "mentee" &&
    profile.role !== "admin"
  ) {
    redirect("/dashboard");
  }

  const [subscription, mentorship] = await Promise.all([
    getSubscriptionByUserId(user.id),
    getMentorshipByMentee(user.id),
  ]);

  // Contact details are shared only while the mentorship is active.
  const activeMentorId =
    mentorship && mentorship.status === "active" ? mentorship.mentor_id : null;
  const [mentor, plan, contacts] = await Promise.all([
    mentorship ? getUserById(mentorship.mentor_id) : null,
    subscription ? getPlanById(subscription.plan_id) : null,
    getContactDetails(activeMentorId ? [activeMentorId] : []),
  ]);
  const mentorContact = activeMentorId ? contacts.get(activeMentorId) : undefined;
  const supportLink = (
    <a href={`mailto:${SUPPORT_EMAIL}`} className={styles.activateLink}>
      {SUPPORT_EMAIL}
    </a>
  );

  return (
    <div>
      <div className={styles.header}>
        <h1 className={styles.title}>
          Welcome, {profile.full_name}
        </h1>

        <p className={styles.subtitle}>
          Your mentee dashboard
        </p>
      </div>

      <div className={styles.grid}>
        {/* Subscription */}

        <div className={styles.card}>
          <div className={styles.cardLabel}>
            Membership
          </div>

          {subscription ? (
            <>
              <div className={styles.cardValue}>
                {plan?.name}
              </div>

              <div
                className={`${styles.badge} ${
                  styles[`badge-${subscription.status}`]
                }`}
              >
                {subscription.status}
              </div>
            </>
          ) : (
            <>
              <div className={styles.cardValue}>
                No active plan
              </div>
              <a
                href="/dashboard/mentee/subscription"
                className={styles.activateLink}
              >
                Activate a plan →
              </a>
            </>
          )}
        </div>

        {/* Mentor */}

        <div className={styles.card}>
          <div className={styles.cardLabel}>
            Your Mentor
          </div>

          {mentor ? (
            <>
              <div className={styles.mentorAvatar}>
                {mentor.full_name?.charAt(0)}
              </div>

              <div className={styles.mentorName}>
                {mentor.full_name}
              </div>

              {mentor.expertise && (
                <div className={styles.cardMeta}>
                  {mentor.expertise}
                </div>
              )}

              {mentorContact && (
                <div className={styles.contact}>
                  <ContactDetailsList
                    contact={mentorContact}
                    firstName={(mentor.full_name ?? "").split(" ")[0]}
                  />
                  <p className={styles.cardMeta}>
                    Reach out to set up your first conversation. Questions for the
                    M2D team? Email {supportLink}.
                  </p>
                </div>
              )}
            </>
          ) : (
            <>
              <div className={styles.cardValue}>
                Not assigned yet
              </div>

              <p className={styles.cardMeta}>
                {isPaidPlan(plan)
                  ? <>You don&apos;t have an assigned mentor yet. The M2D team will email you with details once you&apos;re matched. Questions? Email {supportLink}.</>
                  : <>Mentor matching is part of a paid membership. Questions? Email {supportLink}.</>}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}