import { sql } from 'drizzle-orm';
import { bigserial, boolean, customType, date, doublePrecision, index, integer, jsonb, pgTable, primaryKey, real, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import type { Leg, RunStatus, Vehicle } from '../src/shared/driving';

const id = () => uuid('id').primaryKey().defaultRandom();
/** Always reads back as a full ISO string, because phones cannot parse the format Postgres prints. */
const at = customType<{ data: string; driverData: string }>({
  dataType: () => 'timestamp with time zone',
  fromDriver: (v) => new Date(String(v).replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00')).toISOString(),
});
const created = () => at('created_at').notNull().default(sql`now()`);
const bytea = customType<{ data: Uint8Array; driverData: Uint8Array }>({ dataType: () => 'bytea' });

export const users = pgTable('users', {
  id: id(), email: text('email').notNull().unique(), name: text('name').notNull().default(''), phone: text('phone').notNull().default(''),
  admin: boolean('admin').notNull().default(false), stripeCustomerId: text('stripe_customer_id'), createdAt: created(),
});
export const loginCodes = pgTable('login_codes', {
  id: id(), email: text('email').notNull(), codeHash: text('code_hash').notNull(), attempts: integer('attempts').notNull().default(0), expiresAt: at('expires_at').notNull(), createdAt: created(),
}, (t) => [index('login_codes_email').on(t.email)]);
export const sessions = pgTable('sessions', {
  tokenHash: text('token_hash').primaryKey(), userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }), expiresAt: at('expires_at').notNull(), createdAt: created(),
});
export const uploads = pgTable('uploads', {
  id: id(), ownerId: uuid('owner_id').references(() => users.id, { onDelete: 'set null' }), mime: text('mime').notNull(), name: text('name').notNull().default(''), isPrivate: boolean('is_private').notNull(), bytes: bytea('bytes').notNull(), createdAt: created(),
});

export const businesses = pgTable('businesses', {
  id: id(), slug: text('slug').notNull().unique(), ownerId: uuid('owner_id').references(() => users.id, { onDelete: 'set null' }),
  name: text('name').notNull(), category: text('category').notNull(), moreCategories: jsonb('more_categories').$type<string[]>().notNull().default([]),
  tagline: text('tagline').notNull().default(''), about: text('about').notNull().default(''), phone: text('phone').notNull().default(''), website: text('website').notNull().default(''),
  zip: text('zip').notNull(), city: text('city').notNull(), address: text('address').notNull().default(''), radiusMiles: integer('radius_miles').notNull().default(25),
  minGuests: integer('min_guests'), maxGuests: integer('max_guests'), priceFromCents: integer('price_from_cents'), priceUnit: text('price_unit').notNull().default('event'),
  facts: jsonb('facts').$type<Record<string, string>>().notNull().default({}), photos: jsonb('photos').$type<string[]>().notNull().default([]), blockedDates: jsonb('blocked_dates').$type<string[]>().notNull().default([]),
  deliveryFeeCents: integer('delivery_fee_cents').notNull().default(0), offersDelivery: boolean('offers_delivery').notNull().default(true), offersPickup: boolean('offers_pickup').notNull().default(true),
  tier: text('tier').$type<'listed' | 'pro' | 'premium'>().notNull().default('listed'),
  status: text('status').$type<'draft' | 'live' | 'review' | 'waitlist' | 'suspended'>().notNull().default('draft'),
  permitNo: text('permit_no').notNull().default(''), insuranceDocId: uuid('insurance_doc_id'), insuranceExpires: date('insurance_expires', { mode: 'string' }), insuranceVerified: boolean('insurance_verified').notNull().default(false), ridesVerified: boolean('rides_verified').notNull().default(false),
  approvedAt: at('approved_at'), stripeAccountId: text('stripe_account_id'), payoutsReady: boolean('payouts_ready').notNull().default(false), stripeSubscriptionId: text('stripe_subscription_id'),
  leadCredits: integer('lead_credits').notNull().default(0), isSample: boolean('is_sample').notNull().default(false), createdAt: created(),
}, (t) => [index('businesses_status').on(t.status, t.category), index('businesses_owner').on(t.ownerId)]);
export const businessChecks = pgTable('business_checks', {
  id: id(), businessId: uuid('business_id').notNull().references(() => businesses.id, { onDelete: 'cascade' }), kind: text('kind').notNull(), result: text('result').notNull(), detail: text('detail').notNull(), createdAt: created(),
}, (t) => [index('checks_business').on(t.businessId)]);

export const items = pgTable('items', {
  id: id(), businessId: uuid('business_id').notNull().references(() => businesses.id, { onDelete: 'cascade' }), name: text('name').notNull(), category: text('category').notNull(), description: text('description').notNull().default(''),
  priceCents: integer('price_cents').notNull(), unit: text('unit').notNull().default('each'), quantity: integer('quantity').notNull().default(1), bufferHours: integer('buffer_hours').notNull().default(2), photo: text('photo').notNull().default(''), active: boolean('active').notNull().default(true), createdAt: created(),
}, (t) => [index('items_business').on(t.businessId), index('items_category').on(t.category)]);

export const events = pgTable('events', {
  id: id(), userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }), type: text('type').notNull(), title: text('title').notNull(), date: date('date', { mode: 'string' }).notNull(), guests: integer('guests').notNull(), zip: text('zip').notNull(), budgetCents: integer('budget_cents').notNull().default(0), createdAt: created(),
}, (t) => [index('events_user').on(t.userId)]);
export const checklistItems = pgTable('checklist_items', {
  id: id(), eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }), key: text('key').notNull(), label: text('label').notNull(), kind: text('kind').$type<'quote' | 'rent' | 'print' | 'task'>().notNull(), target: text('target').notNull().default(''), weeks: integer('weeks').notNull().default(1), status: text('status').$type<'open' | 'started' | 'done' | 'skipped'>().notNull().default('open'),
}, (t) => [index('checklist_event').on(t.eventId)]);

export const requests = pgTable('requests', {
  id: id(), userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }), eventId: uuid('event_id').references(() => events.id, { onDelete: 'set null' }), category: text('category').notNull(), details: text('details').notNull(), date: date('date', { mode: 'string' }).notNull(), guests: integer('guests').notNull(), zip: text('zip').notNull(), budgetCents: integer('budget_cents').notNull(), createdAt: created(),
}, (t) => [index('requests_user').on(t.userId)]);
export const leads = pgTable('leads', {
  id: id(), requestId: uuid('request_id').notNull().references(() => requests.id, { onDelete: 'cascade' }), businessId: uuid('business_id').notNull().references(() => businesses.id, { onDelete: 'cascade' }),
  status: text('status').$type<'held' | 'new' | 'quoted' | 'won' | 'lost' | 'declined' | 'credited'>().notNull(), checks: jsonb('checks').$type<{ key: string; ok: boolean; text: string }[]>().notNull().default([]), visibleAt: at('visible_at').notNull().default(sql`now()`), quoteCents: integer('quote_cents'), quoteNote: text('quote_note').notNull().default(''), createdAt: created(),
}, (t) => [uniqueIndex('leads_once').on(t.requestId, t.businessId), index('leads_business').on(t.businessId, t.createdAt)]);
export const messages = pgTable('messages', {
  id: id(), leadId: uuid('lead_id').references(() => leads.id, { onDelete: 'cascade' }), bookingId: uuid('booking_id'), senderId: uuid('sender_id').references(() => users.id, { onDelete: 'set null' }), body: text('body').notNull(), createdAt: created(),
}, (t) => [index('messages_lead').on(t.leadId, t.createdAt), index('messages_booking').on(t.bookingId, t.createdAt)]);

export const orders = pgTable('orders', {
  id: id(), number: integer('number').generatedAlwaysAsIdentity({ startWith: 44001 }), userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }), eventId: uuid('event_id').references(() => events.id, { onDelete: 'set null' }),
  status: text('status').$type<'pending' | 'paid' | 'expired' | 'refunded'>().notNull().default('pending'), itemsCents: integer('items_cents').notNull(), printCents: integer('print_cents').notNull(), deliveryCents: integer('delivery_cents').notNull(), taxCents: integer('tax_cents').notNull(), totalCents: integer('total_cents').notNull(),
  address: text('address').notNull().default(''), zip: text('zip').notNull().default(''), phone: text('phone').notNull().default(''), isTest: boolean('is_test').notNull().default(false), stripeSessionId: text('stripe_session_id').unique(), stripePaymentIntentId: text('stripe_payment_intent_id'), stripeChargeId: text('stripe_charge_id'), expiresAt: at('expires_at').notNull(), paidAt: at('paid_at'), createdAt: created(),
}, (t) => [index('orders_user').on(t.userId)]);
export const bookings = pgTable('bookings', {
  id: id(), orderId: uuid('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }), businessId: uuid('business_id').notNull().references(() => businesses.id), how: text('how').$type<'pickup' | 'delivery'>().notNull(),
  startAt: at('start_at').notNull(), endAt: at('end_at').notNull(), status: text('status').$type<'unpaid' | 'requested' | 'accepted' | 'declined' | 'out' | 'returned' | 'paid_out' | 'cancelled'>().notNull().default('unpaid'),
  itemsCents: integer('items_cents').notNull(), deliveryCents: integer('delivery_cents').notNull(), taxCents: integer('tax_cents').notNull(), feeRate: real('fee_rate').notNull(), feeCents: integer('fee_cents').notNull(), cardCostCents: integer('card_cost_cents').notNull(), payoutCents: integer('payout_cents').notNull(),
  confirmBy: at('confirm_by'), driverCents: integer('driver_cents').notNull().default(0), refundId: text('refund_id'), transferId: text('transfer_id'), returnedAt: at('returned_at'), createdAt: created(),
}, (t) => [index('bookings_business').on(t.businessId, t.status), index('bookings_order').on(t.orderId)]);
export const bookingLines = pgTable('booking_lines', {
  id: id(), bookingId: uuid('booking_id').notNull().references(() => bookings.id, { onDelete: 'cascade' }), itemId: uuid('item_id').references(() => items.id, { onDelete: 'set null' }), name: text('name').notNull(), quantity: integer('quantity').notNull(), unitCents: integer('unit_cents').notNull(),
}, (t) => [index('lines_item').on(t.itemId)]);

/** People and companies who carry rentals. A company signs in with one account and sends its own crew. */
export const drivers = pgTable('drivers', {
  id: id(), userId: uuid('user_id').unique().references(() => users.id, { onDelete: 'set null' }), kind: text('kind').$type<'solo' | 'company'>().notNull().default('solo'), name: text('name').notNull(), company: text('company').notNull().default(''), phone: text('phone').notNull().default(''),
  zip: text('zip').notNull(), city: text('city').notNull(), radiusMiles: integer('radius_miles').notNull().default(20), vehicle: text('vehicle').$type<Vehicle>().notNull(), crew: integer('crew').notNull().default(1),
  licenseDocId: uuid('license_doc_id'), insuranceDocId: uuid('insurance_doc_id'), insuranceExpires: date('insurance_expires', { mode: 'string' }), docsVerified: boolean('docs_verified').notNull().default(false),
  status: text('status').$type<'live' | 'review' | 'waitlist' | 'suspended'>().notNull().default('review'), stripeAccountId: text('stripe_account_id'), payoutsReady: boolean('payouts_ready').notNull().default(false), isSample: boolean('is_sample').notNull().default(false), createdAt: created(),
  /** When the driver agreed to share their position during their runs. Null means never asked, or said no. */
  locationConsentAt: at('location_consent_at'),
}, (t) => [index('drivers_status').on(t.status)]);
/** One trip for one booking: the delivery, or the pickup afterwards. The shop pays for it out of its own payout. */
export const runs = pgTable('runs', {
  id: id(), bookingId: uuid('booking_id').notNull().references(() => bookings.id, { onDelete: 'cascade' }), driverId: uuid('driver_id').references(() => drivers.id, { onDelete: 'set null' }), leg: text('leg').$type<Leg>().notNull(), status: text('status').$type<RunStatus>().notNull().default('open'),
  payCents: integer('pay_cents').notNull(), vehicle: text('vehicle').$type<Vehicle>().notNull(), crew: integer('crew').notNull().default(1), miles: real('miles').notNull(), note: text('note').notNull().default(''),
  arriveAt: at('arrive_at').notNull(), etaAt: at('eta_at').notNull(), takenAt: at('taken_at'), loadedAt: at('loaded_at'), arrivedAt: at('arrived_at'), doneAt: at('done_at'), photoId: uuid('photo_id'), paidAt: at('paid_at'), transferId: text('transfer_id'), createdAt: created(),
}, (t) => [index('runs_booking').on(t.bookingId), index('runs_driver').on(t.driverId, t.status), index('runs_open').on(t.status, t.arriveAt), uniqueIndex('runs_one_per_leg').on(t.bookingId, t.leg).where(sql`status in ('open', 'taken', 'loaded', 'arrived', 'done')`)]);

export const printProducts = pgTable('print_products', {
  id: id(), slug: text('slug').notNull().unique(), name: text('name').notNull(), section: text('section').notNull(), description: text('description').notNull().default(''), ratio: real('ratio').notNull().default(1), shape: text('shape').$type<'card' | 'banner' | 'sign' | 'round' | 'fold' | 'box'>().notNull().default('card'),
  options: jsonb('options').$type<{ id: string; label: string; priceCents: number; sku?: string }[]>().notNull(), active: boolean('active').notNull().default(false), sort: integer('sort').notNull().default(0),
});
export const printJobs = pgTable('print_jobs', {
  id: id(), orderId: uuid('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }), productId: uuid('product_id').references(() => printProducts.id, { onDelete: 'set null' }), name: text('name').notNull(), optionLabel: text('option_label').notNull(), priceCents: integer('price_cents').notNull(), designCents: integer('design_cents').notNull().default(0), design: text('design').$type<'upload' | 'wild'>().notNull(), artworkId: uuid('artwork_id'), brief: text('brief').notNull().default(''),
  status: text('status').$type<'unpaid' | 'file_check' | 'designing' | 'proof' | 'printing' | 'shipped' | 'cancelled'>().notNull().default('unpaid'), proofId: uuid('proof_id'), tracking: text('tracking').notNull().default(''), createdAt: created(),
}, (t) => [index('print_jobs_order').on(t.orderId)]);

/** Merch a host designs in Printful's embedded designer. Prices are ours; Printful's cost is checked before we quote. */
export const merchProducts = pgTable('merch_products', {
  id: id(), slug: text('slug').notNull().unique(), name: text('name').notNull(), blurb: text('blurb').notNull().default(''), printfulId: integer('printful_id').notNull(), technique: text('technique').notNull(),
  priceCents: integer('price_cents').notNull(), active: boolean('active').notNull().default(false), sort: integer('sort').notNull().default(0),
});
export type MerchLine = { variantId: number; label: string; quantity: number };
export const merchDesigns = pgTable('merch_designs', {
  id: id(), userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }), productId: uuid('product_id').notNull().references(() => merchProducts.id, { onDelete: 'restrict' }), eventId: uuid('event_id').references(() => events.id, { onDelete: 'set null' }),
  /** Printful's id for the saved design. Null until the host presses save in the designer. */
  templateId: integer('template_id'), status: text('status').$type<'designing' | 'requested' | 'sent' | 'cancelled'>().notNull().default('designing'),
  lines: jsonb('lines').$type<MerchLine[]>().notNull().default([]), unitCents: integer('unit_cents').notNull().default(0), quotedCents: integer('quoted_cents').notNull().default(0),
  address: text('address').notNull().default(''), zip: text('zip').notNull().default(''), needBy: date('need_by', { mode: 'string' }), note: text('note').notNull().default(''),
  /** When the host said they own or may use every image and word in the design. */
  rightsAt: at('rights_at'), costCents: integer('cost_cents'), mockups: jsonb('mockups').$type<string[]>().notNull().default([]), printfulOrderId: text('printful_order_id'), createdAt: created(), updatedAt: at('updated_at').notNull().default(sql`now()`),
}, (t) => [index('merch_designs_user').on(t.userId), index('merch_designs_status').on(t.status)]);

export const reviews = pgTable('reviews', {
  id: id(), businessId: uuid('business_id').notNull().references(() => businesses.id, { onDelete: 'cascade' }), userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }), leadId: uuid('lead_id').unique(), bookingId: uuid('booking_id').unique(), rating: integer('rating').notNull(), body: text('body').notNull().default(''), author: text('author').notNull(), hidden: boolean('hidden').notNull().default(false), createdAt: created(),
}, (t) => [index('reviews_business').on(t.businessId)]);
export const favorites = pgTable('favorites', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }), businessId: uuid('business_id').notNull().references(() => businesses.id, { onDelete: 'cascade' }),
}, (t) => [primaryKey({ columns: [t.userId, t.businessId] })]);
export const reports = pgTable('reports', {
  id: id(), userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }), kind: text('kind').notNull(), targetId: uuid('target_id').notNull(), reason: text('reason').notNull(), status: text('status').$type<'open' | 'closed'>().notNull().default('open'), createdAt: created(),
});
export const blocks = pgTable('blocks', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }), blockedId: uuid('blocked_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
}, (t) => [primaryKey({ columns: [t.userId, t.blockedId] })]);

/** "Plan my event" requests that go to Venue 44 staff, before or alongside matching with businesses. No account needed. */
export const inquiries = pgTable('inquiries', {
  id: id(), name: text('name').notNull(), email: text('email').notNull(), phone: text('phone').notNull().default(''),
  eventType: text('event_type').notNull(), date: date('date', { mode: 'string' }), guests: integer('guests'), zip: text('zip').notNull(), budgetCents: integer('budget_cents'),
  needs: jsonb('needs').$type<string[]>().notNull().default([]), details: text('details').notNull().default(''),
  status: text('status').$type<'new' | 'contacted' | 'matched' | 'closed'>().notNull().default('new'), staffNote: text('staff_note').notNull().default(''),
  consentAt: at('consent_at').notNull(), createdAt: created(),
}, (t) => [index('inquiries_status').on(t.status, t.createdAt)]);

/** Where a driver is during one run, while they share it. Deleted when the run ends, and never kept past LIVE_KEEP_HOURS. */
export const runPositions = pgTable('run_positions', {
  id: bigserial('id', { mode: 'number' }).primaryKey(), runId: uuid('run_id').notNull().references(() => runs.id, { onDelete: 'cascade' }),
  lat: doublePrecision('lat').notNull(), lng: doublePrecision('lng').notNull(), accuracy: real('accuracy').notNull(), heading: real('heading'), speed: real('speed'), at: at('at').notNull(), createdAt: created(),
}, (t) => [index('run_positions_run').on(t.runId, t.at)]);
/** Street addresses turned into map points, so each address is looked up once. */
export const places = pgTable('places', {
  query: text('query').primaryKey(), lat: doublePrecision('lat'), lng: doublePrecision('lng'), source: text('source').notNull(), createdAt: created(),
});
