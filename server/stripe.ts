import Stripe from 'stripe';
import { TIERS, type TierId } from '../src/shared/catalog';
import type { PaymentEvent, Payments } from './deps';

const LOOKUP = { pro: 'venue44_pro_monthly', premium: 'venue44_premium_monthly' } as const;
const tierOf = (key: string | null | undefined): TierId => (Object.entries(LOOKUP).find(([, v]) => v === key)?.[0] as TierId) ?? 'listed';
const idOf = (x: string | { id: string } | null | undefined) => (typeof x === 'string' ? x : x?.id ?? null);

/**
 * Venue 44 takes the whole payment, holds it, and sends each business its share a day after the rental ends.
 * That is Stripe's "separate charges and transfers", which also lets one cart hold items from several businesses.
 */
export function stripePayments(key: string, webhookSecret: string, url: string): Payments {
  const client = new Stripe(key);

  /** Finds the monthly price for a tier, and creates it the first time anyone asks. */
  async function priceFor(tier: 'pro' | 'premium') {
    const found = await client.prices.list({ lookup_keys: [LOOKUP[tier]], active: true, limit: 1 });
    if (found.data[0]) return found.data[0].id;
    const made = await client.prices.create({ currency: 'usd', unit_amount: TIERS[tier].monthly, recurring: { interval: 'month' }, lookup_key: LOOKUP[tier], product_data: { name: `Venue 44 ${TIERS[tier].name}` } }, { idempotencyKey: `price-${LOOKUP[tier]}` });
    return made.id;
  }
  async function membership(sub: Stripe.Subscription): Promise<PaymentEvent | null> {
    const businessId = sub.metadata.businessId;
    if (!businessId) return null;
    // Past due keeps its tier while Stripe retries the card. Stripe cancels it if the retries fail.
    const on = ['active', 'trialing', 'past_due'].includes(sub.status);
    if (!on && !['canceled', 'unpaid', 'incomplete_expired'].includes(sub.status)) return null;
    return { type: 'membership', businessId, tier: on ? tierOf(sub.items.data[0]?.price.lookup_key) : 'listed', subscriptionId: on ? sub.id : null, customerId: idOf(sub.customer) };
  }

  return {
    async checkout(o) {
      const s = await client.checkout.sessions.create({
        mode: 'payment', integration_identifier: 'venue44-cart-qmzrtkwd', customer_email: o.email, client_reference_id: o.orderId, metadata: { orderId: o.orderId },
        line_items: o.lines.map((l) => ({ quantity: l.quantity, price_data: { currency: 'usd', unit_amount: l.unitCents, product_data: { name: l.name } } })),
        payment_intent_data: { transfer_group: o.orderId, description: `Venue 44 order ${o.number}`, metadata: { orderId: o.orderId } },
        expires_at: Math.floor(Date.now() / 1000) + 31 * 60, success_url: `${url}/paid?order=${o.orderId}`, cancel_url: `${url}/cart`,
      }, { idempotencyKey: `order-${o.orderId}` });
      return { id: s.id, url: s.url! };
    },
    async subscribe(o) {
      if (o.tier === 'listed') throw new Error('Listed is free');
      const s = await client.checkout.sessions.create({
        mode: 'subscription', integration_identifier: 'venue44-membership-hvbxnpyc', ...(o.customerId ? { customer: o.customerId } : { customer_email: o.email }), metadata: { businessId: o.businessId },
        line_items: [{ price: await priceFor(o.tier), quantity: 1 }], subscription_data: { metadata: { businessId: o.businessId } }, success_url: `${url}/business/membership?done=1`, cancel_url: `${url}/business/membership`,
      });
      return s.url!;
    },
    async changeTier(o) {
      if (o.tier === 'listed') { await client.subscriptions.update(o.subscriptionId, { cancel_at_period_end: true }); return; }
      const sub = await client.subscriptions.retrieve(o.subscriptionId);
      await client.subscriptions.update(o.subscriptionId, { cancel_at_period_end: false, proration_behavior: 'always_invoice', items: [{ id: sub.items.data[0].id, price: await priceFor(o.tier) }] });
    },
    async billingPortal(customer) { return (await client.billingPortal.sessions.create({ customer, return_url: `${url}/business/membership` })).url; },
    async onboard(o) {
      const accountId = o.accountId ?? (await client.v2.core.accounts.create({
        contact_email: o.email, display_name: o.name, dashboard: 'express', identity: { country: 'us' },
        defaults: { responsibilities: { fees_collector: 'application', losses_collector: 'application' } },
        configuration: { recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } } }, metadata: { businessId: o.businessId },
      }, { idempotencyKey: `account-${o.businessId}` })).id;
      const link = await client.v2.core.accountLinks.create({ account: accountId, use_case: { type: 'account_onboarding', account_onboarding: { refresh_url: `${url}/business/dashboard?payouts=again`, return_url: `${url}/business/dashboard?payouts=done` } } });
      return { accountId, url: link.url };
    },
    async accountReady(id) {
      const a = await client.v2.core.accounts.retrieve(id, { include: ['configuration.recipient'] });
      return a.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status === 'active';
    },
    async refund(o) { return (await client.refunds.create({ payment_intent: o.paymentIntentId, amount: o.cents }, { idempotencyKey: o.key })).id; },
    async transfer(o) { return (await client.transfers.create({ amount: o.cents, currency: 'usd', destination: o.accountId, source_transaction: o.chargeId, transfer_group: o.group }, { idempotencyKey: o.key })).id; },
    async readWebhook(raw, signature) {
      const e = await client.webhooks.constructEventAsync(raw, signature, webhookSecret);
      if (e.type === 'checkout.session.completed' || e.type === 'checkout.session.async_payment_succeeded') {
        const s = e.data.object, orderId = s.metadata?.orderId, pi = idOf(s.payment_intent);
        if (s.mode !== 'payment' || !orderId || !pi || s.payment_status === 'unpaid') return null;
        const intent = await client.paymentIntents.retrieve(pi);
        return { type: 'order_paid', orderId, paymentIntentId: pi, chargeId: idOf(intent.latest_charge)!, totalCents: s.amount_total ?? 0 };
      }
      if (e.type === 'checkout.session.async_payment_failed' || e.type === 'checkout.session.expired') {
        const orderId = e.data.object.metadata?.orderId;
        return orderId ? { type: 'order_failed', orderId } : null;
      }
      // The event may arrive late or out of order, so read the subscription as it is now.
      if (e.type === 'customer.subscription.created' || e.type === 'customer.subscription.updated' || e.type === 'customer.subscription.deleted') return membership(await client.subscriptions.retrieve(e.data.object.id));
      if (e.type === 'charge.dispute.created') return { type: 'dispute', detail: `Stripe opened dispute ${e.data.object.id} for $${(e.data.object.amount / 100).toFixed(2)}. Answer it in the Stripe Dashboard before the deadline.` };
      return null;
    },
  };
}
