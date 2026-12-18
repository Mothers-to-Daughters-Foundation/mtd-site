import { beforeEach, describe, expect, it, vi } from 'vitest';
import type Stripe from 'stripe';

const activateSubscription = vi.fn();
const updates: { table: string; values: Record<string, unknown>; filters: [string, unknown][] }[] = [];

// Minimal stand-in for the Supabase query builder: records updates and
// answers maybeSingle() with whatever `lookup` holds.
let lookup: Record<string, unknown> | null = null;
function builder(table: string) {
  const filters: [string, unknown][] = [];
  let values: Record<string, unknown> | null = null;
  const b: Record<string, unknown> = {
    select: () => b,
    update: (v: Record<string, unknown>) => ((values = v), b),
    eq: (col: string, val: unknown) => (filters.push([col, val]), b),
    is: (col: string, val: unknown) => (filters.push([col, val]), b),
    maybeSingle: async () => ({ data: lookup, error: null }),
    then: (resolve: (r: unknown) => void) => {
      if (values) updates.push({ table, values, filters });
      resolve({ data: null, error: null });
    },
  };
  return b;
}

vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: builder }) }));
vi.mock('@/lib/supabase/subscriptions', () => ({
  activateSubscription: (...args: unknown[]) => activateSubscription(...args),
}));

const { syncStripeSubscription } = await import('./stripe-sync');

function sub(over: Partial<Stripe.Subscription> & { id: string }): Stripe.Subscription {
  return {
    status: 'active',
    customer: 'cus_1',
    created: 100,
    cancel_at_period_end: false,
    cancel_at: null,
    canceled_at: null,
    metadata: { user_id: 'user-1', plan_id: 'plan-1' },
    items: { data: [{ current_period_end: 1767225600 }] },
    ...over,
  } as unknown as Stripe.Subscription;
}

function fakeStripe(live: Stripe.Subscription[]) {
  const cancel = vi.fn(async () => ({}));
  const stripe = {
    subscriptions: { list: vi.fn(async () => ({ data: live })), cancel },
  } as unknown as Stripe;
  return { stripe, cancel };
}

beforeEach(() => {
  activateSubscription.mockReset().mockResolvedValue({ ok: true });
  updates.length = 0;
  lookup = null;
});

describe('syncStripeSubscription', () => {
  it('activates a paid subscription with Stripe’s paid-through date', async () => {
    const s = sub({ id: 'sub_new' });
    const { stripe, cancel } = fakeStripe([s]);
    expect(await syncStripeSubscription(stripe, s)).toEqual({ ok: true, action: 'activated' });
    expect(activateSubscription).toHaveBeenCalledWith({
      userId: 'user-1',
      planId: 'plan-1',
      billingCycle: 'monthly',
      expiresAt: '2026-01-01T00:00:00.000Z',
      autoRenew: true,
      stripeSubscriptionId: 'sub_new',
    });
    expect(cancel).not.toHaveBeenCalled();
  });

  it('cancels the older subscription when someone switches plans', async () => {
    const old = sub({ id: 'sub_old', created: 50 });
    const s = sub({ id: 'sub_new', created: 100 });
    const { stripe, cancel } = fakeStripe([old, s]);
    await syncStripeSubscription(stripe, s);
    expect(cancel).toHaveBeenCalledWith('sub_old');
    expect(activateSubscription).toHaveBeenCalled();
  });

  it('never lets a late event for the old subscription take over', async () => {
    const old = sub({ id: 'sub_old', created: 50 });
    const s = sub({ id: 'sub_new', created: 100 });
    const { stripe, cancel } = fakeStripe([old, s]);
    expect(await syncStripeSubscription(stripe, old)).toEqual({ ok: true, action: 'superseded' });
    expect(cancel).toHaveBeenCalledWith('sub_old');
    expect(activateSubscription).not.toHaveBeenCalled();
  });

  it('marks a plan set to cancel as not renewing, but keeps it active', async () => {
    const s = sub({ id: 'sub_1', cancel_at_period_end: true });
    await syncStripeSubscription(fakeStripe([s]).stripe, s);
    expect(activateSubscription.mock.calls[0][0].autoRenew).toBe(false);
  });

  it('ends only the matching row when Stripe cancels', async () => {
    const s = sub({ id: 'sub_1', status: 'canceled', canceled_at: 1767225600 });
    expect(await syncStripeSubscription(fakeStripe([]).stripe, s)).toEqual({ ok: true, action: 'updated' });
    const u = updates.find((x) => x.table === 'subscriptions');
    expect(u?.values).toMatchObject({ status: 'cancelled', is_current: false, auto_renew: false });
    expect(u?.filters).toContainEqual(['stripe_subscription_id', 'sub_1']);
    expect(activateSubscription).not.toHaveBeenCalled();
  });

  it('pauses access when a renewal fails', async () => {
    const s = sub({ id: 'sub_1', status: 'past_due' });
    await syncStripeSubscription(fakeStripe([s]).stripe, s);
    const u = updates.find((x) => x.table === 'subscriptions');
    expect(u?.values).toMatchObject({ status: 'paused' });
    expect(u?.values).not.toHaveProperty('is_current');
  });

  it('ignores subscriptions that are not ours', async () => {
    const s = sub({ id: 'sub_x', metadata: {} });
    expect(await syncStripeSubscription(fakeStripe([]).stripe, s)).toEqual({ ok: true, action: 'ignored' });
    expect(updates).toHaveLength(0);
  });
});
