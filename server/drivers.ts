import { and, asc, desc, eq, gt, inArray, isNull, ne, sql } from 'drizzle-orm';
import type { Hono } from 'hono';
import { z } from 'zod';
import { ACTIVE, carries, checkDriver, driveMinutes, LOAD_MINUTES, MIN_PAY, nextStep, vehicleIds, type Leg } from '../src/shared/driving';
import { miles, money, prettyWhen, signupStatus, todayCentral, zipCity } from '../src/shared/rules';
import { admin, me, type Env, type User } from './auth';
import type { DB, Deps } from './deps';
import { send, tellBusiness, tellCustomer } from './orders';
import * as s from './schema';
import { tellSignup } from './intake';
import { forgetRun } from './live';
import { fail } from './util';

type Run = typeof s.runs.$inferSelect;
type Driver = typeof s.drivers.$inferSelect;
const uuid = (v: string) => z.uuid().safeParse(v).success ? v : fail(404, 'We could not find that');
const text = (max: number, min = 0, msg?: string) => z.string().trim().min(min, msg).max(max);
const now = () => new Date().toISOString();
const shift = (iso: string, minutes: number) => new Date(Date.parse(iso) + minutes * 60_000).toISOString();
export const clockOf = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit' });
/** When the driver has to be at the first stop. */
const startOf = (r: Pick<Run, 'leg' | 'miles' | 'etaAt'>) => (r.leg === 'out' ? shift(r.etaAt, -driveMinutes(r.miles) - LOAD_MINUTES) : r.etaAt);
const backOf = (r: Pick<Run, 'miles' | 'etaAt'>) => shift(r.etaAt, LOAD_MINUTES + driveMinutes(r.miles));
const firstName = (d: Pick<Driver, 'name'>) => d.name.split(' ')[0];

export async function runsFor(db: DB, bookingIds: string[]) {
  if (!bookingIds.length) return [];
  return db.select({ run: s.runs, driver: s.drivers }).from(s.runs).leftJoin(s.drivers, eq(s.drivers.id, s.runs.driverId)).where(and(inArray(s.runs.bookingId, bookingIds), ne(s.runs.status, 'cancelled'))).orderBy(asc(s.runs.arriveAt));
}
/** What a shop or a host sees about a trip. The driver's number shows only while the trip is on. */
export const runOut = ({ run: r, driver: d }: { run: Run; driver: Driver | null }) => ({
  id: r.id, leg: r.leg, status: r.status, payCents: r.payCents, vehicle: r.vehicle, crew: r.crew, miles: r.miles, note: r.note, arriveAt: r.arriveAt, etaAt: r.etaAt, loadAt: startOf(r), backAt: backOf(r), loadedAt: r.loadedAt, arrivedAt: r.arrivedAt, doneAt: r.doneAt, photo: r.photoId ? `/api/files/${r.photoId}` : null,
  driver: d ? { name: firstName(d), company: d.company, vehicle: d.vehicle, phone: ['taken', 'loaded', 'arrived'].includes(r.status) ? d.phone : '' } : null,
});

/** Anyone who is part of a delivery can open its photo. */
export async function canSeeRunPhoto(db: DB, fileId: string, userId: string) {
  const [x] = await db.select({ id: s.runs.id }).from(s.runs).innerJoin(s.bookings, eq(s.bookings.id, s.runs.bookingId)).innerJoin(s.orders, eq(s.orders.id, s.bookings.orderId)).innerJoin(s.businesses, eq(s.businesses.id, s.bookings.businessId)).leftJoin(s.drivers, eq(s.drivers.id, s.runs.driverId))
    .where(and(eq(s.runs.photoId, fileId), sql`${userId} in (${s.orders.userId}, ${s.businesses.ownerId}, ${s.drivers.userId})`));
  return Boolean(x);
}

export function driverRoutes(app: Hono<Env>, deps: Deps) {
  const { db, config } = deps;
  const find = async (u: User): Promise<Driver | undefined> => (await db.select().from(s.drivers).where(eq(s.drivers.userId, u.id)))[0];
  const mine = async (u: User): Promise<Driver> => (await find(u)) ?? fail(404, 'You have not signed up to drive yet');
  const tellDriver = async (id: string | null, subject: string, body: string) => {
    if (!id) return;
    const [d] = await db.select({ email: s.users.email }).from(s.drivers).innerJoin(s.users, eq(s.users.id, s.drivers.userId)).where(eq(s.drivers.id, id));
    if (d) await send(deps, d.email, subject, body);
  };
  /** A trip with everything around it: the booking, the order, and the shop. */
  const full = async (where: ReturnType<typeof and>) => db.select({ run: s.runs, booking: s.bookings, order: { address: s.orders.address, zip: s.orders.zip, phone: s.orders.phone, isTest: s.orders.isTest }, host: s.users.name, shop: { id: s.businesses.id, name: s.businesses.name, city: s.businesses.city, zip: s.businesses.zip, address: s.businesses.address, phone: s.businesses.phone, isSample: s.businesses.isSample } })
    .from(s.runs).innerJoin(s.bookings, eq(s.bookings.id, s.runs.bookingId)).innerJoin(s.orders, eq(s.orders.id, s.bookings.orderId)).leftJoin(s.users, eq(s.users.id, s.orders.userId)).innerJoin(s.businesses, eq(s.businesses.id, s.bookings.businessId)).where(where);
  type Full = Awaited<ReturnType<typeof full>>[number];
  const loads = async (rows: Full[]) => (rows.length ? db.select().from(s.bookingLines).where(inArray(s.bookingLines.bookingId, rows.map((r) => r.booking.id))) : []);
  /** Street addresses, gate notes and phone numbers open up only once the trip is yours, and close when it is done. */
  const show = (r: Full, lines: (typeof s.bookingLines.$inferSelect)[], inside: boolean) => ({
    id: r.run.id, leg: r.run.leg, status: r.run.status, payCents: r.run.payCents, vehicle: r.run.vehicle, crew: r.run.crew, miles: r.run.miles, arriveAt: r.run.arriveAt, etaAt: r.run.etaAt, loadAt: startOf(r.run), backAt: backOf(r.run), doneAt: r.run.doneAt, paid: Boolean(r.run.paidAt), isTest: r.order.isTest, isSample: r.shop.isSample,
    load: lines.filter((l) => l.bookingId === r.booking.id).map((l) => ({ name: l.name, quantity: l.quantity })), photo: r.run.photoId ? `/api/files/${r.run.photoId}` : null,
    shop: { name: r.shop.name, city: r.shop.city, zip: r.shop.zip, address: inside ? r.shop.address : '', phone: inside ? r.shop.phone : '' },
    host: { name: inside ? (r.host ?? 'Host').split(' ')[0] : '', city: zipCity(r.order.zip) ?? 'North Texas', zip: r.order.zip, address: inside ? r.order.address : '', phone: inside ? r.order.phone : '' }, note: inside ? r.run.note : '',
  });
  const safe = ({ stripeAccountId, userId, ...d }: Driver) => ({ ...d, connected: Boolean(stripeAccountId) });
  const qualify = async (d: Driver) => {
    const checks = checkDriver(d, todayCentral(), config.testPayments), status = d.status === 'suspended' ? 'suspended' as const : signupStatus(checks);
    await db.update(s.drivers).set({ status }).where(eq(s.drivers.id, d.id));
    if (status === 'review' && d.licenseDocId && d.insuranceDocId && !d.docsVerified) for (const a of config.adminEmails) await send(deps, a, `${d.name} wants to drive`, `Check the license and vehicle insurance.\n\n${config.url}/admin`);
    return { status, checks };
  };

  /* ---------- Signing up ---------- */
  const body = z.object({
    kind: z.enum(['solo', 'company']), name: text(80, 2, 'Enter your name'), company: text(80).default(''), phone: text(30, 10, 'Enter a phone number'), zip: z.string().regex(/^\d{5}$/, 'Enter a five-digit ZIP').refine((v) => zipCity(v), 'We only cover North Texas ZIPs right now'),
    radiusMiles: z.number().int().min(1, 'How far will you drive?').max(100), vehicle: z.enum(vehicleIds), crew: z.number().int().min(1).max(20), licenseDocId: z.uuid().nullable().default(null), insuranceDocId: z.uuid().nullable().default(null), insuranceExpires: z.iso.date().nullable().default(null),
  }).refine((b) => b.kind === 'solo' || b.company.length > 1, 'Enter your company name');
  const papers = async (u: User, ids: (string | null)[]) => { for (const id of ids) if (id) { const [f] = await db.select({ id: s.uploads.id }).from(s.uploads).where(and(eq(s.uploads.id, id), eq(s.uploads.ownerId, u.id), eq(s.uploads.isPrivate, true))); if (!f) fail(400, 'Upload that document again'); } };
  app.post('/driver', async (c) => {
    const u = me(c), b = body.parse(await c.req.json());
    if (await find(u)) fail(409, 'You are already signed up to drive');
    await papers(u, [b.licenseDocId, b.insuranceDocId]);
    const [d] = await db.insert(s.drivers).values({ ...b, company: b.kind === 'company' ? b.company : '', userId: u.id, city: zipCity(b.zip)! }).returning();
    const q = await qualify(d);
    await tellSignup(deps, { email: u.email, kind: 'driver', name: d.company || d.name, status: q.status, city: d.city });
    return c.json(q, 201);
  });
  app.put('/driver', async (c) => {
    const u = me(c), d = await mine(u), b = body.parse(await c.req.json());
    await papers(u, [b.licenseDocId, b.insuranceDocId]);
    const same = b.licenseDocId === d.licenseDocId && b.insuranceDocId === d.insuranceDocId && b.insuranceExpires === d.insuranceExpires;
    const [row] = await db.update(s.drivers).set({ ...b, company: b.kind === 'company' ? b.company : '', city: zipCity(b.zip)!, docsVerified: d.docsVerified && same }).where(eq(s.drivers.id, d.id)).returning();
    return c.json(await qualify(row));
  });
  app.get('/driver', async (c) => {
    let d = await mine(me(c));
    if (d.stripeAccountId && !d.payoutsReady && deps.payments) { try { if (await deps.payments.accountReady(d.stripeAccountId)) [d] = await db.update(s.drivers).set({ payoutsReady: true }).where(eq(s.drivers.id, d.id)).returning(); } catch (e) { console.error('driver payout status', e); } }
    const [n] = await db.select({ done: sql<number>`count(*)::int`, cents: sql<number>`coalesce(sum(${s.runs.payCents}), 0)::int`, weekCents: sql<number>`coalesce(sum(${s.runs.payCents}) filter (where ${s.runs.doneAt} > now() - interval '7 days'), 0)::int`, dueCents: sql<number>`coalesce(sum(${s.runs.payCents}) filter (where ${s.runs.paidAt} is null), 0)::int` }).from(s.runs).where(and(eq(s.runs.driverId, d.id), eq(s.runs.status, 'done')));
    return c.json({ ...safe(d), checks: checkDriver(d, todayCentral(), config.testPayments), stats: n });
  });
  app.post('/driver/payouts', async (c) => {
    const u = me(c), d = await mine(u);
    if (!deps.payments) return fail(503, config.testPayments ? 'Payout setup opens once Stripe is connected. Test runs work without it.' : 'Payout setup opens when payments are switched on');
    const r = await deps.payments.onboard({ accountId: d.stripeAccountId, owner: { driverId: d.id }, back: '/driver', name: d.company || d.name, email: u.email });
    if (r.accountId !== d.stripeAccountId) await db.update(s.drivers).set({ stripeAccountId: r.accountId }).where(eq(s.drivers.id, d.id));
    return c.json({ url: r.url });
  });

  /* ---------- Runs, seen by the driver ---------- */
  app.get('/driver/runs', async (c) => {
    const d = await mine(me(c));
    const active = await full(and(eq(s.runs.driverId, d.id), inArray(s.runs.status, ['taken', 'loaded', 'arrived'])));
    const past = (await full(and(eq(s.runs.driverId, d.id), inArray(s.runs.status, ['done', 'missed'])))).sort((a, b) => b.run.arriveAt.localeCompare(a.run.arriveAt)).slice(0, 50);
    const open = d.status !== 'live' ? [] : (await full(and(eq(s.runs.status, 'open'), isNull(s.runs.driverId), gt(s.runs.arriveAt, now()), inArray(s.bookings.status, ['accepted', 'out']))))
      .filter((r) => carries(d.vehicle, r.run.vehicle) && d.crew >= r.run.crew && (miles(d.zip, r.shop.zip) ?? 999) <= d.radiusMiles);
    const lines = await loads([...active, ...past, ...open]), when = (a: Full, b: Full) => a.run.arriveAt.localeCompare(b.run.arriveAt);
    return c.json({ active: active.sort(when).map((r) => show(r, lines, true)), open: open.sort(when).slice(0, 60).map((r) => show(r, lines, false)), past: past.map((r) => show(r, lines, false)) });
  });
  app.get('/driver/runs/:id', async (c) => {
    const d = await mine(me(c)), [r] = await full(eq(s.runs.id, uuid(c.req.param('id'))));
    const own = r?.run.driverId === d.id;
    if (!r || (!own && (r.run.status !== 'open' || d.status !== 'live'))) return fail(404, 'This run is gone. Another driver may have taken it.');
    return c.json(show(r, await loads([r]), own && ['taken', 'loaded', 'arrived'].includes(r.run.status)));
  });
  app.post('/driver/runs/:id/take', async (c) => {
    const d = await mine(me(c)), id = uuid(c.req.param('id'));
    if (d.status !== 'live') fail(409, 'You can take runs once your sign-up is approved');
    const row = await db.transaction(async (tx) => {
      // One driver, one decision at a time, so two taps cannot book the same hour twice.
      await tx.select({ id: s.drivers.id }).from(s.drivers).where(eq(s.drivers.id, d.id)).for('update');
      const [r] = await tx.select().from(s.runs).where(and(eq(s.runs.id, id), eq(s.runs.status, 'open')));
      if (!r) return null;
      if (!carries(d.vehicle, r.vehicle) || d.crew < r.crew) fail(409, 'This run needs a bigger vehicle or more people');
      const mineNow = await tx.select().from(s.runs).where(and(eq(s.runs.driverId, d.id), inArray(s.runs.status, ['taken', 'loaded', 'arrived'])));
      const span = (x: Run) => [startOf(x), x.leg === 'out' ? shift(x.etaAt, LOAD_MINUTES) : backOf(x)] as const, [a, b] = span(r);
      // A company can send a second crew. One person cannot be in two places.
      if (d.kind === 'solo' && mineNow.some((x) => { const [p, q] = span(x); return p < b && q > a; })) fail(409, 'You already have a run at that time');
      const [won] = await tx.update(s.runs).set({ status: 'taken', driverId: d.id, takenAt: now() }).where(and(eq(s.runs.id, id), eq(s.runs.status, 'open'), isNull(s.runs.driverId), gt(s.runs.arriveAt, now()))).returning();
      return won ?? null;
    });
    if (!row) return fail(409, 'Another driver just took this run');
    const [r] = await full(eq(s.runs.id, id));
    await tellBusiness(deps, r.shop.id, `${firstName(d)} is driving for you`, `${d.company || d.name} took the ${row.leg === 'out' ? 'delivery' : 'pickup'} on ${prettyWhen(row.arriveAt)}. Call ${d.phone} if anything changes.\n\n${config.url}/business/bookings`);
    return c.json({ ok: true });
  });
  const ownRun = async (u: User, id: string) => { const d = await mine(u), [r] = await full(and(eq(s.runs.id, uuid(id)), eq(s.runs.driverId, d.id))); return r ? { d, ...r } : fail(404, 'We could not find that run'); };
  app.post('/driver/runs/:id/release', async (c) => {
    const r = await ownRun(me(c), c.req.param('id'));
    const [row] = await db.update(s.runs).set({ status: 'open', driverId: null, takenAt: null, etaAt: r.run.arriveAt }).where(and(eq(s.runs.id, r.run.id), eq(s.runs.driverId, r.d.id), eq(s.runs.status, 'taken'))).returning();
    if (!row) fail(409, 'This run is under way. Call the shop if you can’t finish it.');
    await forgetRun(db, r.run.id);
    await tellBusiness(deps, r.shop.id, 'Your driver had to give up a run', `The ${row.leg === 'out' ? 'delivery' : 'pickup'} on ${prettyWhen(row.arriveAt)} is open to other drivers again.\n\n${config.url}/business/bookings`);
    return c.json({ ok: true });
  });
  /** Moves the shared clock. The shop and the host see the new time at once. */
  app.post('/driver/runs/:id/eta', async (c) => {
    const r = await ownRun(me(c), c.req.param('id')), { minutes } = z.object({ minutes: z.number().int().min(-60).max(120) }).parse(await c.req.json());
    if (!['taken', 'loaded'].includes(r.run.status) || (r.run.leg === 'back' && r.run.status === 'loaded')) fail(409, 'You’re already there');
    const etaAt = shift(r.run.arriveAt, minutes);
    await db.update(s.runs).set({ etaAt }).where(eq(s.runs.id, r.run.id));
    const late = minutes > 0 ? `Running ${minutes} minutes late` : minutes < 0 ? `Running ${-minutes} minutes early` : 'Back on time';
    await tellCustomer(deps, r.booking.orderId, `${late}: now ${clockOf(etaAt)}`, `${firstName(r.d)} expects to reach you at ${clockOf(etaAt)}.\n\n${config.url}/arrival/${r.booking.id}`);
    await tellBusiness(deps, r.shop.id, `${late}: now ${clockOf(etaAt)}`, `${firstName(r.d)} updated the arrival time for ${prettyWhen(r.run.arriveAt)}.`);
    return c.json({ etaAt });
  });
  app.post('/driver/runs/:id/step', async (c) => {
    const u = me(c), r = await ownRun(u, c.req.param('id')), b = z.object({ to: z.enum(['loaded', 'arrived', 'done']), photoId: z.uuid().nullable().default(null) }).parse(await c.req.json());
    if (nextStep(r.run.leg, r.run.status) !== b.to) fail(409, 'This run has already moved on. Refresh to see where it stands.');
    if (b.to === 'done' && r.run.leg === 'out') {
      if (!b.photoId) fail(400, 'Take a photo of the setup first');
      const [f] = await db.select({ id: s.uploads.id }).from(s.uploads).where(and(eq(s.uploads.id, b.photoId!), eq(s.uploads.ownerId, u.id), eq(s.uploads.isPrivate, true), sql`${s.uploads.mime} like 'image/%'`)); if (!f) fail(400, 'Take that photo again');
    }
    await db.transaction(async (tx) => {
      const [row] = await tx.update(s.runs).set({ status: b.to, [`${b.to}At`]: now(), ...(b.photoId ? { photoId: b.photoId } : {}) }).where(and(eq(s.runs.id, r.run.id), eq(s.runs.status, r.run.status))).returning();
      if (!row) fail(409, 'This run has already moved on. Refresh to see where it stands.');
      if (b.to !== 'done') return;
      await tx.update(s.bookings).set({ driverCents: sql`${s.bookings.driverCents} + ${r.run.payCents}` }).where(eq(s.bookings.id, r.booking.id));
      if (r.run.leg === 'out') await tx.update(s.bookings).set({ status: 'out' }).where(and(eq(s.bookings.id, r.booking.id), eq(s.bookings.status, 'accepted')));
      else await tx.update(s.bookings).set({ status: 'returned', returnedAt: now() }).where(and(eq(s.bookings.id, r.booking.id), inArray(s.bookings.status, ['accepted', 'out'])));
    });
    if (b.to === 'done') await forgetRun(db, r.run.id);
    const link = `${config.url}/arrival/${r.booking.id}`, who = firstName(r.d);
    if (r.run.leg === 'out' && b.to === 'loaded') await tellCustomer(deps, r.booking.orderId, `On the way, arriving ${clockOf(r.run.etaAt)}`, `${who} has your rentals from ${r.shop.name} loaded.\n\n${link}`);
    if (r.run.leg === 'out' && b.to === 'done') { await tellCustomer(deps, r.booking.orderId, 'Set. Here’s the photo.', `Everything from ${r.shop.name} is in place. See the photo: ${link}`); await tellBusiness(deps, r.shop.id, `Delivered and set at ${clockOf(now())}`, `See the photo: ${config.url}/business/bookings`); }
    if (r.run.leg === 'back' && b.to === 'done') await tellBusiness(deps, r.shop.id, 'Everything is back at your shop', `${who} finished the pickup.\n\n${config.url}/business/bookings`);
    return c.json({ status: b.to });
  });

  /* ---------- Runs, seen by the shop ---------- */
  const shopOf = async (u: User) => { const [b] = await db.select().from(s.businesses).where(eq(s.businesses.ownerId, u.id)); return b ?? fail(404, 'You have not listed a business yet'); };
  app.post('/business/bookings/:id/runs', async (c) => {
    const shop = await shopOf(me(c)), id = uuid(c.req.param('id'));
    const b = z.object({ legs: z.array(z.enum(['out', 'back'])).min(1, 'Choose delivery, pickup or both').max(2), payCents: z.number().int().min(MIN_PAY, `Pay at least ${money(MIN_PAY)} a trip`).max(200_000), vehicle: z.enum(vehicleIds), crew: z.number().int().min(1).max(10), note: text(500).default('') }).parse(await c.req.json());
    await db.transaction(async (tx) => {
      const [k] = await tx.select({ b: s.bookings, zip: s.orders.zip }).from(s.bookings).innerJoin(s.orders, eq(s.orders.id, s.bookings.orderId)).where(and(eq(s.bookings.id, id), eq(s.bookings.businessId, shop.id))).for('update');
      if (!k) return fail(404, 'We could not find that booking');
      if (k.b.how !== 'delivery') fail(409, 'The customer is picking this one up');
      const have = await tx.select().from(s.runs).where(and(eq(s.runs.bookingId, id), inArray(s.runs.status, [...ACTIVE, 'done'])));
      for (const leg of new Set<Leg>(b.legs)) {
        if (have.some((r) => r.leg === leg)) fail(409, `You already asked for a driver for the ${leg === 'out' ? 'delivery' : 'pickup'}`);
        if (!(leg === 'out' ? ['accepted'] : ['accepted', 'out']).includes(k.b.status)) fail(409, 'This booking has already moved on. Refresh to see where it stands.');
        if (Date.parse(leg === 'out' ? k.b.startAt : k.b.endAt) < Date.now()) fail(409, 'That time has passed');
      }
      const promised = have.reduce((a, r) => a + r.payCents, 0) + b.payCents * new Set(b.legs).size;
      if (promised > k.b.payoutCents) fail(409, `That is more than the ${money(k.b.payoutCents)} you get for this booking`);
      const m = miles(shop.zip, k.zip) ?? 0;
      await tx.insert(s.runs).values([...new Set<Leg>(b.legs)].map((leg) => { const t = leg === 'out' ? k.b.startAt : k.b.endAt; return { bookingId: id, leg, payCents: b.payCents, vehicle: b.vehicle, crew: b.crew, note: b.note, miles: m, arriveAt: t, etaAt: t }; }));
    });
    return c.json({ ok: true }, 201);
  });
  app.delete('/business/runs/:id', async (c) => {
    const shop = await shopOf(me(c));
    const [r] = await db.update(s.runs).set({ status: 'cancelled' }).where(and(eq(s.runs.id, uuid(c.req.param('id'))), inArray(s.runs.status, ['open', 'taken']), sql`${s.runs.bookingId} in (select id from bookings where business_id = ${shop.id})`)).returning();
    if (!r) return fail(409, 'This run is under way, so it can’t be taken back. Call your driver.');
    await forgetRun(db, r.id);
    await tellDriver(r.driverId, 'A run was called off', `${shop.name} no longer needs a driver on ${prettyWhen(r.arriveAt)}.\n\n${config.url}/driver`);
    return c.json({ ok: true });
  });

  /* ---------- The host's view of the day ---------- */
  app.get('/arrivals/:id', async (c) => {
    const u = me(c);
    const [x] = await db.select({ b: s.bookings, shop: s.businesses, address: s.orders.address, zip: s.orders.zip, orderId: s.orders.id }).from(s.bookings).innerJoin(s.orders, eq(s.orders.id, s.bookings.orderId)).innerJoin(s.businesses, eq(s.businesses.id, s.bookings.businessId)).where(and(eq(s.bookings.id, uuid(c.req.param('id'))), eq(s.orders.userId, u.id)));
    if (!x || x.b.how !== 'delivery' || !['requested', 'accepted', 'out', 'returned', 'paid_out'].includes(x.b.status)) return fail(404, 'We could not find that delivery');
    const lines = await db.select().from(s.bookingLines).where(eq(s.bookingLines.bookingId, x.b.id)), open = ['accepted', 'out'].includes(x.b.status);
    return c.json({ id: x.b.id, orderId: x.orderId, status: x.b.status, startAt: x.b.startAt, endAt: x.b.endAt, shop: { name: x.shop.name, slug: x.shop.slug, city: x.shop.city, phone: open ? x.shop.phone : '' }, address: x.address, lines: lines.map((l) => ({ name: l.name, quantity: l.quantity })), runs: (await runsFor(db, [x.b.id])).map((r) => { const { payCents, note, ...o } = runOut(r); return o; }) });
  });

  /* ---------- Staff ---------- */
  app.get('/admin/drivers', async (c) => {
    admin(c);
    const rows = await db.select({ d: s.drivers, email: s.users.email }).from(s.drivers).leftJoin(s.users, eq(s.users.id, s.drivers.userId)).where(eq(s.drivers.isSample, false)).orderBy(asc(s.drivers.docsVerified), desc(s.drivers.createdAt)).limit(200);
    return c.json({ drivers: rows.map(({ d, email }) => ({ ...safe(d), email, license: d.licenseDocId ? `/api/files/${d.licenseDocId}` : null, insurance: d.insuranceDocId ? `/api/files/${d.insuranceDocId}` : null })) });
  });
  app.post('/admin/drivers/:id', async (c) => {
    admin(c);
    const id = uuid(c.req.param('id')), { action } = z.object({ action: z.enum(['approve', 'suspend', 'restore']) }).parse(await c.req.json());
    const [d] = await db.select().from(s.drivers).where(eq(s.drivers.id, id));
    if (!d) return fail(404, 'We could not find that driver');
    if (action === 'approve' && (!d.licenseDocId || !d.insuranceDocId || !d.insuranceExpires)) fail(409, 'Wait for the license, the vehicle insurance and its end date');
    const [row] = await db.update(s.drivers).set(action === 'approve' ? { docsVerified: true } : { status: action === 'suspend' ? 'suspended' : 'review' }).where(eq(s.drivers.id, id)).returning();
    if (action !== 'suspend') { const r = await qualify(row); if (action === 'approve' && r.status === 'live') await tellDriver(id, 'You can take runs now', `Your papers check out. See what’s open near you.\n\n${config.url}/driver`); }
    else { const freed = await db.update(s.runs).set({ status: 'open', driverId: null, takenAt: null, etaAt: sql`${s.runs.arriveAt}` }).where(and(eq(s.runs.driverId, id), eq(s.runs.status, 'taken'))).returning(); for (const r of freed) { await forgetRun(db, r.id); const [f] = await full(eq(s.runs.id, r.id)); await tellBusiness(deps, f.shop.id, 'Your run is open again', `The driver for ${prettyWhen(r.arriveAt)} is no longer available, so other drivers can take it now.`); } }
    return c.json({ ok: true });
  });
}

/** Pays drivers a day after each finished trip. Runs on the same timer as the shops' payouts. */
export async function payDrivers(deps: Deps) {
  const { db, payments } = deps;
  const due = await db.select({ r: s.runs, d: s.drivers, charge: s.orders.stripeChargeId, orderId: s.orders.id, test: s.orders.isTest }).from(s.runs).innerJoin(s.drivers, eq(s.drivers.id, s.runs.driverId)).innerJoin(s.bookings, eq(s.bookings.id, s.runs.bookingId)).innerJoin(s.orders, eq(s.orders.id, s.bookings.orderId)).where(and(eq(s.runs.status, 'done'), isNull(s.runs.paidAt), sql`${s.runs.doneAt} < now() - interval '1 day'`));
  let paid = 0;
  for (const x of due) {
    if (!x.test && (!payments || !x.d.stripeAccountId || !x.d.payoutsReady || !x.charge)) continue;
    const [claimed] = await db.update(s.runs).set({ paidAt: now() }).where(and(eq(s.runs.id, x.r.id), isNull(s.runs.paidAt))).returning();
    if (!claimed) continue;
    try {
      if (!x.test) { const transferId = await payments!.transfer({ cents: x.r.payCents, accountId: x.d.stripeAccountId!, chargeId: x.charge!, group: x.orderId, key: `run-${x.r.id}` }); await db.update(s.runs).set({ transferId }).where(eq(s.runs.id, x.r.id)); }
      paid++;
    } catch (e) { await db.update(s.runs).set({ paidAt: null }).where(eq(s.runs.id, x.r.id)); console.error('driver payout failed', x.r.id, e); }
  }
  return paid;
}
