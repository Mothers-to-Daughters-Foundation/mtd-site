import { describe, expect, it } from 'vitest';
import Stripe from 'stripe';
import {
  idOf,
  isLiveStripeStatus,
  mapStripeStatus,
  paidThrough,
  subscriptionIdFromEvent,
} from './stripe';

describe('mapStripeStatus', () => {
  it('only active and trialing unlock the plan', () => {
    expect(mapStripeStatus('active')).toBe('active');
    expect(mapStripeStatus('trialing')).toBe('trial');
    expect(mapStripeStatus('past_due')).toBe('paused');
    expect(mapStripeStatus('unpaid')).toBe('paused');
    expect(mapStripeStatus('incomplete')).toBe('paused');
    expect(mapStripeStatus('canceled')).toBe('cancelled');
    expect(mapStripeStatus('incomplete_expired')).toBe('expired');
  });

  it('treats anything Stripe could still charge as live', () => {
    expect(isLiveStripeStatus('past_due')).toBe(true);
    expect(isLiveStripeStatus('canceled')).toBe(false);
    expect(isLiveStripeStatus('incomplete_expired')).toBe(false);
  });
});

describe('paidThrough', () => {
  it('reads the period end from the subscription item', () => {
    const sub = { items: { data: [{ current_period_end: 1767225600 }] } } as unknown as Stripe.Subscription;
    expect(paidThrough(sub)).toBe('2026-01-01T00:00:00.000Z');
  });

  it('is null without items', () => {
    expect(paidThrough({ items: { data: [] } } as unknown as Stripe.Subscription)).toBeNull();
  });
});

describe('idOf', () => {
  it('handles ids, expanded objects and nothing', () => {
    expect(idOf('sub_1')).toBe('sub_1');
    expect(idOf({ id: 'sub_2' })).toBe('sub_2');
    expect(idOf(null)).toBeNull();
  });
});

describe('subscriptionIdFromEvent', () => {
  const event = (type: string, object: object) => ({ type, data: { object } }) as unknown as Stripe.Event;

  it('finds the subscription on each event we handle', () => {
    expect(
      subscriptionIdFromEvent(event('checkout.session.completed', { mode: 'subscription', subscription: 'sub_a' }))
    ).toBe('sub_a');
    expect(
      subscriptionIdFromEvent(
        event('invoice.paid', { parent: { subscription_details: { subscription: 'sub_b' } } })
      )
    ).toBe('sub_b');
    expect(subscriptionIdFromEvent(event('customer.subscription.deleted', { id: 'sub_c' }))).toBe('sub_c');
  });

  it('ignores one-off payments and other events', () => {
    expect(
      subscriptionIdFromEvent(event('checkout.session.completed', { mode: 'payment', subscription: null }))
    ).toBeNull();
    expect(subscriptionIdFromEvent(event('invoice.paid', { parent: null }))).toBeNull();
    expect(subscriptionIdFromEvent(event('customer.created', { id: 'cus_1' }))).toBeNull();
  });
});

describe('webhook signatures', () => {
  const stripe = new Stripe('sk_test_dummy');
  const secret = 'whsec_test_secret';
  const payload = JSON.stringify({ id: 'evt_1', object: 'event', type: 'invoice.paid', data: { object: {} } });

  it('accepts a payload signed with our secret', () => {
    const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
    expect(stripe.webhooks.constructEvent(payload, header, secret).id).toBe('evt_1');
  });

  it('rejects a forged or altered payload', () => {
    const header = stripe.webhooks.generateTestHeaderString({ payload, secret: 'whsec_wrong' });
    expect(() => stripe.webhooks.constructEvent(payload, header, secret)).toThrow();
    const good = stripe.webhooks.generateTestHeaderString({ payload, secret });
    expect(() => stripe.webhooks.constructEvent(payload.replace('evt_1', 'evt_2'), good, secret)).toThrow();
  });
});
