import { forgetOldPositions } from './live';
import { and, eq, inArray, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import { DESIGN_FEE, PRINT_SHIPPING, RIDE_CATEGORIES } from '../src/shared/catalog';
import { centralToUtc, money, prettyWhen, split, tax, todayCentral } from '../src/shared/rules';
import type { User } from './auth';
import type { DB, Deps } from './deps';
import { payDrivers } from './drivers';
import * as s from './schema';
import { fail, hoursFromNow } from './util';

const day = z.iso.date(), time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Pick a time');
export const cartSchema = z.object({
  window: z.object({ date: day, time, endDate: day, endTime: time }).nullable(),
  rentals: z.array(z.object({ itemId: z.uuid(), quantity: z.number().int().min(1).max(2000) })).max(60),
  how: z.record(z.string(), z.enum(['pickup', 'delivery'])),
  prints: z.array(z.object({ slug: z.string(), optionId: z.string(), design: z.enum(['upload', 'wild']), artworkId: z.uuid().nullable().default(null), brief: z.string().max(2000).default('') })).max(30),
});
export type Cart = z.infer<typeof cartSchema>;

const HOLDING = ['unpaid', 'requested', 'accepted', 'out'] as const;

/** How many of an item are already promised at any point in the window, counting the business's turnaround time. */
export async function taken(db: DB, itemId: string, start: Date, end: Date, bufferHours: number) {
  const a = new Date(start.getTime() - bufferHours * 3_600_000).toISOString(), b = new Date(end.getTime() + bufferHours * 3_600_000).toISOString();
  const [row] = await db.select({ n: sql<number>`coalesce(sum(${s.bookingLines.quantity}), 0)::int` }).from(s.bookingLines).innerJoin(s.bookings, eq(s.bookings.id, s.bookingLines.bookingId)).innerJoin(s.orders, eq(s.orders.id, s.bookings.orderId))
    .where(and(eq(s.bookingLines.itemId, itemId), inArray(s.bookings.status, [...HOLDING]), sql`${s.bookings.startAt} < ${b}::timestamptz and ${s.bookings.endAt} > ${a}::timestamptz`, sql`(${s.bookings.status} <> 'unpaid' or ${s.orders.expiresAt} > now())`));
  return row.n;
}
export const isBookable = (b: typeof s.businesses.$inferSelect, item: { category: string }, testPayments: boolean) =>
  b.status === 'live' && (testPayments || b.payoutsReady) && (!RIDE_CATEGORIES.includes(item.category) || b.ridesVerified);

/** Prices a cart from the database, never from what the browser sent. */
export async function price(db: DB, cart: Cart, config: Deps['config'], lock = false) {
  const groups: { business: typeof s.businesses.$inferSelect; how: 'pickup' | 'delivery'; lines: { itemId: string; name: string; quantity: number; unitCents: number; photo: string; unit: string }[]; itemsCents: number; deliveryCents: number; taxCents: number }[] = [];
  const problems: string[] = [];
  let start: Date | null = null, end: Date | null = null;
  if (cart.rentals.length) {
    if (cart.window) {
      start = centralToUtc(cart.window.date, cart.window.time); end = centralToUtc(cart.window.endDate, cart.window.endTime);
      if (end <= start) problems.push('The return time has to be after the start time');
      else if (end.getTime() - start.getTime() > 14 * 86_400_000) problems.push('Rentals can run up to 14 days');
      if (cart.window.date <= todayCentral()) problems.push('Rentals need at least one day of notice');
    } else problems.push('Choose when you need your rentals');
    const wanted = new Map<string, number>();
    for (const r of cart.rentals) wanted.set(r.itemId, (wanted.get(r.itemId) ?? 0) + r.quantity);
    const ids = [...wanted.keys()].sort();
    // Locking the item rows makes two people checking out at once wait for each other.
    if (lock) await db.select({ id: s.items.id }).from(s.items).where(inArray(s.items.id, ids)).orderBy(s.items.id).for('update');
    const rows = await db.select({ item: s.items, business: s.businesses }).from(s.items).innerJoin(s.businesses, eq(s.businesses.id, s.items.businessId)).where(inArray(s.items.id, ids));
    for (const id of ids) {
      const row = rows.find((r) => r.item.id === id), qty = wanted.get(id)!;
      if (!row || !row.item.active || !isBookable(row.business, row.item, config.testPayments)) { problems.push(`${row?.item.name ?? 'One item'} can no longer be booked`); continue; }
      if (start && end && end > start) {
        const left = row.item.quantity - (await taken(db, id, start, end, row.item.bufferHours));
        if (left < qty) problems.push(left > 0 ? `Only ${left} of ${row.item.name} left for those dates` : `${row.item.name} is booked for those dates`);
      }
      if (cart.window && row.business.blockedDates.includes(cart.window.date)) problems.push(`${row.business.name} is closed on that date`);
      let g = groups.find((x) => x.business.id === row.business.id);
      if (!g) {
        const asked = cart.how[row.business.id] ?? 'delivery';
        const how = asked === 'delivery' && !row.business.offersDelivery ? 'pickup' : asked === 'pickup' && !row.business.offersPickup ? 'delivery' : asked;
        groups.push((g = { business: row.business, how, lines: [], itemsCents: 0, deliveryCents: how === 'delivery' ? row.business.deliveryFeeCents : 0, taxCents: 0 }));
      }
      g.lines.push({ itemId: id, name: row.item.name, quantity: qty, unitCents: row.item.priceCents, photo: row.item.photo, unit: row.item.unit });
      g.itemsCents += qty * row.item.priceCents;
    }
    for (const g of groups) g.taxCents = tax(g.itemsCents + g.deliveryCents);
  }
  const prints: { productId: string; slug: string; name: string; optionLabel: string; priceCents: number; designCents: number; design: 'upload' | 'wild'; artworkId: string | null; brief: string }[] = [];
  for (const p of cart.prints) {
    const [product] = await db.select().from(s.printProducts).where(and(eq(s.printProducts.slug, p.slug), eq(s.printProducts.active, true)));
    const option = product?.options.find((o) => o.id === p.optionId);
    if (!product || !option) { problems.push('A print product in your cart is no longer available'); continue; }
    if (p.design === 'upload' && !p.artworkId) problems.push(`Upload your design for ${product.name}`);
    if (p.design === 'wild' && p.brief.trim().length < 10) problems.push(`Describe the design you want for ${product.name}`);
    prints.push({ productId: product.id, slug: p.slug, name: product.name, optionLabel: option.label, priceCents: option.priceCents, designCents: p.design === 'wild' ? DESIGN_FEE : 0, design: p.design, artworkId: p.artworkId, brief: p.brief });
  }
  const itemsCents = groups.reduce((a, g) => a + g.itemsCents, 0), deliveryCents = groups.reduce((a, g) => a + g.deliveryCents, 0);
  const printCents = prints.reduce((a, p) => a + p.priceCents + p.designCents, 0), shippingCents = prints.length ? PRINT_SHIPPING : 0;
  const printTax = tax(printCents + shippingCents), taxCents = groups.reduce((a, g) => a + g.taxCents, 0) + printTax;
  return { start, end, groups, prints, problems, itemsCents, deliveryCents, printCents, shippingCents, taxCents, totalCents: itemsCents + deliveryCents + printCents + shippingCents + taxCents };
}

export async function placeOrder(deps: Deps, user: User, cart: Cart, extra: { address: string; zip: string; phone: string; eventId: string | null }) {
  const { db, config, payments } = deps;
  if (!config.testPayments && (!payments || !config.checkoutOpen)) fail(503, 'Online checkout isn’t open yet. Your cart is saved.');
  for (const p of cart.prints) if (p.artworkId) {
    const [f] = await db.select({ id: s.uploads.id }).from(s.uploads).where(and(eq(s.uploads.id, p.artworkId), eq(s.uploads.ownerId, user.id)));
    if (!f) fail(400, 'Upload your design again');
  }
  const made = await db.transaction(async (tx) => {
    const q = await price(tx as unknown as DB, cart, config, true);
    if (q.problems.length) fail(409, q.problems[0]);
    if (!q.groups.length && !q.prints.length) fail(400, 'Your cart is empty');
    const needsAddress = q.prints.length > 0 || q.groups.some((g) => g.how === 'delivery');
    if (needsAddress && (extra.address.trim().length < 8 || !/^\d{5}$/.test(extra.zip))) fail(400, 'Enter the full street address and ZIP for delivery');
    const [order] = await tx.insert(s.orders).values({ userId: user.id, eventId: extra.eventId, itemsCents: q.itemsCents, printCents: q.printCents, deliveryCents: q.deliveryCents + q.shippingCents, taxCents: q.taxCents, totalCents: q.totalCents, address: extra.address, zip: extra.zip, phone: extra.phone, isTest: !payments, expiresAt: hoursFromNow(0.6) }).returning();
    for (const g of q.groups) {
      const share = Math.round((30 * (g.itemsCents + g.deliveryCents + g.taxCents)) / q.totalCents);
      const m = split({ tier: g.business.tier, itemsCents: g.itemsCents, deliveryCents: g.deliveryCents, taxCents: g.taxCents, shareOfFixed: share });
      const [b] = await tx.insert(s.bookings).values({ orderId: order.id, businessId: g.business.id, how: g.how, startAt: q.start!.toISOString(), endAt: q.end!.toISOString(), itemsCents: g.itemsCents, deliveryCents: g.deliveryCents, taxCents: g.taxCents, ...m }).returning();
      await tx.insert(s.bookingLines).values(g.lines.map((l) => ({ bookingId: b.id, itemId: l.itemId, name: l.name, quantity: l.quantity, unitCents: l.unitCents })));
    }
    if (q.prints.length) await tx.insert(s.printJobs).values(q.prints.map((p) => ({ orderId: order.id, productId: p.productId, name: p.name, optionLabel: p.optionLabel, priceCents: p.priceCents, designCents: p.designCents, design: p.design, artworkId: p.artworkId, brief: p.brief })));
    return { order, q };
  });
  if (!payments) { await markPaid(deps, made.order.id, null); return { orderId: made.order.id, url: null }; }
  const lines = [
    ...made.q.groups.flatMap((g) => [...g.lines.map((l) => ({ name: `${l.name} (${g.business.name})`, quantity: l.quantity, unitCents: l.unitCents })), ...(g.deliveryCents ? [{ name: `Delivery by ${g.business.name}`, quantity: 1, unitCents: g.deliveryCents }] : [])]),
    ...made.q.prints.flatMap((p) => [{ name: `${p.name}, ${p.optionLabel}`, quantity: 1, unitCents: p.priceCents }, ...(p.designCents ? [{ name: `Wild Monkey design for ${p.name}`, quantity: 1, unitCents: p.designCents }] : [])]),
    ...(made.q.shippingCents ? [{ name: 'Print shipping', quantity: 1, unitCents: made.q.shippingCents }] : []),
    ...(made.q.taxCents ? [{ name: 'Sales tax', quantity: 1, unitCents: made.q.taxCents }] : []),
  ];
  try {
    const session = await payments.checkout({ orderId: made.order.id, number: made.order.number!, email: user.email, lines });
    await db.update(s.orders).set({ stripeSessionId: session.id }).where(eq(s.orders.id, made.order.id));
    return { orderId: made.order.id, url: session.url };
  } catch (e) {
    await db.update(s.orders).set({ status: 'expired' }).where(eq(s.orders.id, made.order.id));
    await db.update(s.bookings).set({ status: 'cancelled' }).where(eq(s.bookings.orderId, made.order.id));
    console.error('checkout failed', e);
    return fail(502, 'The payment page did not open. You have not been charged. Try again.');
  }
}

/** Safe to call twice: only the first call for an order changes anything. */
export async function markPaid(deps: Deps, orderId: string, paid: { paymentIntentId: string; chargeId: string; totalCents: number } | null) {
  const { db } = deps;
  const [order] = await db.update(s.orders).set({ status: 'paid', paidAt: new Date().toISOString(), stripePaymentIntentId: paid?.paymentIntentId, stripeChargeId: paid?.chargeId }).where(and(eq(s.orders.id, orderId), inArray(s.orders.status, ['pending', 'expired']))).returning();
  if (!order) return;
  if (paid && paid.totalCents !== order.totalCents) console.error(`order ${order.number}: charged ${paid.totalCents}, expected ${order.totalCents}`);
  const booked = await db.update(s.bookings).set({ status: 'requested', confirmBy: hoursFromNow(24) }).where(eq(s.bookings.orderId, orderId)).returning();
  await db.update(s.printJobs).set({ status: sql`case when ${s.printJobs.design} = 'wild' then 'designing' else 'file_check' end` }).where(eq(s.printJobs.orderId, orderId));
  for (const b of booked) await tellBusiness(deps, b.businessId, `New booking for ${prettyWhen(b.startAt)}`, `A customer paid for a booking worth ${money(b.itemsCents + b.deliveryCents)}. Accept it within 24 hours or it is refunded.\n\n${deps.config.url}/business/bookings`);
  const [u] = order.userId ? await db.select().from(s.users).where(eq(s.users.id, order.userId)) : [];
  if (u) await send(deps, u.email, `Venue 44 order ${order.number}`, `Thanks! We have your order for ${money(order.totalCents)}.\n\n${booked.length ? 'Each rental business has 24 hours to accept. If one cannot, you get that part back in full.\n\n' : ''}${deps.config.url}/orders/${order.id}`);
}

export async function send(deps: Deps, to: string, subject: string, text: string) { try { await deps.mail(to, subject, text); } catch (e) { console.error('email failed', subject, e); } }
export async function tellBusiness(deps: Deps, businessId: string, subject: string, text: string) {
  const [row] = await deps.db.select({ email: s.users.email }).from(s.businesses).innerJoin(s.users, eq(s.users.id, s.businesses.ownerId)).where(eq(s.businesses.id, businessId));
  if (row) await send(deps, row.email, subject, text);
}
export async function tellCustomer(deps: Deps, orderId: string, subject: string, text: string) {
  const [row] = await deps.db.select({ email: s.users.email }).from(s.orders).innerJoin(s.users, eq(s.users.id, s.orders.userId)).where(eq(s.orders.id, orderId));
  if (row) await send(deps, row.email, subject, text);
}

/** Ends a booking that has not started and sends that part of the money back. */
export async function refundBooking(deps: Deps, bookingId: string, to: 'declined' | 'cancelled') {
  const { db, payments } = deps;
  const [b] = await db.update(s.bookings).set({ status: to }).where(and(eq(s.bookings.id, bookingId), eq(s.bookings.status, 'requested'))).returning();
  if (!b) return fail(409, 'This booking has already moved on. Refresh to see where it stands.');
  const [order] = await db.select().from(s.orders).where(eq(s.orders.id, b.orderId));
  const cents = b.itemsCents + b.deliveryCents + b.taxCents;
  if (payments && order.stripePaymentIntentId) {
    try {
      const refundId = await payments.refund({ paymentIntentId: order.stripePaymentIntentId, cents, key: `refund-${b.id}` });
      await db.update(s.bookings).set({ refundId }).where(eq(s.bookings.id, b.id));
    } catch (e) {
      await db.update(s.bookings).set({ status: 'requested' }).where(eq(s.bookings.id, b.id));
      console.error('refund failed', b.id, e);
      return fail(502, 'The refund did not go through, so nothing changed. Try again in a few minutes.');
    }
  }
  return { booking: b, cents };
}

/** Runs on a timer: frees abandoned carts, refunds ignored bookings, and pays businesses a day after the return. */
export async function runJobs(deps: Deps) {
  const { db, payments, config } = deps;
  const out = { expired: 0, refunded: 0, returned: 0, paid: 0, review: 0, drivers: 0, forgotten: 0 };
  out.forgotten = await forgetOldPositions(db);
  const old = await db.update(s.orders).set({ status: 'expired' }).where(and(eq(s.orders.status, 'pending'), lt(s.orders.expiresAt, sql`now()`))).returning({ id: s.orders.id });
  out.expired = old.length;
  const late = await db.select().from(s.bookings).where(and(eq(s.bookings.status, 'requested'), lt(s.bookings.confirmBy, sql`now()`)));
  for (const b of late) try {
    const r = await refundBooking(deps, b.id, 'cancelled');
    await tellCustomer(deps, b.orderId, 'A rental business did not answer in time', `We sent ${money(r.cents)} back to your card. You can pick another business here: ${config.url}/rentals`);
    out.refunded++;
  } catch (e) { console.error('auto refund failed', b.id, e); }
  const back = await db.update(s.bookings).set({ status: 'returned', returnedAt: new Date().toISOString() }).where(and(inArray(s.bookings.status, ['accepted', 'out']), sql`${s.bookings.endAt} < now() - interval '1 day'`)).returning({ id: s.bookings.id });
  out.returned = back.length;
  const due = await db.select({ b: s.bookings, account: s.businesses.stripeAccountId, charge: s.orders.stripeChargeId, orderId: s.orders.id, test: s.orders.isTest }).from(s.bookings).innerJoin(s.businesses, eq(s.businesses.id, s.bookings.businessId)).innerJoin(s.orders, eq(s.orders.id, s.bookings.orderId)).where(and(eq(s.bookings.status, 'returned'), sql`${s.bookings.returnedAt} < now() - interval '1 day'`));
  for (const d of due) {
    if (!d.test && (!payments || !d.account || !d.charge)) continue;
    // A trip nobody finished is not paid for, so close it before working out what the shop gets.
    await db.update(s.runs).set({ status: 'missed' }).where(and(eq(s.runs.bookingId, d.b.id), inArray(s.runs.status, ['open', 'taken', 'loaded', 'arrived'])));
    const [claimed] = await db.update(s.bookings).set({ status: 'paid_out' }).where(and(eq(s.bookings.id, d.b.id), eq(s.bookings.status, 'returned'))).returning();
    if (!claimed) continue;
    const cents = Math.max(0, claimed.payoutCents - claimed.driverCents);
    try {
      if (!d.test && cents > 0) {
        const transferId = await payments!.transfer({ cents, accountId: d.account!, chargeId: d.charge!, group: d.orderId, key: `payout-${claimed.id}` });
        await db.update(s.bookings).set({ transferId }).where(eq(s.bookings.id, claimed.id));
      }
      out.paid++;
      await tellBusiness(deps, claimed.businessId, `${money(cents)} is on its way`, `Your payout for the booking on ${prettyWhen(claimed.startAt)} has been sent.\n\n${config.url}/business/bookings`);
    } catch (e) { await db.update(s.bookings).set({ status: 'returned' }).where(eq(s.bookings.id, claimed.id)); console.error('payout failed', claimed.id, e); }
  }
  out.drivers = await payDrivers(deps);
  const lapsed = await db.update(s.businesses).set({ insuranceVerified: false, status: sql`case when ${s.businesses.category} = 'food' then 'review' else ${s.businesses.status} end` }).where(and(eq(s.businesses.insuranceVerified, true), lt(s.businesses.insuranceExpires, todayCentral()))).returning({ id: s.businesses.id });
  out.review = lapsed.length;
  for (const b of lapsed) await tellBusiness(deps, b.id, 'Your insurance certificate has expired', `Upload a current one to keep “Insurance on file” on your profile.\n\n${config.url}/business/profile`);
  await db.delete(s.loginCodes).where(lt(s.loginCodes.expiresAt, sql`now() - interval '1 day'`));
  await db.delete(s.sessions).where(lt(s.sessions.expiresAt, sql`now()`));
  return out;
}
