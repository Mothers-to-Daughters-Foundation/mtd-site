'use client';

import { useState, useEffect, FormEvent } from 'react';
import { formatPrice } from '@/lib/plan-eligibility';
import TierArt, { priceRank, tierTheme } from '@/components/membership/TierArt';
import themes from '@/components/membership/TierArt.module.css';
import styles from './page.module.css';

type Cycle = 'monthly' | 'yearly';

interface Tier {
  _id: string;
  name: string;
  description: string;
  pricePerMonth: number;
  pricePerYear: number;
  billing: Cycle[];
  ageLabel: string | null;
  features: string[];
  isActive: boolean;
}

interface CurrentPlan {
  id: string;
  name: string;
  monthly_price: number;
  yearly_price: number | null;
}

interface Subscription {
  id: string;
  plan_id: string;
  status: string;
  expires_at?: string | null;
  billing_cycle?: Cycle;
  auto_renew?: boolean;
  stripe_subscription_id?: string | null;
  /** Set when the M2D team granted this membership. */
  granted_by?: string | null;
}

// Messages for when Stripe sends people back here.
const RETURN_MESSAGES: Record<string, { type: 'success' | 'error'; text: string }> = {
  success: {
    type: 'success',
    text: 'Thank you! Your payment went through. Your plan unlocks in a moment; refresh if it doesn’t show yet.',
  },
  cancelled: { type: 'error', text: 'Checkout was cancelled. You haven’t been charged.' },
  free: { type: 'success', text: 'You’re on the Free plan.' },
};

const formatLongDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

const isPaid = (p: { monthly_price: number; yearly_price: number | null }) =>
  Number(p.monthly_price) > 0 || Number(p.yearly_price ?? 0) > 0;

export default function MenteeSubscriptionPage() {
  const [tiers, setTiers] = useState<Tier[]>([]);
  const [sub, setSub] = useState<Subscription | null>(null);
  const [currentPlan, setCurrentPlan] = useState<CurrentPlan | null>(null);
  const [needsAge, setNeedsAge] = useState(false);
  // When free access ends if there's no membership; null = never.
  const [freeUntil, setFreeUntil] = useState<string | null>(null);
  const [dob, setDob] = useState('');
  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState('');
  const [actionType, setActionType] = useState<'success' | 'error' | ''>('');
  const [busy, setBusy] = useState<string | null>(null);

  const load = async () => {
    const [tiersRes, subRes] = await Promise.all([
      fetch('/api/subscriptions/plans'),
      fetch('/api/subscriptions/me'),
    ]);
    const plansJson = tiersRes.ok ? await tiersRes.json() : { plans: [] };
    const subJson = subRes.ok ? await subRes.json() : null;
    setTiers((plansJson.plans as Tier[]).filter((t) => t.isActive));
    setNeedsAge(Boolean(plansJson.needsAge));
    setFreeUntil(typeof plansJson.freeUntil === 'string' ? plansJson.freeUntil : null);
    setSub(subJson?.subscription ?? null);
    setCurrentPlan(subJson?.plan ?? null);
    setLoading(false);
  };

  useEffect(() => {
    const start = async () => {
      await load();

      const returned = new URLSearchParams(window.location.search).get('checkout');
      const message = returned ? RETURN_MESSAGES[returned] : undefined;
      if (message) {
        setActionType(message.type);
        setActionMsg(message.text);
        window.history.replaceState(null, '', window.location.pathname);
      }
    };
    start();
  }, []);

  // Members who joined before age was required add it here (birth year only).
  const saveAge = async (e: FormEvent) => {
    e.preventDefault();
    setActionMsg('');
    const res = await fetch('/api/me/age', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dateOfBirth: dob }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showError(data.error ?? 'Could not save your date of birth.');
      return;
    }
    await load();
  };

  const showError = (text: string) => {
    setActionType('error');
    setActionMsg(text);
  };

  // Send them to Stripe's secure payment page (or straight back for Free).
  const handleSubscribe = async (tierId: string, cycle?: Cycle) => {
    setActionMsg('');
    setBusy(`${tierId}:${cycle ?? ''}`);
    try {
      const res = await fetch('/api/subscriptions/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tierId, cycle }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) {
        showError(data.error ?? 'Could not start checkout.');
        setBusy(null);
        return;
      }
      window.location.href = data.url;
    } catch {
      showError('Could not start checkout.');
      setBusy(null);
    }
  };

  // Stripe's billing page: card, receipts, cancel.
  const handleManageBilling = async () => {
    setActionMsg('');
    setBusy('billing');
    try {
      const res = await fetch('/api/subscriptions/portal', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.url) {
        showError(data.error ?? 'Could not open billing.');
        setBusy(null);
        return;
      }
      window.location.href = data.url;
    } catch {
      showError('Could not open billing.');
      setBusy(null);
    }
  };

  const handleCancel = async () => {
    const paidByCard = Boolean(sub?.stripe_subscription_id);
    const question = paidByCard
      ? 'Cancel your membership? You keep your plan until the end of the period you’ve paid for.'
      : 'Are you sure you want to cancel your subscription?';
    if (!confirm(question)) return;
    const res = await fetch('/api/subscriptions/cancel', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      showError(data.error ?? 'Failed to cancel');
      return;
    }
    setActionType('success');
    if (paidByCard) {
      setActionMsg('Your plan won’t renew. You keep it until the date shown.');
      setSub((s) => (s ? { ...s, auto_renew: false } : s));
    } else {
      setActionMsg('Subscription cancelled.');
      setSub((s) => (s ? { ...s, status: 'cancelled' } : s));
    }
  };

  // A membership counts while it's live and not past its end date.
  const hasMembership = Boolean(
    sub &&
      currentPlan &&
      (sub.status === 'active' || sub.status === 'trial' || sub.status === 'paused') &&
      (!sub.expires_at || new Date(sub.expires_at).getTime() > Date.now())
  );

  if (loading) {
    return (
      <div className={styles.page}>
        <div className={styles.loading}>Loading subscription info…</div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>Membership</h1>
        <p className={styles.subtitle}>
          Plans depend on your role and age group. Annual membership is the best value; monthly
          is the flexible option.
        </p>
      </div>

      {actionMsg && (
        <div className={`${styles.alert} ${styles[`alert-${actionType}`]}`}>
          {actionMsg}
        </div>
      )}

      {!hasMembership && !needsAge && (
        <div className={styles.currentPlan}>
          <div className={styles.currentLabel}>Current Plan</div>
          <div className={styles.currentName}>Free access</div>
          <div className={styles.renewDate}>
            {freeUntil
              ? `Your free access lasts until ${formatLongDate(freeUntil)}, when your join code expires. Choose a membership below before then to keep your account; after that date it is deactivated.`
              : 'Your free access has no end date. Choose a membership below any time for full access.'}
          </div>
        </div>
      )}

      {hasMembership && sub && currentPlan && (
        <div className={styles.currentPlan}>
          <div className={styles.currentLabel}>Current Plan</div>
          <div className={styles.currentName}>{currentPlan.name}</div>
          {isPaid(currentPlan) && !sub.granted_by && (
            <div className={styles.currentPrice}>
              {sub.billing_cycle === 'yearly' || !(Number(currentPlan.monthly_price) > 0)
                ? `${formatPrice(Number(currentPlan.yearly_price ?? 0))}/year`
                : `${formatPrice(Number(currentPlan.monthly_price))}/month`}
            </div>
          )}
          <span className={`${styles.badge} ${styles[`badge-${sub.status}`]}`}>
            {sub.status}
          </span>
          {sub.status === 'paused' && sub.stripe_subscription_id && (
            <div className={styles.renewDate}>
              Your last payment didn&apos;t go through. Update your card under Manage billing to
              get your plan back.
            </div>
          )}
          {sub.granted_by ? (
            <div className={styles.renewDate}>
              Granted by the M2D team, at no charge.{' '}
              {sub.expires_at
                ? `Full access until ${formatLongDate(sub.expires_at)}.`
                : 'No end date.'}
            </div>
          ) : (
            sub.expires_at &&
            isPaid(currentPlan) && (
              <div className={styles.renewDate}>
                {sub.auto_renew === false ? 'Ends' : 'Renews'}{' '}
                {new Date(sub.expires_at).toLocaleDateString()}
              </div>
            )
          )}
          {sub.granted_by ? null : isPaid(currentPlan) ? (
            <div className={styles.planActions}>
              {sub.stripe_subscription_id && (
                <button
                  onClick={handleManageBilling}
                  className={styles.manageBtn}
                  disabled={busy === 'billing'}
                >
                  {busy === 'billing' ? 'Opening…' : 'Manage billing'}
                </button>
              )}
              {sub.auto_renew !== false && (
                <button onClick={handleCancel} className={styles.cancelBtn}>
                  Cancel Subscription
                </button>
              )}
            </div>
          ) : (
            <div className={styles.renewDate}>
              The Free plan has no payments, so there&apos;s nothing to cancel. Upgrade below any
              time.
            </div>
          )}
        </div>
      )}

      {needsAge ? (
        <form className={styles.ageForm} onSubmit={saveAge}>
          <div className={styles.sectionTitle}>Add your date of birth to see your plans</div>
          <p className={styles.subtitle}>
            Membership prices depend on your age group. We only keep your birth year.
          </p>
          <div className={styles.ageRow}>
            <label htmlFor="sub-dob" className={styles.srOnly}>
              Date of birth
            </label>
            <input
              id="sub-dob"
              type="date"
              required
              value={dob}
              max={new Date().toISOString().slice(0, 10)}
              onChange={(e) => setDob(e.target.value)}
              className={styles.ageInput}
            />
            <button type="submit" className={styles.manageBtn}>
              Show my plans
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className={styles.sectionTitle}>Plans for you</div>
          {tiers.length === 0 && (
            <p className={styles.subtitle}>
              No plan matches your age group yet. Please contact the M2D team and we&apos;ll help
              you join.
            </p>
          )}
        </>
      )}
      <div className={styles.tiersGrid}>
        {tiers.map((tier) => {
          const isCurrent = sub?.plan_id === tier._id && sub.status !== 'cancelled';
          const ranks = tiers.map((t) => t.pricePerYear || t.pricePerMonth * 12);
          const theme = tierTheme(priceRank(tier.pricePerYear || tier.pricePerMonth * 12, ranks));
          const paid = tier.billing.length > 0;
          const monthlyTotal = tier.pricePerMonth * 12;
          const saving =
            tier.pricePerYear > 0 && monthlyTotal > tier.pricePerYear
              ? monthlyTotal - tier.pricePerYear
              : 0;
          return (
            <div
              key={tier._id}
              className={`${styles.tierCard} ${themes[theme]} ${isCurrent ? styles.tierCardActive : ''}`}
            >
              {isCurrent && <div className={styles.currentBadge}>Current</div>}
              <div className={styles.tierArtWrap}>
                <TierArt theme={theme} className={themes.art} />
              </div>
              {tier.ageLabel && <div className={styles.tierAge}>{tier.ageLabel}</div>}
              <div className={styles.tierName}>{tier.name}</div>
              {tier.pricePerYear > 0 ? (
                <div className={styles.tierPrice}>
                  {formatPrice(tier.pricePerYear)}
                  <span>/year</span>
                </div>
              ) : (
                <div className={styles.tierPrice}>
                  {paid ? formatPrice(tier.pricePerMonth) : 'Free'}
                  {paid && <span>/month</span>}
                </div>
              )}
              {tier.pricePerYear > 0 && tier.pricePerMonth > 0 && (
                <div className={styles.tierAlt}>
                  or {formatPrice(tier.pricePerMonth)}/month
                  {saving > 0 && <> · annual saves {formatPrice(saving)}</>}
                </div>
              )}
              {tier.pricePerYear > 0 && !(tier.pricePerMonth > 0) && (
                <div className={styles.tierAlt}>Annual only</div>
              )}
              {tier.description && <p className={styles.tierDesc}>{tier.description}</p>}
              {tier.features.length > 0 && (
                <ul className={styles.featureList}>
                  {tier.features.map((f, i) => (
                    <li key={i}>✓ {f}</li>
                  ))}
                </ul>
              )}
              {!isCurrent && (
                <div className={styles.tierActions}>
                  {paid ? (
                    tier.billing.map((cycle, i) => (
                      <button
                        key={cycle}
                        onClick={() => handleSubscribe(tier._id, cycle)}
                        className={i === 0 ? styles.subscribeBtn : styles.subscribeAlt}
                        disabled={busy !== null}
                      >
                        {busy === `${tier._id}:${cycle}`
                          ? 'Opening checkout…'
                          : cycle === 'yearly'
                            ? 'Join annually'
                            : 'Pay monthly'}
                      </button>
                    ))
                  ) : (
                    <button
                      onClick={() => handleSubscribe(tier._id)}
                      className={styles.subscribeBtn}
                      disabled={busy !== null}
                    >
                      Switch to Free
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
