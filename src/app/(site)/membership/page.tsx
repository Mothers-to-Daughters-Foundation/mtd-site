import { getPublicPlans, type Plan } from '@/lib/supabase/plans';
import TierCard from '@/components/membership/TierCard';
import { priceRank, tierTheme } from '@/components/membership/TierArt';
import { ageRangeLabel } from '@/lib/plan-eligibility';
import styles from './page.module.css';

export const metadata = {
  title: 'Membership',
  description:
    'M2D is a reviewed intergenerational membership community. See membership rates for mentees ages 18 to 29, mentees ages 30 to 39, mentors and Legacy Patron Mentors.',
};

// Revalidate every hour so new tiers appear without a full redeploy
export const revalidate = 3600;

export default async function MembershipPage() {
  let activeTiers: Plan[] = [];
  try {
    activeTiers = await getPublicPlans();
  } catch (error) {
    // DB not available (e.g. static export build), render empty state gracefully
    console.warn('[membership] could not load plans', error);
  }

  return (
    <main className={styles.page}>
      <section className={styles.hero}>
        <h1 className={styles.heroTitle}>Membership Plans</h1>
        <p className={styles.heroSubtitle}>
          M2D is a reviewed intergenerational membership community. Annual
          membership offers the strongest value; monthly membership offers
          flexibility. Both include the member dashboard, programming,
          community and eligibility for curated opportunities.
        </p>
      </section>

      {activeTiers.length === 0 ? (
        <section className={styles.empty}>
          <p>Membership plans are coming soon. Check back shortly or</p>
          <a href="/contact" className={styles.contactLink}>
            contact us
          </a>
          <p>to learn more.</p>
        </section>
      ) : (
        <section className={styles.tiersGrid}>
          {sortPlans(activeTiers).map((tier) => (
            <TierCard
              key={tier.id}
              id={tier.id}
              name={tier.name}
              description={tier.description ?? ''}
              pricePerMonth={Number(tier.monthly_price) || 0}
              pricePerYear={Number(tier.yearly_price) || 0}
              audienceLabel={audienceLabel(tier)}
              theme={tierTheme(
                priceRank(yearCost(tier), activeTiers.map(yearCost)),
              )}
              features={planFeatures(tier)}
            />
          ))}
        </section>
      )}

      <section className={styles.faq}>
        <h2 className={styles.faqTitle}>Frequently Asked Questions</h2>
        <div className={styles.faqGrid}>
          {faqs.map((faq) => (
            <div key={faq.q} className={styles.faqItem}>
              <h3 className={styles.faqQ}>{faq.q}</h3>
              <p className={styles.faqA}>{faq.a}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

const yearCost = (p: Plan) => Number(p.yearly_price) || (Number(p.monthly_price) || 0) * 12;

// Mentee plans by age, then mentor plans, cheapest first.
function sortPlans(plans: Plan[]): Plan[] {
  const group = (p: Plan) => (p.audience === 'mentee' ? 0 : p.audience === 'mentor' ? 2 : 1);
  return [...plans].sort(
    (a, b) => group(a) - group(b) || (a.min_age ?? 0) - (b.min_age ?? 0) || yearCost(a) - yearCost(b)
  );
}

function audienceLabel(plan: Plan): string | null {
  const who = plan.audience === 'mentor' ? 'Mentor' : plan.audience === 'mentee' ? 'Mentee' : null;
  const ages = ageRangeLabel(plan);
  return [who, ages].filter(Boolean).join(' · ') || null;
}

function planFeatures(plan: Plan): string[] {
  const features: string[] = [];
  if (plan.audience !== 'mentor') {
    features.push('Eligible for a structured mentorship cohort');
  }
  features.push('Member dashboard, programming and community');
  if (plan.resource_access) features.push('Resource library access');
  if (plan.priority_support) features.push('Priority support');
  return features;
}

// Approved team answers from the November 2026 membership playbook.
const faqs = [
  {
    q: 'How do I join?',
    a: 'Membership is reviewed. Once you are approved, the M2D team sends you a join code to create your account. Payment does not replace the application or approval process.',
  },
  {
    q: 'Why does the fee vary by age and role?',
    a: 'M2D uses stage-based tiers to reduce barriers for younger women while offering programming aligned with different career and leadership stages. Everyone joins one intergenerational community.',
  },
  {
    q: 'Why do mentors pay?',
    a: 'Mentors join as members of a leadership community. They gain peer relationships, selected advisory opportunities, member programming and visibility while helping sustain the next generation.',
  },
  {
    q: 'Does membership guarantee a mentor?',
    a: 'Membership includes eligibility for a structured cohort. Matching depends on fit, timing and available capacity.',
  },
  {
    q: 'Can I cancel monthly?',
    a: 'Yes. Monthly membership renews until cancelled, and you can cancel from your dashboard. Access remains active only for the paid period and while the account is in good standing.',
  },
  {
    q: 'What is a Legacy Patron Mentor?',
    a: 'A Patron receives Mentor membership, the Patron Legacy Walk experience, a front-row seat and sponsors one approved woman ages 18 to 29 for a year.',
  },
  {
    q: 'Does membership guarantee the Legacy Walk?',
    a: 'No. The Legacy Walk is members-only, but runway participation also requires a reservation, available capacity, completed forms and financial clearance.',
  },
  {
    q: 'What is separate admission?',
    a: 'Travel, accommodation, guest tickets, premium events and third-party programmes are separate unless M2D expressly states otherwise.',
  },
  {
    q: 'What payment methods do you accept?',
    a: 'Memberships are paid by card, annually or monthly, through Stripe, our secure payment processor. Donations are made through Zeffy.',
  },
  {
    q: 'I have more questions.',
    a: "Reach out to us through our Contact page and we'll be happy to help.",
  },
];
