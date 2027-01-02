import { and, asc, desc, eq, gte, ilike, inArray, isNotNull, isNull, lte, ne, notInArray, or, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import zips from '../src/shared/zips.json';
import { categoryIds, eventType, eventTypeIds, ITEM_CATEGORIES, RIDE_CATEGORIES, tierIds, TIERS } from '../src/shared/catalog';
import { centralToUtc, checkFit, checkSignup, fits, miles, money, prettyDate, signupStatus, todayCentral, zipCity, type FitCheck } from '../src/shared/rules';
import { admin, authRoutes, me, publicUser, withUser, type Env, type User } from './auth';
import type { Deps } from './deps';
import { canSeeRunPhoto, driverRoutes, runOut, runsFor } from './drivers';
import { liveRoutes } from './live';
import { intakeRoutes, tellSignup } from './intake';
import { cartSchema, isBookable, markPaid, placeOrder, price, refundBooking, runJobs, send, taken, tellBusiness, tellCustomer } from './orders';
import * as s from './schema';
import { fail, hoursFromNow, limiter, same, slugify, sniff } from './util';

type Business = typeof s.businesses.$inferSelect;
const zip = z.string().regex(/^\d{5}$/, 'Enter a five-digit ZIP').refine((v) => zipCity(v), 'We only cover North Texas ZIPs right now');
const uuid = (v: string) => z.uuid().safeParse(v).success ? v : fail(404, 'We could not find that');
const text = (max: number, min = 0, msg?: string) => z.string().trim().min(min, msg).max(max);
// Written out as businesses.id, because Drizzle drops the table name in a single-table select and the subquery would match itself.
const rating = sql<number | null>`(select round(avg(r.rating)::numeric, 1)::float from reviews r where r.business_id = businesses.id and not r.hidden)`;
const reviewCount = sql<number>`(select count(*)::int from reviews r where r.business_id = businesses.id and not r.hidden)`;
const tierRank = sql`case ${s.businesses.tier} when 'premium' then 2 when 'pro' then 1 else 0 end`;

const card = (b: Business, r: number | null, n: number, from?: string) => ({
  id: b.id, slug: b.slug, name: b.name, category: b.category, moreCategories: b.moreCategories, tagline: b.tagline, city: b.city, zip: b.zip, photo: b.photos[0] ?? '', priceFromCents: b.priceFromCents, priceUnit: b.priceUnit,
  minGuests: b.minGuests, maxGuests: b.maxGuests, featured: b.tier === 'premium', insured: b.insuranceVerified, isSample: b.isSample, rating: r, reviews: n, miles: from ? miles(from, b.zip) : null,
});

export function createApp(deps: Deps) {
  const { db, config } = deps;
  const app = new Hono<Env>().basePath('/api');
  const writes = limiter(240, 5 * 60_000), uploadsPerUser = limiter(60, 60 * 60_000);

  app.onError((e, c) => {
    if (e instanceof HTTPException) return c.json({ error: e.message }, e.status);
    if (e instanceof z.ZodError) return c.json({ error: e.issues[0]?.message ?? 'Check the form and try again', field: e.issues[0]?.path.join('.') }, 400);
    if (e instanceof SyntaxError) return c.json({ error: 'That request was not readable' }, 400);
    console.error(c.req.method, c.req.path, e);
    return c.json({ error: 'Something broke on our side. Try again in a minute.' }, 500);
  });
  app.notFound((c) => c.json({ error: 'We could not find that' }, 404));

  app.get('/health', async (c) => { await db.execute(sql`select 1`); return c.json({ ok: true, up: Math.round(process.uptime()) }); });

  /* Stripe calls this one, so it comes before the browser checks. */
  app.post('/webhooks/stripe', async (c) => {
    if (!deps.payments) return fail(404, 'Payments are off');
    const raw = await c.req.text();
    let e;
    try { e = await deps.payments.readWebhook(raw, c.req.header('stripe-signature') ?? ''); } catch { return fail(400, 'Bad signature'); }
    if (e?.type === 'order_paid') await markPaid(deps, e.orderId, e);
    if (e?.type === 'order_failed') await db.update(s.orders).set({ status: 'expired' }).where(and(eq(s.orders.id, e.orderId), eq(s.orders.status, 'pending')));
    if (e?.type === 'membership') {
      await db.update(s.businesses).set({ tier: e.tier, stripeSubscriptionId: e.subscriptionId }).where(eq(s.businesses.id, e.businessId));
      if (e.customerId) { const [b] = await db.select().from(s.businesses).where(eq(s.businesses.id, e.businessId)); if (b?.ownerId) await db.update(s.users).set({ stripeCustomerId: e.customerId }).where(eq(s.users.id, b.ownerId)); }
    }
    if (e?.type === 'dispute') for (const a of config.adminEmails) await send(deps, a, 'A customer disputed a charge', e.detail);
    return c.json({ received: true });
  });
  app.post('/jobs/run', async (c) => {
    if (!config.jobSecret || !same(c.req.header('authorization') ?? '', `Bearer ${config.jobSecret}`)) fail(403, 'Not allowed');
    return c.json(await runJobs(deps));
  });

  /* A page on another site cannot set this header, so it cannot act as a signed-in person. */
  app.use('*', async (c, next) => {
    if (!['GET', 'HEAD'].includes(c.req.method)) {
      if (!c.req.header('x-venue44')) fail(403, 'Open this from Venue 44');
      if (!writes(c.req.header('x-forwarded-for')?.split(',')[0] ?? 'local')) fail(429, 'That was a lot at once. Wait a few minutes.');
    }
    await next();
  });
  app.use('*', withUser(deps));
  app.route('/auth', authRoutes(deps));

  /* ---------- Account ---------- */
  app.get('/me', async (c) => {
    const u = c.get('user');
    const meta = { testPayments: config.testPayments, paymentsOn: (Boolean(deps.payments) && config.checkoutOpen) || config.testPayments, payoutsOn: Boolean(deps.payments) || config.testPayments, insuranceUrl: config.insuranceUrl };
    if (!u) return c.json({ user: null, business: null, driver: null, favorites: [], meta });
    const [b] = await db.select({ id: s.businesses.id, name: s.businesses.name, slug: s.businesses.slug, status: s.businesses.status }).from(s.businesses).where(eq(s.businesses.ownerId, u.id));
    const [d] = await db.select({ id: s.drivers.id, status: s.drivers.status }).from(s.drivers).where(eq(s.drivers.userId, u.id));
    const favs = await db.select({ id: s.favorites.businessId }).from(s.favorites).where(eq(s.favorites.userId, u.id));
    return c.json({ user: publicUser(u), business: b ?? null, driver: d ?? null, favorites: favs.map((f) => f.id), meta });
  });
  app.patch('/me', async (c) => {
    const u = me(c);
    const body = z.object({ name: text(80, 1, 'Enter your name'), phone: text(30) }).parse(await c.req.json());
    const [row] = await db.update(s.users).set(body).where(eq(s.users.id, u.id)).returning();
    return c.json(publicUser(row));
  });
  app.delete('/me', async (c) => {
    const u = me(c);
    const open = await db.select({ id: s.bookings.id }).from(s.bookings).innerJoin(s.orders, eq(s.orders.id, s.bookings.orderId)).leftJoin(s.businesses, eq(s.businesses.id, s.bookings.businessId))
      .where(and(inArray(s.bookings.status, ['requested', 'accepted', 'out', 'returned']), or(eq(s.orders.userId, u.id), eq(s.businesses.ownerId, u.id))));
    if (open.length) fail(409, 'You still have open bookings. Finish or cancel them, then delete your account.');
    const [trip] = await db.select({ id: s.runs.id }).from(s.runs).innerJoin(s.drivers, eq(s.drivers.id, s.runs.driverId)).where(and(eq(s.drivers.userId, u.id), or(inArray(s.runs.status, ['taken', 'loaded', 'arrived']), and(eq(s.runs.status, 'done'), isNull(s.runs.paidAt)))));
    if (trip) fail(409, 'You still have a run to finish or get paid for. Come back once it’s settled.');
    const [b] = await db.select().from(s.businesses).where(eq(s.businesses.ownerId, u.id));
    if (b?.stripeSubscriptionId) fail(409, 'Cancel your paid membership first, then delete your account.');
    await db.transaction(async (tx) => {
      if (b) { await tx.update(s.items).set({ active: false }).where(eq(s.items.businessId, b.id)); await tx.update(s.businesses).set({ status: 'suspended', ownerId: null, name: 'Closed business', slug: `closed-${b.id}`, phone: '', website: '', address: '', about: '', tagline: '', permitNo: '', photos: [], insuranceDocId: null }).where(eq(s.businesses.id, b.id)); }
      await tx.update(s.orders).set({ address: '', phone: '' }).where(eq(s.orders.userId, u.id));
      await tx.update(s.reviews).set({ author: 'Former member' }).where(eq(s.reviews.userId, u.id));
      await tx.update(s.drivers).set({ status: 'suspended', name: 'Former driver', company: '', phone: '', licenseDocId: null, insuranceDocId: null }).where(eq(s.drivers.userId, u.id));
      await tx.delete(s.uploads).where(eq(s.uploads.ownerId, u.id));
      await tx.delete(s.loginCodes).where(eq(s.loginCodes.email, u.email));
      await tx.delete(s.users).where(eq(s.users.id, u.id));
    });
    return c.json({ ok: true });
  });
  app.put('/favorites/:id', async (c) => { const u = me(c); await db.insert(s.favorites).values({ userId: u.id, businessId: uuid(c.req.param('id')) }).onConflictDoNothing(); return c.json({ ok: true }); });
  app.delete('/favorites/:id', async (c) => { const u = me(c); await db.delete(s.favorites).where(and(eq(s.favorites.userId, u.id), eq(s.favorites.businessId, uuid(c.req.param('id'))))); return c.json({ ok: true }); });
  app.post('/reports', async (c) => {
    const u = me(c);
    const body = z.object({ kind: z.enum(['business', 'item', 'review', 'message']), targetId: z.uuid(), reason: text(1000, 5, 'Tell us what is wrong') }).parse(await c.req.json());
    await db.insert(s.reports).values({ ...body, userId: u.id });
    for (const a of config.adminEmails) await send(deps, a, `Report about a ${body.kind}`, `${body.reason}\n\n${config.url}/admin`);
    return c.json({ ok: true });
  });

  /* ---------- Files ---------- */
  app.post('/files', async (c) => {
    const u = me(c);
    if (!uploadsPerUser(u.id)) fail(429, 'Too many uploads. Try again in an hour.');
    if (Number(c.req.header('content-length') ?? 0) > 16_000_000) fail(413, 'Files can be up to 15 MB');
    const form = await c.req.formData();
    const file = form.get('file'), isPrivate = form.get('private') === '1';
    if (!file || typeof file === 'string') return fail(400, 'Choose a file');
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.length > (isPrivate ? 15_000_000 : 6_000_000)) fail(413, isPrivate ? 'Files can be up to 15 MB' : 'Photos can be up to 6 MB');
    const mime = sniff(bytes);
    if (!mime || (!isPrivate && mime === 'application/pdf')) return fail(415, isPrivate ? 'Use a PDF, JPG, PNG or WebP' : 'Use a JPG, PNG or WebP photo');
    const [row] = await db.insert(s.uploads).values({ ownerId: u.id, mime, name: file.name.slice(0, 120), isPrivate, bytes }).returning({ id: s.uploads.id });
    return c.json({ id: row.id, url: `/api/files/${row.id}`, name: file.name });
  });
  app.get('/files/:id', async (c) => {
    const [f] = await db.select().from(s.uploads).where(eq(s.uploads.id, uuid(c.req.param('id'))));
    if (!f) return fail(404, 'We could not find that file');
    if (f.isPrivate) {
      const u = me(c);
      const [proof] = f.ownerId === u.id || u.admin ? [{ id: f.id }] : await db.select({ id: s.printJobs.id }).from(s.printJobs).innerJoin(s.orders, eq(s.orders.id, s.printJobs.orderId)).where(and(eq(s.printJobs.proofId, f.id), eq(s.orders.userId, u.id)));
      if (!proof && !(await canSeeRunPhoto(db, f.id, u.id))) fail(404, 'We could not find that file');
    }
    return new Response(f.bytes as unknown as BodyInit, { headers: { 'content-type': f.mime, 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'cache-control': f.isPrivate ? 'private, no-store' : 'public, max-age=31536000, immutable' } });
  });

  /* ---------- Finding businesses and items ---------- */
  app.get('/businesses', async (c) => {
    const q = z.object({ category: z.enum(categoryIds).optional(), q: text(80).optional(), zip: z.string().optional(), within: z.coerce.number().min(1).max(100).default(50), guests: z.coerce.number().int().positive().optional(), date: z.iso.date().optional(), ids: z.string().optional(), page: z.coerce.number().int().min(0).default(0) }).parse(c.req.query());
    const near = q.zip && zipCity(q.zip) ? Object.keys(zips).filter((z) => (miles(q.zip!, z) ?? 999) <= q.within) : null;
    const ids = q.ids?.split(',').filter((v) => z.uuid().safeParse(v).success).slice(0, 50);
    const like = q.q ? `%${q.q.replace(/[%_\\]/g, '\\$&')}%` : null;
    const rows = await db.select({ b: s.businesses, rating, reviews: reviewCount }).from(s.businesses).where(and(
      eq(s.businesses.status, 'live'),
      q.category ? or(eq(s.businesses.category, q.category), sql`${s.businesses.moreCategories} ? ${q.category}`) : undefined,
      near ? inArray(s.businesses.zip, near) : undefined,
      ids?.length ? inArray(s.businesses.id, ids) : undefined,
      q.guests ? and(or(isNull(s.businesses.maxGuests), gte(s.businesses.maxGuests, q.guests)), or(isNull(s.businesses.minGuests), lte(s.businesses.minGuests, q.guests))) : undefined,
      q.date ? sql`not ${s.businesses.blockedDates} ? ${q.date}` : undefined,
      like ? or(ilike(s.businesses.name, like), ilike(s.businesses.tagline, like), ilike(s.businesses.about, like), sql`exists (select 1 from items i where i.business_id = businesses.id and i.active and i.name ilike ${like})`) : undefined,
    )).orderBy(desc(tierRank), sql`${rating} desc nulls last`, asc(s.businesses.name)).limit(25).offset(q.page * 24);
    return c.json({ businesses: rows.slice(0, 24).map((r) => card(r.b, r.rating, r.reviews, q.zip)), more: rows.length > 24 });
  });
  app.get('/businesses/:slug', async (c) => {
    const [r] = await db.select({ b: s.businesses, rating, reviews: reviewCount }).from(s.businesses).where(eq(s.businesses.slug, c.req.param('slug')));
    const u = c.get('user');
    if (!r || (r.b.status !== 'live' && r.b.ownerId !== u?.id && !u?.admin)) return fail(404, 'This business is not listed right now');
    const list = await db.select().from(s.items).where(and(eq(s.items.businessId, r.b.id), eq(s.items.active, true))).orderBy(asc(s.items.name));
    const said = await db.select().from(s.reviews).where(and(eq(s.reviews.businessId, r.b.id), eq(s.reviews.hidden, false))).orderBy(desc(s.reviews.createdAt)).limit(30);
    return c.json({
      ...card(r.b, r.rating, r.reviews, c.req.query('zip')), about: r.b.about, photos: r.b.photos, facts: r.b.facts, radiusMiles: r.b.radiusMiles, website: r.b.tier === 'listed' ? '' : r.b.website, live: r.b.status === 'live', mine: r.b.ownerId === u?.id,
      offersDelivery: r.b.offersDelivery, offersPickup: r.b.offersPickup, deliveryFeeCents: r.b.deliveryFeeCents,
      items: list.map((i) => ({ ...itemCard(i), businessName: r.b.name, businessSlug: r.b.slug, bookable: isBookable(r.b, i, config.testPayments) })),
      said: said.map((x) => ({ id: x.id, rating: x.rating, body: x.body, author: x.author, createdAt: x.createdAt })),
    });
  });
  const itemCard = (i: typeof s.items.$inferSelect) => ({ id: i.id, businessId: i.businessId, name: i.name, category: i.category, description: i.description, priceCents: i.priceCents, unit: i.unit, quantity: i.quantity, photo: i.photo });
  app.get('/items', async (c) => {
    const q = z.object({ category: z.enum(ITEM_CATEGORIES).optional(), q: text(80).optional(), zip: z.string().optional(), page: z.coerce.number().int().min(0).default(0) }).parse(c.req.query());
    const near = q.zip && zipCity(q.zip) ? Object.keys(zips).filter((z) => (miles(q.zip!, z) ?? 999) <= 50) : null;
    const like = q.q ? `%${q.q.replace(/[%_\\]/g, '\\$&')}%` : null;
    const rows = await db.select({ i: s.items, b: s.businesses }).from(s.items).innerJoin(s.businesses, eq(s.businesses.id, s.items.businessId)).where(and(
      eq(s.items.active, true), eq(s.businesses.status, 'live'), or(notInArray(s.items.category, RIDE_CATEGORIES), eq(s.businesses.ridesVerified, true)), config.testPayments ? undefined : eq(s.businesses.payoutsReady, true),
      q.category ? eq(s.items.category, q.category) : undefined, near ? inArray(s.businesses.zip, near) : undefined, like ? or(ilike(s.items.name, like), ilike(s.items.description, like), ilike(s.items.category, like)) : undefined,
    )).orderBy(desc(tierRank), asc(s.items.category), asc(s.items.name)).limit(25).offset(q.page * 24);
    return c.json({ items: rows.slice(0, 24).map((r) => ({ ...itemCard(r.i), businessName: r.b.name, businessSlug: r.b.slug, bookable: true, isSample: r.b.isSample })), more: rows.length > 24 });
  });
  app.get('/items/:id', async (c) => {
    const [r] = await db.select({ i: s.items, b: s.businesses }).from(s.items).innerJoin(s.businesses, eq(s.businesses.id, s.items.businessId)).where(eq(s.items.id, uuid(c.req.param('id'))));
    if (!r || !r.i.active || r.b.status !== 'live') return fail(404, 'This item is not listed right now');
    const q = c.req.query();
    let left: number | null = null;
    const w = cartSchema.shape.window.safeParse({ date: q.date, time: q.time, endDate: q.endDate, endTime: q.endTime });
    if (w.success && w.data) { const a = centralToUtc(w.data.date, w.data.time), b = centralToUtc(w.data.endDate, w.data.endTime); if (b > a) left = Math.max(0, r.i.quantity - (await taken(db, r.i.id, a, b, r.i.bufferHours))); }
    return c.json({ ...itemCard(r.i), businessName: r.b.name, businessSlug: r.b.slug, city: r.b.city, insured: r.b.insuranceVerified, isSample: r.b.isSample, offersDelivery: r.b.offersDelivery, offersPickup: r.b.offersPickup, deliveryFeeCents: r.b.deliveryFeeCents, bookable: isBookable(r.b, r.i, config.testPayments), left });
  });
  app.get('/print', async (c) => {
    const rows = await db.select().from(s.printProducts).where(eq(s.printProducts.active, true)).orderBy(asc(s.printProducts.sort));
    return c.json({ products: rows.map(({ active, sort, options, ...p }) => ({ ...p, options: options.map(({ sku, ...o }) => o) })) });
  });

  /* ---------- Events and checklists ---------- */
  const myEvent = async (u: User, id: string) => { const [e] = await db.select().from(s.events).where(and(eq(s.events.id, uuid(id)), eq(s.events.userId, u.id))); return e ?? fail(404, 'We could not find that event'); };
  const eventBody = z.object({ type: z.enum(eventTypeIds), title: text(80, 1, 'Name your event'), date: z.iso.date('Pick a date').refine((d) => d > todayCentral(), 'Pick a date after today'), guests: z.number().int().min(1, 'How many guests?').max(5000), zip, budgetCents: z.number().int().min(0).max(100_000_000) });
  app.get('/events', async (c) => {
    const u = me(c);
    const rows = await db.select({ e: s.events, done: sql<number>`(select count(*)::int from checklist_items k where k.event_id = events.id and k.status = 'done')`, total: sql<number>`(select count(*)::int from checklist_items k where k.event_id = events.id and k.status <> 'skipped')` }).from(s.events).where(eq(s.events.userId, u.id)).orderBy(asc(s.events.date));
    return c.json({ events: rows.map((r) => ({ ...r.e, done: r.done, total: r.total })) });
  });
  app.post('/events', async (c) => {
    const u = me(c), body = eventBody.parse(await c.req.json());
    const made = await db.transaction(async (tx) => {
      const [e] = await tx.insert(s.events).values({ ...body, userId: u.id }).returning();
      await tx.insert(s.checklistItems).values(eventType(body.type).list.map((t) => ({ eventId: e.id, ...t })));
      return e;
    });
    return c.json(made, 201);
  });
  app.get('/events/:id', async (c) => {
    const u = me(c), e = await myEvent(u, c.req.param('id'));
    const list = await db.select().from(s.checklistItems).where(eq(s.checklistItems.eventId, e.id)).orderBy(desc(s.checklistItems.weeks), asc(s.checklistItems.label));
    const asked = await db.select({ category: s.requests.category, status: s.leads.status, n: sql<number>`count(*)::int` }).from(s.requests).innerJoin(s.leads, eq(s.leads.requestId, s.requests.id)).where(eq(s.requests.eventId, e.id)).groupBy(s.requests.category, s.leads.status);
    const rented = await db.select({ category: s.items.category, name: s.bookingLines.name, quantity: s.bookingLines.quantity, status: s.bookings.status }).from(s.orders).innerJoin(s.bookings, eq(s.bookings.orderId, s.orders.id)).innerJoin(s.bookingLines, eq(s.bookingLines.bookingId, s.bookings.id)).leftJoin(s.items, eq(s.items.id, s.bookingLines.itemId)).where(and(eq(s.orders.eventId, e.id), eq(s.orders.status, 'paid'), notInArray(s.bookings.status, ['declined', 'cancelled'])));
    const printed = await db.select({ slug: s.printProducts.slug, status: s.printJobs.status }).from(s.orders).innerJoin(s.printJobs, eq(s.printJobs.orderId, s.orders.id)).innerJoin(s.printProducts, eq(s.printProducts.id, s.printJobs.productId)).where(and(eq(s.orders.eventId, e.id), eq(s.orders.status, 'paid')));
    const [spent] = await db.select({ cents: sql<number>`coalesce(sum(${s.orders.totalCents}), 0)::int` }).from(s.orders).where(and(eq(s.orders.eventId, e.id), eq(s.orders.status, 'paid')));
    const [won] = await db.select({ cents: sql<number>`coalesce(sum(${s.leads.quoteCents}), 0)::int` }).from(s.leads).innerJoin(s.requests, eq(s.requests.id, s.leads.requestId)).where(and(eq(s.requests.eventId, e.id), eq(s.leads.status, 'won')));
    return c.json({ ...e, checklist: list, asked, rented, printed, spentCents: spent.cents + won.cents });
  });
  app.patch('/events/:id', async (c) => { const u = me(c), e = await myEvent(u, c.req.param('id')); const [row] = await db.update(s.events).set(eventBody.omit({ type: true }).parse(await c.req.json())).where(eq(s.events.id, e.id)).returning(); return c.json(row); });
  app.delete('/events/:id', async (c) => { const u = me(c), e = await myEvent(u, c.req.param('id')); await db.delete(s.events).where(eq(s.events.id, e.id)); return c.json({ ok: true }); });
  app.post('/events/:id/checklist', async (c) => { const u = me(c), e = await myEvent(u, c.req.param('id')); const b = z.object({ label: text(120, 1, 'What needs doing?') }).parse(await c.req.json()); const [row] = await db.insert(s.checklistItems).values({ eventId: e.id, key: 'own', label: b.label, kind: 'task', weeks: 2 }).returning(); return c.json(row, 201); });
  app.patch('/checklist/:id', async (c) => {
    const u = me(c), b = z.object({ status: z.enum(['open', 'done', 'skipped']) }).parse(await c.req.json());
    const [row] = await db.update(s.checklistItems).set(b).where(and(eq(s.checklistItems.id, uuid(c.req.param('id'))), sql`${s.checklistItems.eventId} in (select id from events where user_id = ${u.id})`)).returning();
    return row ? c.json(row) : fail(404, 'We could not find that step');
  });

  /* ---------- Quote requests, checked before any business sees them ---------- */
  const requestBody = z.object({ eventId: z.uuid().nullable(), category: z.enum(categoryIds), details: text(2000, 10, 'Say a little about what you need'), date: z.iso.date('Pick a date'), guests: z.number().int().min(1).max(5000), zip, budgetCents: z.number().int().min(1, 'Enter a budget for this part').max(100_000_000), businessIds: z.array(z.uuid()).min(1, 'Pick at least one business').max(4, 'You can ask up to four businesses') });
  const monthStart = () => todayCentral().slice(0, 7) + '-01';
  async function judge(r: Pick<z.infer<typeof requestBody>, 'date' | 'guests' | 'zip' | 'budgetCents' | 'businessIds' | 'category'>, customerId: string | null) {
    const rows = await db.select().from(s.businesses).where(and(inArray(s.businesses.id, r.businessIds), eq(s.businesses.status, 'live')));
    const blocked = customerId ? await db.select().from(s.blocks).where(eq(s.blocks.blockedId, customerId)) : [];
    return Promise.all(rows.filter((b) => b.category === r.category || b.moreCategories.includes(r.category)).filter((b) => !blocked.some((x) => x.userId === b.ownerId)).map(async (b) => {
      const checks: FitCheck[] = checkFit({ request: r, business: b, today: todayCentral() });
      const cap = TIERS[b.tier].leads;
      if (cap !== Infinity) {
        const [n] = await db.select({ n: sql<number>`count(*)::int` }).from(s.leads).where(and(eq(s.leads.businessId, b.id), notInArray(s.leads.status, ['held', 'credited']), gte(s.leads.createdAt, monthStart())));
        if (n.n >= cap + b.leadCredits) checks.push({ key: 'limit', ok: false, text: 'Not taking more requests this month' });
      }
      return { business: b, checks, ok: fits(checks) };
    }));
  }
  app.post('/requests/check', async (c) => {
    const body = requestBody.omit({ eventId: true, details: true }).parse(await c.req.json());
    const all = await judge(body, c.get('user')?.id ?? null);
    return c.json({ results: all.map((j) => ({ businessId: j.business.id, name: j.business.name, ok: j.ok, checks: j.checks })) });
  });
  app.post('/requests', async (c) => {
    const u = me(c), body = requestBody.parse(await c.req.json());
    if (body.eventId) await myEvent(u, body.eventId);
    const all = await judge(body, u.id);
    if (!all.length) fail(409, 'Those businesses are not taking requests right now');
    if (!all.some((j) => j.ok)) fail(409, 'None of these businesses fit yet. Change the budget, date or guest count, or pick others.');
    const { businessIds, ...rest } = body;
    const head = all.some((j) => j.ok && j.business.tier === 'premium');
    const made = await db.transaction(async (tx) => {
      const [r] = await tx.insert(s.requests).values({ ...rest, userId: u.id }).returning();
      const rows = await tx.insert(s.leads).values(all.map((j) => ({ requestId: r.id, businessId: j.business.id, status: j.ok ? 'new' as const : 'held' as const, checks: j.checks, visibleAt: head && j.business.tier !== 'premium' ? hoursFromNow(1) : new Date().toISOString() }))).returning();
      if (body.eventId) await tx.update(s.checklistItems).set({ status: 'started' }).where(and(eq(s.checklistItems.eventId, body.eventId), eq(s.checklistItems.target, body.category), eq(s.checklistItems.status, 'open')));
      return { r, rows };
    });
    for (const j of all.filter((x) => x.ok)) await tellBusiness(deps, j.business.id, `New request for ${prettyDate(body.date)}`, `${body.guests} guests near ${zipCity(body.zip)}, budget ${money(body.budgetCents)}. It matches your date, distance, size and price.\n\n${config.url}/business/leads`);
    return c.json({ id: made.r.id, sent: made.rows.filter((l) => l.status === 'new').length, held: made.rows.filter((l) => l.status === 'held').length }, 201);
  });

  type Side = 'customer' | 'business';
  const leadFor = async (u: User, id: string) => {
    const [r] = await db.select({ lead: s.leads, request: s.requests, business: s.businesses, customer: s.users }).from(s.leads).innerJoin(s.requests, eq(s.requests.id, s.leads.requestId)).innerJoin(s.businesses, eq(s.businesses.id, s.leads.businessId)).innerJoin(s.users, eq(s.users.id, s.requests.userId)).where(eq(s.leads.id, uuid(id)));
    const side: Side | null = !r ? null : r.request.userId === u.id ? 'customer' : r.business.ownerId === u.id && r.lead.status !== 'held' && r.lead.visibleAt <= new Date().toISOString() ? 'business' : null;
    if (!r || !side) return fail(404, 'We could not find that conversation');
    return { ...r, side };
  };
  app.get('/inbox', async (c) => {
    const u = me(c);
    const rows = await db.select({ lead: s.leads, category: s.requests.category, date: s.requests.date, details: s.requests.details, business: s.businesses.name, photo: sql<string>`coalesce(${s.businesses.photos} ->> 0, '')`, last: sql<string | null>`(select body from messages m where m.lead_id = leads.id order by created_at desc limit 1)` }).from(s.leads).innerJoin(s.requests, eq(s.requests.id, s.leads.requestId)).innerJoin(s.businesses, eq(s.businesses.id, s.leads.businessId)).where(and(eq(s.requests.userId, u.id), ne(s.leads.status, 'held'))).orderBy(desc(s.leads.createdAt)).limit(100);
    return c.json({ threads: rows.map((r) => ({ id: r.lead.id, status: r.lead.status, quoteCents: r.lead.quoteCents, category: r.category, date: r.date, details: r.details, business: r.business, photo: r.photo, last: r.last })) });
  });
  app.get('/leads/:id', async (c) => {
    const u = me(c), r = await leadFor(u, c.req.param('id'));
    const list = await db.select().from(s.messages).where(eq(s.messages.leadId, r.lead.id)).orderBy(asc(s.messages.createdAt)).limit(500);
    const [rev] = await db.select({ id: s.reviews.id }).from(s.reviews).where(eq(s.reviews.leadId, r.lead.id));
    return c.json({ id: r.lead.id, side: r.side, status: r.lead.status, checks: r.lead.checks, quoteCents: r.lead.quoteCents, quoteNote: r.lead.quoteNote, request: { category: r.request.category, details: r.request.details, date: r.request.date, guests: r.request.guests, zip: r.request.zip, city: zipCity(r.request.zip), budgetCents: r.request.budgetCents }, business: { name: r.business.name, slug: r.business.slug }, customer: r.side === 'business' ? { name: r.lead.status === 'won' ? r.customer.name || 'A customer' : r.customer.name.split(' ')[0] || 'A customer', ...(r.lead.status === 'won' ? { email: r.customer.email, phone: r.customer.phone } : {}) } : null, reviewed: Boolean(rev), canReview: r.side === 'customer' && r.lead.status === 'won' && r.request.date < todayCentral() && !rev, messages: list.map((m) => ({ id: m.id, body: m.body, mine: m.senderId === u.id, createdAt: m.createdAt })) });
  });
  app.post('/leads/:id/messages', async (c) => {
    const u = me(c), r = await leadFor(u, c.req.param('id'));
    const b = z.object({ body: text(4000, 1, 'Write a message') }).parse(await c.req.json());
    if (['declined', 'lost', 'credited'].includes(r.lead.status)) fail(409, 'This conversation is closed');
    const other = r.side === 'customer' ? r.business.ownerId : r.request.userId;
    if (other) { const [x] = await db.select().from(s.blocks).where(or(and(eq(s.blocks.userId, other), eq(s.blocks.blockedId, u.id)), and(eq(s.blocks.userId, u.id), eq(s.blocks.blockedId, other)))); if (x) fail(403, 'Messages between you are turned off'); }
    const [m] = await db.insert(s.messages).values({ leadId: r.lead.id, senderId: u.id, body: b.body }).returning();
    if (r.side === 'customer') await tellBusiness(deps, r.business.id, 'New message on Venue 44', `${b.body}\n\n${config.url}/business/leads/${r.lead.id}`); else await send(deps, r.customer.email, `${r.business.name} sent you a message`, `${b.body}\n\n${config.url}/inbox/${r.lead.id}`);
    return c.json({ id: m.id, body: m.body, mine: true, createdAt: m.createdAt }, 201);
  });
  app.post('/leads/:id/block', async (c) => { const u = me(c), r = await leadFor(u, c.req.param('id')); const other = r.side === 'customer' ? r.business.ownerId : r.request.userId; if (other) await db.insert(s.blocks).values({ userId: u.id, blockedId: other }).onConflictDoNothing(); return c.json({ ok: true }); });
  app.post('/leads/:id/quote', async (c) => {
    const u = me(c), r = await leadFor(u, c.req.param('id'));
    if (r.side !== 'business') fail(403, 'Only the business can send a quote');
    const b = z.object({ cents: z.number().int().min(100, 'Enter a price').max(100_000_000), note: text(2000) }).parse(await c.req.json());
    const [row] = await db.update(s.leads).set({ status: 'quoted', quoteCents: b.cents, quoteNote: b.note }).where(and(eq(s.leads.id, r.lead.id), inArray(s.leads.status, ['new', 'quoted']))).returning();
    if (!row) fail(409, 'This request is already settled');
    await send(deps, r.customer.email, `${r.business.name} quoted ${money(b.cents)}`, `${b.note}\n\nCompare your quotes: ${config.url}/inbox/${r.lead.id}`);
    return c.json({ ok: true });
  });
  app.post('/leads/:id/decide', async (c) => {
    const u = me(c), r = await leadFor(u, c.req.param('id'));
    const b = z.object({ decision: z.enum(['accept', 'decline']) }).parse(await c.req.json());
    if (b.decision === 'accept') {
      if (r.side !== 'customer') fail(403, 'Only the customer can accept a quote');
      const [row] = await db.update(s.leads).set({ status: 'won' }).where(and(eq(s.leads.id, r.lead.id), eq(s.leads.status, 'quoted'))).returning();
      if (!row) fail(409, 'This quote is no longer open');
      const lost = await db.update(s.leads).set({ status: 'lost' }).where(and(eq(s.leads.requestId, r.request.id), ne(s.leads.id, r.lead.id), inArray(s.leads.status, ['new', 'quoted']))).returning();
      if (r.request.eventId) await db.update(s.checklistItems).set({ status: 'done' }).where(and(eq(s.checklistItems.eventId, r.request.eventId), eq(s.checklistItems.target, r.request.category), ne(s.checklistItems.status, 'skipped')));
      await tellBusiness(deps, r.business.id, 'You won the job', `${r.customer.name || 'The customer'} accepted your quote of ${money(row.quoteCents ?? 0)} for ${prettyDate(r.request.date)}. Their contact details are in the conversation.\n\n${config.url}/business/leads/${r.lead.id}`);
      for (const l of lost) await tellBusiness(deps, l.businessId, 'The customer picked another business', `The request for ${prettyDate(r.request.date)} has been filled.`);
    } else {
      const [row] = await db.update(s.leads).set({ status: r.side === 'business' ? 'declined' : 'lost' }).where(and(eq(s.leads.id, r.lead.id), inArray(s.leads.status, ['new', 'quoted']))).returning();
      if (!row) fail(409, 'This request is already settled');
    }
    return c.json({ ok: true });
  });
  app.post('/leads/:id/fake', async (c) => {
    const u = me(c), r = await leadFor(u, c.req.param('id'));
    if (r.side !== 'business') fail(403, 'Only the business can report a lead');
    await db.insert(s.reports).values({ userId: u.id, kind: 'lead', targetId: r.lead.id, reason: 'The business says this lead is fake or cannot be reached' });
    return c.json({ ok: true });
  });
  app.post('/reviews', async (c) => {
    const u = me(c);
    const b = z.object({ leadId: z.uuid().optional(), bookingId: z.uuid().optional(), rating: z.number().int().min(1).max(5), body: text(3000, 10, 'Write a sentence about how it went') }).parse(await c.req.json());
    let businessId: string | undefined;
    if (b.leadId) { const r = await leadFor(u, b.leadId); if (r.side === 'customer' && r.lead.status === 'won' && r.request.date < todayCentral()) businessId = r.business.id; }
    else if (b.bookingId) { const [x] = await db.select({ b: s.bookings }).from(s.bookings).innerJoin(s.orders, eq(s.orders.id, s.bookings.orderId)).where(and(eq(s.bookings.id, b.bookingId), eq(s.orders.userId, u.id), inArray(s.bookings.status, ['returned', 'paid_out']))); businessId = x?.b.businessId; }
    if (!businessId) return fail(403, 'You can review a business after it has done a job for you here');
    const [row] = await db.insert(s.reviews).values({ businessId, userId: u.id, leadId: b.leadId, bookingId: b.bookingId, rating: b.rating, body: b.body, author: u.name.split(' ')[0] || 'Customer' }).onConflictDoNothing().returning();
    return row ? c.json({ ok: true }, 201) : fail(409, 'You already reviewed this job');
  });

  /* ---------- Cart and orders ---------- */
  app.post('/cart/price', async (c) => {
    const q = await price(db, cartSchema.parse(await c.req.json()), config);
    return c.json({ ...q, start: undefined, end: undefined, groups: q.groups.map((g) => ({ businessId: g.business.id, name: g.business.name, slug: g.business.slug, city: g.business.city, how: g.how, offersDelivery: g.business.offersDelivery, offersPickup: g.business.offersPickup, deliveryFeeCents: g.business.deliveryFeeCents, lines: g.lines, itemsCents: g.itemsCents, deliveryCents: g.deliveryCents })) });
  });
  app.post('/orders', async (c) => {
    const u = me(c);
    const b = z.object({ cart: cartSchema, address: text(200), zip: z.string().max(5), phone: text(30, 10, 'Enter a phone number for the day of the event'), eventId: z.uuid().nullable() }).parse(await c.req.json());
    if (b.eventId) await myEvent(u, b.eventId);
    return c.json(await placeOrder(deps, u, b.cart, b), 201);
  });
  const loadOrder = async (orderId: string) => {
    const booked = await db.select({ b: s.bookings, name: s.businesses.name, slug: s.businesses.slug, city: s.businesses.city, address: s.businesses.address, phone: s.businesses.phone }).from(s.bookings).innerJoin(s.businesses, eq(s.businesses.id, s.bookings.businessId)).where(eq(s.bookings.orderId, orderId));
    const lines = booked.length ? await db.select().from(s.bookingLines).where(inArray(s.bookingLines.bookingId, booked.map((x) => x.b.id))) : [];
    const jobs = await db.select().from(s.printJobs).where(eq(s.printJobs.orderId, orderId));
    const trips = await runsFor(db, booked.map((x) => x.b.id));
    const done = booked.length ? await db.select({ id: s.reviews.bookingId }).from(s.reviews).where(inArray(s.reviews.bookingId, booked.map((x) => x.b.id))) : [];
    return { bookings: booked.map(({ b, ...x }) => { const open = ['accepted', 'out'].includes(b.status); return { id: b.id, business: x.name, slug: x.slug, city: x.city, how: b.how, startAt: b.startAt, endAt: b.endAt, status: b.status, arrival: trips.filter((t) => t.run.bookingId === b.id && t.run.leg === 'out').map((t) => ({ status: t.run.status, etaAt: t.run.etaAt }))[0] ?? null, itemsCents: b.itemsCents, deliveryCents: b.deliveryCents, taxCents: b.taxCents, confirmBy: b.confirmBy, pickupAddress: open ? x.address : '', phone: open ? x.phone : '', canReview: ['returned', 'paid_out'].includes(b.status) && !done.some((d) => d.id === b.id), lines: lines.filter((l) => l.bookingId === b.id).map((l) => ({ name: l.name, quantity: l.quantity, unitCents: l.unitCents })) }; }), prints: jobs.map((j) => ({ id: j.id, name: j.name, optionLabel: j.optionLabel, priceCents: j.priceCents, designCents: j.designCents, design: j.design, status: j.status, proof: j.proofId ? `/api/files/${j.proofId}` : null, tracking: j.tracking })) };
  };
  const orderOut = (o: typeof s.orders.$inferSelect) => ({ id: o.id, number: o.number, status: o.status, isTest: o.isTest, eventId: o.eventId, itemsCents: o.itemsCents, printCents: o.printCents, deliveryCents: o.deliveryCents, taxCents: o.taxCents, totalCents: o.totalCents, address: o.address, zip: o.zip, createdAt: o.createdAt });
  app.get('/orders', async (c) => { const u = me(c); const rows = await db.select().from(s.orders).where(and(eq(s.orders.userId, u.id), inArray(s.orders.status, ['paid', 'refunded']))).orderBy(desc(s.orders.createdAt)).limit(50); return c.json({ orders: await Promise.all(rows.map(async (o) => ({ ...orderOut(o), ...(await loadOrder(o.id)) }))) }); });
  app.get('/orders/:id', async (c) => { const u = me(c); const [o] = await db.select().from(s.orders).where(and(eq(s.orders.id, uuid(c.req.param('id'))), eq(s.orders.userId, u.id))); return o ? c.json({ ...orderOut(o), ...(await loadOrder(o.id)) }) : fail(404, 'We could not find that order'); });
  app.post('/bookings/:id/cancel', async (c) => {
    const u = me(c); const [x] = await db.select({ id: s.bookings.id }).from(s.bookings).innerJoin(s.orders, eq(s.orders.id, s.bookings.orderId)).where(and(eq(s.bookings.id, uuid(c.req.param('id'))), eq(s.orders.userId, u.id)));
    if (!x) return fail(404, 'We could not find that booking');
    const r = await refundBooking(deps, x.id, 'cancelled');
    await tellBusiness(deps, r.booking.businessId, 'A customer cancelled before you accepted', 'The dates are open again. Nothing for you to do.');
    return c.json({ refundedCents: r.cents });
  });
  app.post('/prints/:id/proof', async (c) => {
    const u = me(c), b = z.object({ approve: z.boolean(), note: text(2000) }).parse(await c.req.json());
    if (!b.approve && b.note.length < 5) fail(400, 'Say what to change');
    const [row] = await db.update(s.printJobs).set(b.approve ? { status: 'printing' } : { status: 'designing', brief: sql`${s.printJobs.brief} || ${'\n\nChange asked ' + todayCentral() + ': ' + b.note}` }).where(and(eq(s.printJobs.id, uuid(c.req.param('id'))), eq(s.printJobs.status, 'proof'), sql`${s.printJobs.orderId} in (select id from orders where user_id = ${u.id})`)).returning();
    return row ? c.json({ status: row.status }) : fail(409, 'There is no proof waiting for you');
  });

  /* ---------- Business side ---------- */
  const mine = async (u: User): Promise<Business> => { const [b] = await db.select().from(s.businesses).where(eq(s.businesses.ownerId, u.id)); return b ?? fail(404, 'You have not listed a business yet'); };
  async function qualify(b: Business) {
    const [twin] = await db.select({ id: s.businesses.id }).from(s.businesses).where(and(ne(s.businesses.id, b.id), eq(s.businesses.zip, b.zip), sql`lower(${s.businesses.name}) = lower(${b.name})`, ne(s.businesses.status, 'suspended')));
    const checks = checkSignup(b, { duplicate: Boolean(twin), permit: b.permitNo ? await deps.lookupPermit(b.permitNo) : 'unavailable', today: todayCentral() });
    const auto = signupStatus(checks);
    // A person already approved this one, so only a move out of the area sends it back.
    const status = b.status === 'suspended' ? 'suspended' : b.approvedAt && auto === 'review' ? 'live' : auto;
    await db.delete(s.businessChecks).where(eq(s.businessChecks.businessId, b.id));
    await db.insert(s.businessChecks).values(checks.map((k) => ({ businessId: b.id, ...k })));
    await db.update(s.businesses).set({ status }).where(eq(s.businesses.id, b.id));
    if (status === 'review' && b.status !== 'review') for (const a of config.adminEmails) await send(deps, a, `${b.name} needs a look`, `${checks.filter((k) => k.result === 'flag').map((k) => k.detail).join('\n')}\n\n${config.url}/admin`);
    return { status, checks };
  }
  const profile = z.object({
    name: text(80, 2, 'Enter your business name'), category: z.enum(categoryIds), moreCategories: z.array(z.enum(categoryIds)).max(9).default([]), tagline: text(120).default(''), about: text(4000).default(''), phone: text(30).default(''), website: z.union([z.literal(''), z.url({ protocol: /^https?$/, message: 'Start the website with https://' })]).default(''),
    zip, address: text(200).default(''), radiusMiles: z.number().int().min(1).max(100).default(25), minGuests: z.number().int().positive().nullable().default(null), maxGuests: z.number().int().positive().nullable().default(null), priceFromCents: z.number().int().min(0).nullable().default(null), priceUnit: z.enum(['event', 'hour', 'day', 'guest', 'item']).default('event'),
    facts: z.record(z.string().max(60), z.string().max(160)).default({}), photos: z.array(z.string().max(200)).max(100).default([]), blockedDates: z.array(z.iso.date()).max(400).default([]), deliveryFeeCents: z.number().int().min(0).max(1_000_000).default(0), offersDelivery: z.boolean().default(true), offersPickup: z.boolean().default(true),
    permitNo: z.string().trim().regex(/^(\d{11})?$/, 'A Texas taxpayer number has 11 digits').default(''), insuranceDocId: z.uuid().nullable().default(null), insuranceExpires: z.iso.date().nullable().default(null),
  }).refine((b) => b.offersDelivery || b.offersPickup, 'Offer pickup, delivery or both').refine((b) => !b.minGuests || !b.maxGuests || b.minGuests <= b.maxGuests, 'The smallest party cannot be larger than the biggest');
  async function checkMedia(u: User, photos: string[], had: string[]) {
    const fresh = photos.filter((p) => !had.includes(p));
    for (const p of fresh) { const id = p.match(/^\/api\/files\/([0-9a-f-]{36})$/)?.[1]; const [f] = id ? await db.select({ id: s.uploads.id }).from(s.uploads).where(and(eq(s.uploads.id, id), eq(s.uploads.ownerId, u.id), eq(s.uploads.isPrivate, false))) : []; if (!f) fail(400, 'Upload that photo again'); }
  }
  app.post('/business', async (c) => {
    const u = me(c), b = profile.parse(await c.req.json());
    const [has] = await db.select({ id: s.businesses.id }).from(s.businesses).where(eq(s.businesses.ownerId, u.id));
    if (has) fail(409, 'You already have a business here. Edit it from your dashboard.');
    await checkMedia(u, b.photos, []);
    const tier = TIERS.listed;
    let slug = slugify(b.name); const [clash] = await db.select({ id: s.businesses.id }).from(s.businesses).where(eq(s.businesses.slug, slug)); if (clash) slug += '-' + crypto.randomUUID().slice(0, 5);
    const [row] = await db.insert(s.businesses).values({ ...b, moreCategories: [], photos: b.photos.slice(0, tier.photos), city: zipCity(b.zip)!, slug, ownerId: u.id }).returning();
    const q = await qualify(row);
    await tellSignup(deps, { email: u.email, kind: 'business', name: row.name, status: q.status, city: row.city });
    return c.json({ slug: row.slug, ...q }, 201);
  });
  app.get('/business', async (c) => {
    const u = me(c); let b = await mine(u);
    if (b.stripeAccountId && !b.payoutsReady && deps.payments) { try { if (await deps.payments.accountReady(b.stripeAccountId)) [b] = await db.update(s.businesses).set({ payoutsReady: true }).where(eq(s.businesses.id, b.id)).returning(); } catch (e) { console.error('payout status', e); } }
    const checks = await db.select().from(s.businessChecks).where(eq(s.businessChecks.businessId, b.id));
    const now = new Date().toISOString();
    const [l] = await db.select({ month: sql<number>`count(*) filter (where ${s.leads.status} not in ('held','credited') and ${s.leads.createdAt} >= ${monthStart()})::int`, fresh: sql<number>`count(*) filter (where ${s.leads.status} = 'new' and ${s.leads.visibleAt} <= ${now})::int`, won: sql<number>`count(*) filter (where ${s.leads.status} = 'won')::int`, wonCents: sql<number>`coalesce(sum(${s.leads.quoteCents}) filter (where ${s.leads.status} = 'won' and ${s.leads.createdAt} >= ${monthStart()}), 0)::int`, limited: sql<number>`count(*) filter (where ${s.leads.status} = 'held' and ${s.leads.createdAt} >= ${monthStart()} and ${s.leads.checks} @> '[{"key":"limit","ok":false}]')::int` }).from(s.leads).where(eq(s.leads.businessId, b.id));
    const [k] = await db.select({ waiting: sql<number>`count(*) filter (where ${s.bookings.status} = 'requested')::int`, upcoming: sql<number>`count(*) filter (where ${s.bookings.status} in ('accepted','out'))::int`, monthCents: sql<number>`coalesce(sum(${s.bookings.payoutCents} - ${s.bookings.driverCents}) filter (where ${s.bookings.status} in ('accepted','out','returned','paid_out') and ${s.bookings.createdAt} >= ${monthStart()}), 0)::int`, feeCents: sql<number>`coalesce(sum(${s.bookings.feeCents}) filter (where ${s.bookings.status} in ('accepted','out','returned','paid_out') and ${s.bookings.createdAt} >= ${monthStart()}), 0)::int`, grossCents: sql<number>`coalesce(sum(${s.bookings.itemsCents} + ${s.bookings.deliveryCents}) filter (where ${s.bookings.status} in ('accepted','out','returned','paid_out') and ${s.bookings.createdAt} >= ${monthStart()}), 0)::int` }).from(s.bookings).where(eq(s.bookings.businessId, b.id));
    const { stripeAccountId, stripeSubscriptionId, ownerId, ...safe } = b;
    return c.json({ ...safe, connected: Boolean(stripeAccountId), hasSubscription: Boolean(stripeSubscriptionId), checks, stats: { ...l, ...k } });
  });
  app.put('/business', async (c) => {
    const u = me(c), b = await mine(u), body = profile.parse(await c.req.json()), tier = TIERS[b.tier];
    if (body.photos.length > Math.max(tier.photos, b.photos.length)) fail(409, `${tier.name} includes ${tier.photos} photos. Upgrade to add more.`);
    if (1 + body.moreCategories.filter((x) => x !== body.category).length > Math.max(tier.categories, 1 + b.moreCategories.length)) fail(409, `${tier.name} includes ${tier.categories} ${tier.categories === 1 ? 'category' : 'categories'}. Upgrade to add more.`);
    await checkMedia(u, body.photos, b.photos);
    if (body.insuranceDocId && body.insuranceDocId !== b.insuranceDocId) { const [f] = await db.select({ id: s.uploads.id }).from(s.uploads).where(and(eq(s.uploads.id, body.insuranceDocId), eq(s.uploads.ownerId, u.id))); if (!f) fail(400, 'Upload the certificate again'); }
    const sameDoc = body.insuranceDocId === b.insuranceDocId && body.insuranceExpires === b.insuranceExpires;
    // A new name, category or permit is a new claim, so an earlier approval no longer covers it.
    const keep = body.name === b.name && body.category === b.category && body.permitNo === b.permitNo && (sameDoc || body.category !== 'food');
    const [row] = await db.update(s.businesses).set({ ...body, moreCategories: body.moreCategories.filter((x) => x !== body.category), city: zipCity(body.zip)!, insuranceVerified: b.insuranceVerified && sameDoc, approvedAt: keep ? b.approvedAt : null }).where(eq(s.businesses.id, b.id)).returning();
    return c.json(await qualify(row));
  });
  const itemBody = z.object({ name: text(80, 2, 'Name the item'), category: z.enum(ITEM_CATEGORIES), description: text(1000).default(''), priceCents: z.number().int().min(50, 'Enter a price').max(10_000_000), unit: z.enum(['each', 'per event', 'per day']), quantity: z.number().int().min(1).max(10_000), bufferHours: z.number().int().min(0).max(72).default(2), photo: z.string().max(200).default(''), active: z.boolean().default(true) });
  app.get('/business/items', async (c) => { const b = await mine(me(c)); return c.json({ items: await db.select().from(s.items).where(eq(s.items.businessId, b.id)).orderBy(asc(s.items.name)), limit: TIERS[b.tier].items === Infinity ? null : TIERS[b.tier].items, ridesVerified: b.ridesVerified }); });
  app.post('/business/items', async (c) => {
    const u = me(c), b = await mine(u), body = itemBody.parse(await c.req.json());
    const [n] = await db.select({ n: sql<number>`count(*)::int` }).from(s.items).where(and(eq(s.items.businessId, b.id), eq(s.items.active, true)));
    if (n.n >= TIERS[b.tier].items) fail(409, `${TIERS[b.tier].name} includes ${TIERS[b.tier].items} items. Upgrade to add more.`);
    if (body.photo) await checkMedia(u, [body.photo], []);
    const [row] = await db.insert(s.items).values({ ...body, businessId: b.id }).returning();
    if (RIDE_CATEGORIES.includes(body.category) && !b.ridesVerified) for (const a of config.adminEmails) await send(deps, a, `${b.name} listed a bounce house`, `Check the state sticker, inspection and insurance before it can be booked.\n\n${config.url}/admin`);
    return c.json(row, 201);
  });
  app.put('/business/items/:id', async (c) => {
    const u = me(c), b = await mine(u), body = itemBody.parse(await c.req.json());
    const [old] = await db.select().from(s.items).where(and(eq(s.items.id, uuid(c.req.param('id'))), eq(s.items.businessId, b.id)));
    if (!old) return fail(404, 'We could not find that item');
    if (body.active && !old.active) { const [n] = await db.select({ n: sql<number>`count(*)::int` }).from(s.items).where(and(eq(s.items.businessId, b.id), eq(s.items.active, true))); if (n.n >= TIERS[b.tier].items) fail(409, `${TIERS[b.tier].name} includes ${TIERS[b.tier].items} items. Upgrade to add more.`); }
    if (body.photo) await checkMedia(u, [body.photo], [old.photo]);
    const [row] = await db.update(s.items).set(body).where(eq(s.items.id, old.id)).returning();
    return c.json(row);
  });
  app.get('/business/leads', async (c) => {
    const b = await mine(me(c));
    const rows = await db.select({ l: s.leads, r: s.requests, name: s.users.name }).from(s.leads).innerJoin(s.requests, eq(s.requests.id, s.leads.requestId)).innerJoin(s.users, eq(s.users.id, s.requests.userId)).where(and(eq(s.leads.businessId, b.id), ne(s.leads.status, 'held'), lte(s.leads.visibleAt, sql`now()`))).orderBy(desc(s.leads.createdAt)).limit(200);
    return c.json({ leads: rows.map(({ l, r, name }) => ({ id: l.id, status: l.status, checks: l.checks, quoteCents: l.quoteCents, customer: name.split(' ')[0] || 'Customer', category: r.category, details: r.details, date: r.date, guests: r.guests, city: zipCity(r.zip), budgetCents: r.budgetCents, createdAt: l.createdAt })) });
  });
  app.get('/business/bookings', async (c) => {
    const b = await mine(me(c));
    const rows = await db.select({ b: s.bookings, number: s.orders.number, address: s.orders.address, zip: s.orders.zip, phone: s.orders.phone, isTest: s.orders.isTest, customer: s.users.name }).from(s.bookings).innerJoin(s.orders, eq(s.orders.id, s.bookings.orderId)).leftJoin(s.users, eq(s.users.id, s.orders.userId)).where(and(eq(s.bookings.businessId, b.id), ne(s.bookings.status, 'unpaid'), isNotNull(s.orders.paidAt))).orderBy(asc(s.bookings.startAt)).limit(200);
    const lines = rows.length ? await db.select().from(s.bookingLines).where(inArray(s.bookingLines.bookingId, rows.map((r) => r.b.id))) : [];
    const trips = await runsFor(db, rows.map((r) => r.b.id));
    return c.json({ shopZip: b.zip, bookings: rows.map((r) => { const open = ['accepted', 'out'].includes(r.b.status); return { id: r.b.id, number: r.number, isTest: r.isTest, customer: r.customer?.split(' ')[0] || 'Customer', status: r.b.status, how: r.b.how, startAt: r.b.startAt, endAt: r.b.endAt, confirmBy: r.b.confirmBy, city: zipCity(r.zip), address: open && r.b.how === 'delivery' ? `${r.address}, ${r.zip}` : '', phone: open ? r.phone : '', grossCents: r.b.itemsCents + r.b.deliveryCents, feeCents: r.b.feeCents, feeRate: r.b.feeRate, cardCostCents: r.b.cardCostCents, payoutCents: r.b.payoutCents, driverCents: r.b.driverCents, zip: r.zip, runs: trips.filter((t) => t.run.bookingId === r.b.id).map(runOut), lines: lines.filter((l) => l.bookingId === r.b.id).map((l) => ({ name: l.name, quantity: l.quantity })) }; }) });
  });
  app.post('/business/bookings/:id', async (c) => {
    const b = await mine(me(c)), id = uuid(c.req.param('id')), { action } = z.object({ action: z.enum(['accept', 'decline', 'handed_over', 'returned']) }).parse(await c.req.json());
    const [own] = await db.select().from(s.bookings).where(and(eq(s.bookings.id, id), eq(s.bookings.businessId, b.id)));
    if (!own) return fail(404, 'We could not find that booking');
    if (action === 'decline') { const r = await refundBooking(deps, id, 'declined'); await tellCustomer(deps, own.orderId, `${b.name} could not take your booking`, `We sent ${money(r.cents)} back to your card. Find another business: ${config.url}/rentals`); return c.json({ status: 'declined' }); }
    const step = { accept: ['requested', 'accepted'], handed_over: ['accepted', 'out'], returned: ['out', 'returned'] } as const;
    const [from, to] = step[action];
    if (action !== 'accept') {
      const leg = action === 'handed_over' ? 'out' : 'back', trips = (await runsFor(db, [id])).filter((t) => t.run.leg === leg);
      if (trips.some((t) => ['taken', 'loaded', 'arrived'].includes(t.run.status))) fail(409, `${trips[0].driver?.name.split(' ')[0] ?? 'Your driver'} is on this one, and marks it when it’s done.`);
      await db.update(s.runs).set({ status: 'cancelled' }).where(and(eq(s.runs.bookingId, id), eq(s.runs.leg, leg), eq(s.runs.status, 'open')));
    }
    const [row] = await db.update(s.bookings).set({ status: to, ...(to === 'returned' ? { returnedAt: new Date().toISOString() } : {}) }).where(and(eq(s.bookings.id, id), eq(s.bookings.status, from))).returning();
    if (!row) fail(409, 'This booking has already moved on. Refresh to see where it stands.');
    if (action === 'accept') await tellCustomer(deps, own.orderId, `${b.name} accepted your booking`, `You are all set.\n\n${config.url}/orders/${own.orderId}`);
    return c.json({ status: to });
  });
  app.post('/business/membership', async (c) => {
    const u = me(c), b = await mine(u), { tier } = z.object({ tier: z.enum(tierIds) }).parse(await c.req.json());
    if (tier === b.tier) fail(409, `You are already on ${TIERS[tier].name}`);
    if (deps.payments && !config.checkoutOpen && !config.testPayments) fail(503, 'Paid plans open when online checkout opens');
    if (!deps.payments) { if (!config.testPayments) fail(503, 'Memberships open when payments are switched on'); await db.update(s.businesses).set({ tier }).where(eq(s.businesses.id, b.id)); return c.json({ url: null }); }
    if (b.stripeSubscriptionId) { if (tier === 'listed') return c.json({ url: await deps.payments.billingPortal(u.stripeCustomerId ?? fail(409, 'We could not find your billing account')) }); await deps.payments.changeTier({ subscriptionId: b.stripeSubscriptionId, tier }); return c.json({ url: null }); }
    return c.json({ url: await deps.payments.subscribe({ businessId: b.id, tier, email: u.email, customerId: u.stripeCustomerId }) });
  });
  app.post('/business/payouts', async (c) => {
    const u = me(c), b = await mine(u);
    if (!deps.payments) return fail(503, config.testPayments ? 'Payout setup opens once Stripe is connected. Test bookings work without it.' : 'Payout setup opens when payments are switched on');
    const r = await deps.payments.onboard({ accountId: b.stripeAccountId, owner: { businessId: b.id }, back: '/business/dashboard', name: b.name, email: u.email });
    if (r.accountId !== b.stripeAccountId) await db.update(s.businesses).set({ stripeAccountId: r.accountId }).where(eq(s.businesses.id, b.id));
    return c.json({ url: r.url });
  });

  driverRoutes(app, deps);
  liveRoutes(app, deps);
  intakeRoutes(app, deps);

  /* ---------- Venue 44 staff ---------- */
  app.get('/admin', async (c) => {
    admin(c);
    const rides = sql<boolean>`exists (select 1 from items i where i.business_id = businesses.id and i.active and i.category = 'Bounce houses')`;
    const queue = await db.select({ b: s.businesses, email: s.users.email, rides }).from(s.businesses).leftJoin(s.users, eq(s.users.id, s.businesses.ownerId)).where(or(eq(s.businesses.status, 'review'), and(eq(s.businesses.status, 'live'), or(and(isNotNull(s.businesses.insuranceDocId), eq(s.businesses.insuranceVerified, false)), and(eq(s.businesses.ridesVerified, false), rides))))).orderBy(asc(s.businesses.createdAt)).limit(100);
    const checks = queue.length ? await db.select().from(s.businessChecks).where(inArray(s.businessChecks.businessId, queue.map((q) => q.b.id))) : [];
    const open = await db.select().from(s.reports).where(eq(s.reports.status, 'open')).orderBy(asc(s.reports.createdAt)).limit(100);
    const jobs = await db.select({ j: s.printJobs, number: s.orders.number, address: s.orders.address, zip: s.orders.zip, email: s.users.email }).from(s.printJobs).innerJoin(s.orders, eq(s.orders.id, s.printJobs.orderId)).leftJoin(s.users, eq(s.users.id, s.orders.userId)).where(inArray(s.printJobs.status, ['file_check', 'designing', 'proof', 'printing'])).orderBy(asc(s.printJobs.createdAt)).limit(100);
    const [n] = await db.select({ live: sql<number>`count(*) filter (where status = 'live' and not is_sample)::int`, waitlist: sql<number>`count(*) filter (where status = 'waitlist')::int`, paid: sql<number>`count(*) filter (where tier <> 'listed' and not is_sample)::int` }).from(s.businesses);
    const [m] = await db.select({ orders: sql<number>`count(*)::int`, cents: sql<number>`coalesce(sum(total_cents), 0)::int` }).from(s.orders).where(and(eq(s.orders.status, 'paid'), eq(s.orders.isTest, false)));
    const catalog = await db.select().from(s.printProducts).orderBy(asc(s.printProducts.sort));
    return c.json({ counts: { ...n, ...m }, businesses: queue.map((q) => ({ id: q.b.id, slug: q.b.slug, name: q.b.name, category: q.b.category, city: q.b.city, phone: q.b.phone, email: q.email, status: q.b.status, permitNo: q.b.permitNo, insuranceDoc: q.b.insuranceDocId ? `/api/files/${q.b.insuranceDocId}` : null, insuranceExpires: q.b.insuranceExpires, insuranceVerified: q.b.insuranceVerified, needsRides: q.rides && !q.b.ridesVerified, flags: checks.filter((k) => k.businessId === q.b.id && k.result === 'flag').map((k) => k.detail) })), reports: open, prints: jobs.map((x) => ({ ...x.j, number: x.number, address: `${x.address}, ${x.zip}`, email: x.email, artwork: x.j.artworkId ? `/api/files/${x.j.artworkId}` : null })), catalog });
  });
  app.post('/admin/businesses/:id', async (c) => {
    admin(c);
    const id = uuid(c.req.param('id')), { action } = z.object({ action: z.enum(['approve', 'suspend', 'verify_insurance', 'verify_rides']) }).parse(await c.req.json());
    const set = { approve: { status: 'live' as const, approvedAt: new Date().toISOString() }, suspend: { status: 'suspended' as const, approvedAt: null }, verify_insurance: { insuranceVerified: true }, verify_rides: { ridesVerified: true } }[action];
    const [row] = await db.update(s.businesses).set(set).where(eq(s.businesses.id, id)).returning();
    if (!row) return fail(404, 'We could not find that business');
    if (action === 'approve') await tellBusiness(deps, id, 'Your business is live on Venue 44', `Customers can find you now.\n\n${config.url}/b/${row.slug}`);
    return c.json({ ok: true });
  });
  app.post('/admin/reports/:id', async (c) => {
    admin(c);
    const { action } = z.object({ action: z.enum(['close', 'remove']) }).parse(await c.req.json());
    const [r] = await db.update(s.reports).set({ status: 'closed' }).where(and(eq(s.reports.id, uuid(c.req.param('id'))), eq(s.reports.status, 'open'))).returning();
    if (!r) return fail(404, 'That report is already closed');
    if (action === 'remove') {
      if (r.kind === 'review') await db.update(s.reviews).set({ hidden: true }).where(eq(s.reviews.id, r.targetId));
      if (r.kind === 'message') await db.delete(s.messages).where(eq(s.messages.id, r.targetId));
      if (r.kind === 'item') await db.update(s.items).set({ active: false }).where(eq(s.items.id, r.targetId));
      if (r.kind === 'business') await db.update(s.businesses).set({ status: 'suspended', approvedAt: null }).where(eq(s.businesses.id, r.targetId));
      // Crediting takes the lead out of this month's count, which hands the slot back.
      if (r.kind === 'lead') await db.update(s.leads).set({ status: 'credited' }).where(eq(s.leads.id, r.targetId));
    }
    return c.json({ ok: true });
  });
  app.post('/admin/prints/:id', async (c) => {
    admin(c);
    const b = z.object({ status: z.enum(['proof', 'printing', 'shipped']), proofId: z.uuid().optional(), tracking: text(120).default('') }).parse(await c.req.json());
    if (b.status === 'proof' && !b.proofId) fail(400, 'Attach the proof first');
    const [row] = await db.update(s.printJobs).set({ status: b.status, ...(b.proofId ? { proofId: b.proofId } : {}), ...(b.tracking ? { tracking: b.tracking } : {}) }).where(eq(s.printJobs.id, uuid(c.req.param('id')))).returning();
    if (!row) return fail(404, 'We could not find that print job');
    if (b.status === 'proof') await tellCustomer(deps, row.orderId, `Your ${row.name} proof is ready`, `Look it over and approve it, or ask for changes. Nothing prints until you approve.\n\n${config.url}/orders/${row.orderId}`);
    if (b.status === 'shipped') await tellCustomer(deps, row.orderId, `Your ${row.name} shipped`, `${b.tracking ? 'Tracking: ' + b.tracking + '\n\n' : ''}${config.url}/orders/${row.orderId}`);
    return c.json({ ok: true });
  });
  app.put('/admin/catalog/:id', async (c) => {
    admin(c);
    const b = z.object({ active: z.boolean(), options: z.array(z.object({ id: z.string().min(1), label: text(120, 1), priceCents: z.number().int().min(100, 'Every option needs a price'), sku: z.string().optional() })).min(1) }).parse(await c.req.json());
    const [row] = await db.update(s.printProducts).set(b).where(eq(s.printProducts.id, uuid(c.req.param('id')))).returning();
    return row ? c.json(row) : fail(404, 'We could not find that product');
  });
  return app;
}
