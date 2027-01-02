import type { PgDatabase } from 'drizzle-orm/pg-core';
import type { PermitLookup } from '../src/shared/rules';
import type { TierId } from '../src/shared/catalog';
import type { Printful } from './printful';
import type * as schema from './schema';

export type DB = PgDatabase<any, typeof schema>;

/** What a payment provider has to do. Stripe implements it in production. */
export interface Payments {
  checkout(o: { orderId: string; number: number; email: string; lines: { name: string; quantity: number; unitCents: number }[] }): Promise<{ id: string; url: string }>;
  subscribe(o: { businessId: string; tier: TierId; email: string; customerId: string | null }): Promise<string>;
  changeTier(o: { subscriptionId: string; tier: TierId }): Promise<void>;
  billingPortal(customerId: string): Promise<string>;
  onboard(o: { accountId: string | null; /** Our own id for the account holder, and the page to come back to. */ owner: { businessId: string } | { driverId: string }; back: string; name: string; email: string }): Promise<{ accountId: string; url: string }>;
  accountReady(accountId: string): Promise<boolean>;
  refund(o: { paymentIntentId: string; cents: number; key: string }): Promise<string>;
  transfer(o: { cents: number; accountId: string; chargeId: string; group: string; key: string }): Promise<string>;
  readWebhook(raw: string, signature: string): Promise<PaymentEvent | null>;
}
export type PaymentEvent =
  | { type: 'order_paid'; orderId: string; paymentIntentId: string; chargeId: string; totalCents: number }
  | { type: 'order_failed'; orderId: string }
  | { type: 'membership'; businessId: string; tier: TierId; subscriptionId: string | null; customerId: string | null }
  | { type: 'dispute'; detail: string };

export type Deps = {
  db: DB;
  mail: (to: string, subject: string, text: string) => Promise<void>;
  payments: Payments | null;
  lookupPermit: (id: string) => Promise<PermitLookup>;
  /** Turns a street address into a map point. Without it, maps place each stop at the middle of its ZIP. */
  geocode?: (query: string) => Promise<{ lat: number; lng: number } | null>;
  /** Venue 44's Printful account. Without it, the merch pages show products but hosts ask for a quote instead of designing. */
  printful?: Printful | null;
  config: {
    url: string;
    /** Orders are marked paid without a card. Never on for real customers. */
    testPayments: boolean;
    /** Return sign-in codes in the response. Development and preview only. */
    showCodes: boolean;
    secureCookies: boolean;
    adminEmails: string[];
    /** A fixed code for one account, so Apple and Google reviewers can sign in. */
    reviewLogin: { email: string; code: string } | null;
    jobSecret: string;
    insuranceUrl: string;
  };
};
