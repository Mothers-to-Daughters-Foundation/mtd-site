'use client';

import { useState, useEffect } from 'react';
import TierArt, { priceRank, tierTheme } from '@/components/membership/TierArt';
import themes from '@/components/membership/TierArt.module.css';
import styles from './page.module.css';

interface Tier {
  _id: string;
  name: string;
  description: string;
  pricePerMonth: number;
  features: string[];
  isActive: boolean;
}

interface Subscription {
  id: string;
  plan_id: string;
  status: string;
  expires_at?: string | null;
  auto_renew?: boolean;
  stripe_subscription_id?: string | null;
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

export default function MenteeSubscriptionPage() {
  const [tiers, setTiers] = useState<Tier[]>([]);
  const [sub, setSub] = useState<Subscription | null>(null);
  const [currentTier, setCurrentTier] = useState<Tier | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState('');
  const [actionType, setActionType] = useState<'success' | 'error' | ''>('');
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      const [tiersRes, subRes] = await Promise.all([
        fetch('/api/subscriptions/plans'),
        fetch('/api/subscriptions/me'),
      ]);
      const tiersData: Tier[] = tiersRes.ok ? await tiersRes.json() : [];
      const subJson = subRes.ok ? await subRes.json() : null;
      const subscription: Subscription | null = subJson?.subscription ?? null;
      setTiers(tiersData.filter((t) => t.isActive));
      setSub(subscription);
      if (subscription) {
        setCurrentTier(
          tiersData.find((t) => t._id === subscription.plan_id) ?? null
        );
      }
      setLoading(false);

      const returned = new URLSearchParams(window.location.search).get('checkout');
      const message = returned ? RETURN_MESSAGES[returned] : undefined;
      if (message) {
        setActionType(message.type);
        setActionMsg(message.text);
        window.history.replaceState(null, '', window.location.pathname);
      }
    };
    load();
  }, []);

  const showError = (text: string) => {
    setActionType('error');
    setActionMsg(text);
  };

  // Send them to Stripe's secure payment page (or straight back for Free).
  const handleSubscribe = async (tierId: string) => {
    setActionMsg('');
    setBusy(tierId);
    try {
      const res = await fetch('/api/subscriptions/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tierId }),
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
      ? 'Cancel your membership? You keep your plan until the end of the month you’ve paid for.'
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
        <h1 className={styles.title}>Subscription</h1>
        <p className={styles.subtitle}>Manage your membership plan</p>
      </div>

      {actionMsg && (
        <div className={`${styles.alert} ${styles[`alert-${actionType}`]}`}>
          {actionMsg}
        </div>
      )}

      {sub && sub.status !== 'cancelled' && currentTier && (
        <div className={styles.currentPlan}>
          <div className={styles.currentLabel}>Current Plan</div>
          <div className={styles.currentName}>{currentTier.name}</div>
          <div className={styles.currentPrice}>${(currentTier.pricePerMonth / 100).toFixed(2)}/mo</div>
          <span className={`${styles.badge} ${styles[`badge-${sub.status}`]}`}>
            {sub.status}
          </span>
          {sub.status === 'paused' && sub.stripe_subscription_id && (
            <div className={styles.renewDate}>
              Your last payment didn&apos;t go through. Update your card under Manage billing to
              get your plan back.
            </div>
          )}
          {sub.expires_at && currentTier.pricePerMonth > 0 && (
            <div className={styles.renewDate}>
              {sub.auto_renew === false ? 'Ends' : 'Renews'}{' '}
              {new Date(sub.expires_at).toLocaleDateString()}
            </div>
          )}
          {currentTier.pricePerMonth > 0 ? (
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

      <div className={styles.sectionTitle}>Available Plans</div>
      <div className={styles.tiersGrid}>
        {tiers.map((tier) => {
          const isCurrent = sub?.plan_id === tier._id && sub.status !== 'cancelled';
          const theme = tierTheme(priceRank(tier.pricePerMonth, tiers.map((t) => t.pricePerMonth)));
          return (
            <div
              key={tier._id}
              className={`${styles.tierCard} ${themes[theme]} ${isCurrent ? styles.tierCardActive : ''}`}
            >
              {isCurrent && <div className={styles.currentBadge}>Current</div>}
              <div className={styles.tierArtWrap}>
                <TierArt theme={theme} className={themes.art} />
              </div>
              <div className={styles.tierName}>{tier.name}</div>
              <div className={styles.tierPrice}>${(tier.pricePerMonth / 100).toFixed(2)}<span>/mo</span></div>
              {tier.description && (
                <p className={styles.tierDesc}>{tier.description}</p>
              )}
              {tier.features.length > 0 && (
                <ul className={styles.featureList}>
                  {tier.features.map((f, i) => (
                    <li key={i}>✓ {f}</li>
                  ))}
                </ul>
              )}
              {!isCurrent && (
                <button
                  onClick={() => handleSubscribe(tier._id)}
                  className={styles.subscribeBtn}
                  disabled={busy !== null}
                >
                  {busy === tier._id
                    ? 'Opening checkout…'
                    : tier.pricePerMonth > 0
                      ? `Join ${tier.name}`
                      : 'Switch to Free'}
                </button>
              )}
            </div>
          );
        })}
      </div>

    </div>
  );
}
