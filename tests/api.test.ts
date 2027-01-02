import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../server/app';
import type { DB, Deps, PaymentEvent, Payments } from '../server/deps';
import { runJobs } from '../server/orders';
import * as s from '../server/schema';
import { seedDemo, seedPrint, seedRuns } from '../server/seed';
import { addDays, todayCentral } from '../src/shared/rules';

let db: DB, app: ReturnType<typeof createApp>, deps: Deps, mail: { to: string; subject: string }[] = [];
const calls: { refund: any[]; transfer: any[] } = { refund: [], transfer: [] };
let nextEvent: PaymentEvent | null = null;
const fakePay: Payments = {
  checkout: async (o) => ({ id: 'cs_' + o.orderId, url: 'https://pay.test/' + o.orderId }), subscribe: async () => 'https://pay.test/sub', changeTier: async () => {}, billingPortal: async () => 'https://pay.test/portal',
  onboard: async () => ({ accountId: 'acct_1', url: 'https://pay.test/on' }), accountReady: async () => true, refund: async (o) => { calls.refund.push(o); return 're_1'; }, transfer: async (o) => { calls.transfer.push(o); return 'tr_1'; },
  readWebhook: async (_r, sig) => { if (sig !== 'good') throw new Error('bad'); return nextEvent; },
};
const date = addDays(todayCentral(), 30);

async function call(path: string, o: { as?: string; method?: string; body?: unknown; raw?: BodyInit; headers?: Record<string, string> } = {}) {
  const r = await app.request('/api' + path, { method: o.method ?? (o.body || o.raw ? 'POST' : 'GET'), headers: { 'x-venue44': 'native', 'x-forwarded-for': String(Math.random()), ...(o.as ? { authorization: `Bearer ${o.as}` } : {}), ...(o.body ? { 'content-type': 'application/json' } : {}), ...o.headers }, body: o.raw ?? (o.body ? JSON.stringify(o.body) : undefined) });
  const t = await r.text();
  let json: any; try { json = JSON.parse(t); } catch { json = t; }
  return { status: r.status, json, headers: r.headers };
}
async function signIn(email: string, name = 'Test Person') {
  const c = await call('/auth/code', { body: { email } });
  const code = c.json.code;
  return (await call('/auth/verify', { body: { email, code, name } })).json.token as string;
}
const biz = async (slug: string) => (await db.select().from(s.businesses).where(eq(s.businesses.slug, slug)))[0];
const own = async (slug: string, token: string) => { const u = (await call('/me', { as: token })).json.user; await db.update(s.businesses).set({ ownerId: u.id }).where(eq(s.businesses.slug, slug)); };
const window = { date, time: '15:00', endDate: date, endTime: '22:00' };
const cart = (itemId: string, quantity: number, how: Record<string, string> = {}) => ({ window, rentals: [{ itemId, quantity }], how, prints: [] });
const extra = { address: '123 Main Street', zip: '75034', phone: '4695550144', eventId: null };

beforeAll(async () => {
  const pg = drizzle(new PGlite(), { schema: s });
  await migrate(pg, { migrationsFolder: 'server/migrations' });
  db = pg as unknown as DB;
  await seedPrint(db, true); await seedDemo(db);
  deps = { db, mail: async (to, subject) => { mail.push({ to, subject }); }, payments: null, lookupPermit: async (id) => (id === '11111111111' ? { found: true, active: true, name: 'BLUE OAK LLC' } : { found: false, active: false, name: '' }), config: { url: 'https://venue44.test', testPayments: true, checkoutOpen: true, showCodes: true, secureCookies: true, adminEmails: ['staff@venue44.test'], reviewLogin: { email: 'review@venue44.test', code: '440044' }, jobSecret: 'job', insuranceUrl: '' } };
  app = createApp(deps);
});
beforeEach(() => { mail = []; calls.refund = []; calls.transfer = []; deps.payments = null; deps.config.testPayments = true; deps.config.checkoutOpen = true; });

describe('sign-in', () => {
  it('signs in with a code once, and only from Venue 44', async () => {
    const c = await call('/auth/code', { body: { email: 'A@x.test' } });
    expect((await call('/auth/verify', { body: { email: 'a@x.test', code: c.json.code === '000000' ? '111111' : '000000' } })).status).toBe(400);
    expect((await call('/auth/verify', { body: { email: 'a@x.test', code: c.json.code } })).json.token).toHaveLength(64);
    expect((await call('/auth/verify', { body: { email: 'a@x.test', code: c.json.code } })).status).toBe(400);
    const r = await app.request('/api/auth/code', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"email":"a@x.test"}' });
    expect(r.status).toBe(403);
  });
  it('locks a code after five wrong tries', async () => {
    const c = (await call('/auth/code', { body: { email: 'lock@x.test' } })).json.code;
    for (let i = 0; i < 5; i++) await call('/auth/verify', { body: { email: 'lock@x.test', code: c === '123456' ? '654321' : '123456' } });
    expect((await call('/auth/verify', { body: { email: 'lock@x.test', code: c } })).status).toBe(400);
  });
  it('never shows a staff code on screen, and lets the reviewer in', async () => {
    expect((await call('/auth/code', { body: { email: 'staff@venue44.test' } })).json.code).toBeUndefined();
    expect(mail[0].to).toBe('staff@venue44.test');
    expect((await call('/auth/verify', { body: { email: 'review@venue44.test', code: '440044' } })).status).toBe(200);
  });
  it('uses an httpOnly cookie on the web', async () => {
    const c = (await call('/auth/code', { body: { email: 'web@x.test' } })).json.code;
    const r = await call('/auth/verify', { body: { email: 'web@x.test', code: c }, headers: { 'x-venue44': 'web' } });
    expect(r.json.token).toBeUndefined();
    expect(r.headers.get('set-cookie')).toMatch(/HttpOnly.*Secure.*SameSite=Lax/i);
  });
});

describe('finding businesses', () => {
  it('puts Premium first and filters by category, distance, size and words', async () => {
    const all = (await call('/businesses?zip=75034')).json.businesses;
    expect(all[0].featured).toBe(true);
    expect(all.find((b: any) => b.slug === 'garden-court')).toMatchObject({ rating: 5, reviews: 2 });
    expect((await call('/businesses?category=photo')).json.businesses.every((b: any) => b.category === 'photo')).toBe(true);
    expect((await call('/businesses?category=spaces&guests=150')).json.businesses.map((b: any) => b.slug)).toEqual(['garden-court']);
    expect((await call('/businesses?q=brisket')).json.businesses.map((b: any) => b.slug)).toEqual(['second-table-barbecue']);
    expect((await call('/businesses?q=folding')).json.businesses.map((b: any) => b.slug)).toEqual(['elm-lane-rentals']);
    expect((await call('/businesses?zip=75034&within=3')).json.businesses.length).toBeLessThan(all.length);
  });
  it('keeps private details out of the public profile', async () => {
    const r = await call('/businesses/garden-court');
    expect(r.json.said).toHaveLength(2);
    expect(Object.keys(r.json)).not.toEqual(expect.arrayContaining(['permitNo']));
    expect(JSON.stringify(r.json)).not.toMatch(/permitNo|stripe|ownerId|"phone"|insuranceDoc/);
  });
});

describe('quote requests', () => {
  it('only reaches businesses that fit, and shows why the others do not', async () => {
    const t = await signIn('cust@x.test', 'Casey Long'), o = await signIn('loft@x.test', 'Loft Owner');
    await own('rail-district-loft', o);
    const a = await biz('garden-court'), b = await biz('rail-district-loft');
    const ask = { category: 'spaces', date, guests: 60, zip: '75034', budgetCents: 200000, businessIds: [a.id, b.id] };
    const checks = (await call('/requests/check', { body: ask })).json.results;
    expect(checks.find((x: any) => x.businessId === a.id)).toMatchObject({ ok: false });
    const made = await call('/requests', { as: t, body: { ...ask, eventId: null, details: 'A birthday dinner with music' } });
    expect(made.json).toMatchObject({ sent: 1, held: 1 });
    expect(mail.map((m) => m.to)).toEqual(['loft@x.test']);
    const leads = (await call('/business/leads', { as: o })).json.leads;
    expect(leads).toHaveLength(1);
    expect(leads[0].customer).toBe('Casey');
    const id = leads[0].id;
    expect(JSON.stringify((await call(`/leads/${id}`, { as: o })).json)).not.toMatch(/cust@x\.test|Long/);
    expect((await call(`/leads/${id}`, { as: await signIn('nosy@x.test') })).status).toBe(404);
    expect((await call(`/leads/${id}/decide`, { as: t, body: { decision: 'accept' } })).status).toBe(409);
    await call(`/leads/${id}/quote`, { as: o, body: { cents: 165000, note: 'Includes chairs' } });
    expect((await call(`/leads/${id}/decide`, { as: o, body: { decision: 'accept' } })).status).toBe(403);
    expect((await call(`/leads/${id}/decide`, { as: t, body: { decision: 'accept' } })).status).toBe(200);
    expect((await call(`/leads/${id}`, { as: o })).json.customer.email).toBe('cust@x.test');
    expect((await call('/reviews', { as: t, body: { leadId: id, rating: 5, body: 'Too early to say this' } })).status).toBe(403);
  });
  it('gives Premium an hour head start and stops Listed at three a month', async () => {
    const t = await signIn('many@x.test'), still = await biz('stillwell-photography'), gold = await biz('golden-hour-photo');
    const o = await signIn('still@x.test'); await own('stillwell-photography', o);
    const ask = (ids: string[]) => call('/requests', { as: t, body: { eventId: null, category: 'photo', details: 'Two hours of photos please', date, guests: 30, zip: '75034', budgetCents: 500000, businessIds: ids } });
    await ask([still.id, gold.id]);
    expect((await call('/business/leads', { as: o })).json.leads).toHaveLength(0);
    await ask([still.id]); await ask([still.id]);
    expect((await call('/business/leads', { as: o })).json.leads).toHaveLength(2);
    expect((await ask([still.id])).status).toBe(409);
  });
});

describe('business sign-up', () => {
  const base = { name: 'Blue Oak Tents', category: 'rentals', zip: '75034', about: 'Frame tents from 10 by 10 up to 40 by 60, with sides and lights.', phone: '(469) 555-0101', permitNo: '11111111111' };
  it('goes live, to review, or to the waiting list on its own', async () => {
    const a = await signIn('a1@x.test'), b = await signIn('b1@x.test'), c = await signIn('c1@x.test'), d = await signIn('d1@x.test');
    expect((await call('/business', { as: a, body: base })).json.status).toBe('live');
    expect((await call('/business', { as: a, body: base })).status).toBe(409);
    expect((await call('/business', { as: b, body: base })).json.status).toBe('review');
    expect((await call('/business', { as: c, body: { ...base, name: 'Far Away Tents', zip: '76401', permitNo: '' } })).json.status ?? 'outside').not.toBe('live');
    expect((await call('/business', { as: d, body: { ...base, name: 'Mystery Food', category: 'food', permitNo: '' } })).json.status).toBe('review');
    expect((await call('/businesses/mystery-food')).status).toBe(404);
  });
  it('enforces plan limits and keeps photos to your own uploads', async () => {
    const t = await signIn('cap@x.test');
    await call('/business', { as: t, body: { ...base, name: 'Cap Rentals', permitNo: '' } });
    const item = { name: 'Chair', category: 'Tables and chairs', priceCents: 300, unit: 'each', quantity: 10 };
    for (let i = 0; i < 10; i++) expect((await call('/business/items', { as: t, body: item })).status).toBe(201);
    expect((await call('/business/items', { as: t, body: item })).status).toBe(409);
    expect((await call('/business', { as: t, method: 'PUT', body: { ...base, name: 'Cap Rentals', permitNo: '', photos: ['https://evil.test/x.jpg'] } })).status).toBe(400);
  });
});

describe('bookings', () => {
  it('prices on the server, holds stock, and refunds a declined booking', async () => {
    const elm = await biz('elm-lane-rentals'), t = await signIn('rent@x.test'), o = await signIn('elm@x.test', 'Elm'); await own('elm-lane-rentals', o);
    const [chair] = (await call('/businesses/elm-lane-rentals')).json.items.filter((i: any) => i.name === 'White folding chair');
    const p = (await call('/cart/price', { body: cart(chair.id, 100) })).json;
    expect(p).toMatchObject({ itemsCents: 25000, deliveryCents: 6500, taxCents: 2599, totalCents: 34099, problems: [] });
    const made = await call('/orders', { as: t, body: { cart: cart(chair.id, 100), ...extra } });
    expect(made.status).toBe(201);
    expect((await call('/cart/price', { body: cart(chair.id, 100) })).json.problems[0]).toBe('Only 80 of White folding chair left for those dates');
    expect((await call('/orders', { as: t, body: { cart: cart(chair.id, 100), ...extra } })).status).toBe(409);
    const k = (await call('/business/bookings', { as: o })).json.bookings[0];
    expect(k).toMatchObject({ status: 'requested', address: '', phone: '', feeCents: 0 });
    expect(k.payoutCents).toBe(31500 - Math.round(34099 * 0.029) - 30);
    await call(`/business/bookings/${k.id}`, { as: o, body: { action: 'decline' } });
    expect((await call('/cart/price', { body: cart(chair.id, 180) })).json.problems).toEqual([]);
    expect((await call(`/orders/${made.json.orderId}`, { as: o })).status).toBe(404);
    expect(elm.tier).toBe('premium');
  });
  it('takes 15% from Listed and pays out a day after the return, once', async () => {
    deps.payments = fakePay; deps.config.testPayments = false;
    const t = await signIn('pay@x.test'), o = await signIn('velvet@x.test'); await own('velvet-row-furniture', o);
    const v = await biz('velvet-row-furniture');
    const item = (await call('/businesses/velvet-row-furniture')).json.items[0];
    expect((await call('/orders', { as: t, body: { cart: cart(item.id, 1, { [v.id]: 'pickup' }), ...extra } })).status).toBe(409);
    await call('/business/payouts', { as: o, body: {} }); await call('/business', { as: o });
    const made = await call('/orders', { as: t, body: { cart: cart(item.id, 1, { [v.id]: 'pickup' }), ...extra } });
    expect(made.json.url).toContain('pay.test');
    expect((await call('/business/bookings', { as: o })).json.bookings).toHaveLength(0);
    nextEvent = { type: 'order_paid', orderId: made.json.orderId, paymentIntentId: 'pi_1', chargeId: 'ch_1', totalCents: 15155 };
    const hook = (sig: string) => app.request('/api/webhooks/stripe', { method: 'POST', body: '{}', headers: { 'stripe-signature': sig } });
    expect((await hook('bad')).status).toBe(400);
    await hook('good'); await hook('good');
    expect(mail.filter((m) => m.to === 'velvet@x.test')).toHaveLength(1);
    const k = (await call('/business/bookings', { as: o })).json.bookings[0];
    expect(k).toMatchObject({ grossCents: item.priceCents, feeCents: Math.round(item.priceCents * 0.15), payoutCents: item.priceCents - Math.round(item.priceCents * 0.15) });
    for (const action of ['accept', 'handed_over', 'returned']) expect((await call(`/business/bookings/${k.id}`, { as: o, body: { action } })).status).toBe(200);
    await runJobs(deps); expect(calls.transfer).toHaveLength(0);
    await db.update(s.bookings).set({ returnedAt: new Date(Date.now() - 2 * 86_400_000).toISOString() }).where(eq(s.bookings.id, k.id));
    await runJobs(deps); await runJobs(deps);
    expect(calls.transfer).toEqual([expect.objectContaining({ cents: k.payoutCents, accountId: 'acct_1', chargeId: 'ch_1' })]);
  });
  it('refunds through the card when a business never answers', async () => {
    deps.payments = fakePay;
    const t = await signIn('late@x.test'), [b] = [await biz('slow-spin-booths')];
    await db.update(s.businesses).set({ payoutsReady: true }).where(eq(s.businesses.id, b.id));
    const item = (await call('/businesses/slow-spin-booths')).json.items[0];
    const made = await call('/orders', { as: t, body: { cart: cart(item.id, 1), ...extra } });
    nextEvent = { type: 'order_paid', orderId: made.json.orderId, paymentIntentId: 'pi_2', chargeId: 'ch_2', totalCents: 1 };
    await app.request('/api/webhooks/stripe', { method: 'POST', body: '{}', headers: { 'stripe-signature': 'good' } });
    await db.update(s.bookings).set({ confirmBy: new Date(Date.now() - 1000).toISOString() }).where(eq(s.bookings.orderId, made.json.orderId));
    await runJobs(deps);
    expect(calls.refund).toEqual([expect.objectContaining({ paymentIntentId: 'pi_2', cents: 30000 + Math.round(30000 * 0.0825) })]);
  });
  it('opens payout setup while checkout stays closed', async () => {
    deps.payments = fakePay; deps.config.testPayments = false; deps.config.checkoutOpen = false;
    const t = await signIn('closed@x.test'), o = await signIn('closedshop@x.test'); await own('elm-lane-rentals', o);
    expect((await call('/me', { as: t })).json.meta).toMatchObject({ paymentsOn: false, payoutsOn: true });
    expect((await call('/business/payouts', { as: o, body: {} })).json.url).toContain('pay.test');
    expect((await call('/orders', { as: t, body: { cart: { window: null, rentals: [], how: {}, prints: [{ slug: 'banners', optionId: '1', design: 'wild', brief: 'Bright and simple please' }] }, ...extra } })).status).toBe(503);
    expect((await call('/business/membership', { as: o, body: { tier: 'pro' } })).status).toBe(503);
    deps.config.checkoutOpen = true;
    expect((await call('/me', { as: t })).json.meta).toMatchObject({ paymentsOn: true, payoutsOn: true });
  });
  it('refuses to charge when payments are off', async () => {
    deps.config.testPayments = false;
    const t = await signIn('off@x.test');
    expect((await call('/orders', { as: t, body: { cart: { window: null, rentals: [], how: {}, prints: [{ slug: 'banners', optionId: '1', design: 'wild', brief: 'Bright and simple please' }] }, ...extra } })).status).toBe(503);
  });
});

describe('drivers', () => {
  const papers = { kind: 'solo', company: '', phone: '4695550133', zip: '75034', radiusMiles: 30, vehicle: 'van', crew: 1 };
  const photo = async (as: string) => { const f = new FormData(); f.set('file', new File([new Uint8Array([0xff, 0xd8, 0xff, 1])], 'a.jpg', { type: 'image/jpeg' })); f.set('private', '1'); return (await call('/files', { as, raw: f })).json; };
  it('carries one delivery from the shop to the photo, with one shared clock', async () => {
    const host = await signIn('nina@x.test', 'Nina Reyes'), shop = await signIn('elm@x.test', 'Pat Elm'), marcus = await signIn('marcus@x.test', 'Marcus Webb'), dee = await signIn('dee@x.test', 'Dee Cole'); await own('elm-lane-rentals', shop);
    const elm = await biz('elm-lane-rentals'), chair = (await call('/businesses/elm-lane-rentals')).json.items.find((i: any) => i.name.startsWith('White'));
    const order = (await call('/orders', { as: host, body: { cart: cart(chair.id, 40, { [elm.id]: 'delivery' }), ...extra } })).json;
    const k = (await call('/business/bookings', { as: shop })).json.bookings.find((b: any) => b.status === 'requested');
    const ask = { legs: ['out', 'back'], payCents: 4500, vehicle: 'van', crew: 1, note: 'Back gate' };
    expect((await call(`/business/bookings/${k.id}/runs`, { as: shop, body: ask })).status).toBe(409);
    await call(`/business/bookings/${k.id}`, { as: shop, body: { action: 'accept' } });
    expect((await call(`/business/bookings/${k.id}/runs`, { as: shop, body: { ...ask, payCents: 90000 } })).status).toBe(409);
    expect((await call(`/business/bookings/${k.id}/runs`, { as: shop, body: ask })).status).toBe(201);
    expect((await call(`/business/bookings/${k.id}/runs`, { as: shop, body: ask })).status).toBe(409);

    for (const [as, name] of [[marcus, 'Marcus Webb'], [dee, 'Dee Cole']]) expect((await call('/driver', { as, body: { ...papers, name } })).json.status).toBe('live');
    const open = (await call('/driver/runs', { as: marcus })).json.open.filter((r: any) => r.payCents === 4500);
    expect(open).toHaveLength(2);
    expect(JSON.stringify(open)).not.toContain('123 Main'); expect(JSON.stringify(open)).not.toContain('Back gate'); expect(JSON.stringify(open)).not.toContain('4695550144');
    const [out, back] = ['out', 'back'].map((l) => open.find((r: any) => r.leg === l));
    const both = await Promise.all([marcus, dee].map((as) => call(`/driver/runs/${out.id}/take`, { method: 'POST', as })));
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    const [win, lose] = both[0].status === 200 ? [marcus, dee] : [dee, marcus];
    expect((await call(`/driver/runs/${out.id}`, { as: lose })).status).toBe(404);
    expect((await call(`/driver/runs/${out.id}`, { as: win })).json.host).toMatchObject({ name: 'Nina', address: '123 Main Street' });
    expect((await call(`/business/bookings/${k.id}`, { as: shop, body: { action: 'handed_over' } })).status).toBe(409);

    expect((await call(`/driver/runs/${out.id}/step`, { as: win, body: { to: 'arrived' } })).status).toBe(409);
    await call(`/driver/runs/${out.id}/step`, { as: win, body: { to: 'loaded' } });
    await call(`/driver/runs/${out.id}/eta`, { as: win, body: { minutes: 15 } });
    const seen = (await call(`/arrivals/${k.id}`, { as: host })).json.runs.find((r: any) => r.leg === 'out');
    expect(Date.parse(seen.etaAt) - Date.parse(seen.arriveAt)).toBe(900_000);
    expect(seen.payCents).toBeUndefined();
    expect(mail.some((m) => m.to === 'nina@x.test' && m.subject.includes('15 minutes late'))).toBe(true);
    await call(`/driver/runs/${out.id}/step`, { as: win, body: { to: 'arrived' } });
    expect((await call(`/driver/runs/${out.id}/step`, { as: win, body: { to: 'done' } })).status).toBe(400);
    const pic = await photo(win);
    expect((await call(`/driver/runs/${out.id}/step`, { as: win, body: { to: 'done', photoId: pic.id } })).status).toBe(200);
    for (const [as, want] of [[host, 200], [shop, 200], [win, 200], [lose, 404]] as const) expect((await call(`/files/${pic.id}`, { as })).status).toBe(want);
    expect((await call(`/arrivals/${k.id}`, { as: host })).json.status).toBe('out');

    await call(`/driver/runs/${back.id}/take`, { method: 'POST', as: lose });
    for (const to of ['arrived', 'loaded', 'done']) expect((await call(`/driver/runs/${back.id}/step`, { as: lose, body: { to } })).status).toBe(200);
    const end = (await call('/business/bookings', { as: shop })).json.bookings.find((b: any) => b.id === k.id);
    expect(end).toMatchObject({ status: 'returned', driverCents: 9000 });
    expect((await call(`/orders/${order.orderId}`, { as: host })).json.bookings[0].arrival.status).toBe('done');
  });
  it('pays the shop less the driver, and the driver once', async () => {
    deps.payments = fakePay;
    const old = new Date(Date.now() - 2 * 86_400_000).toISOString();
    const [k] = await db.select().from(s.bookings).where(eq(s.bookings.driverCents, 9000));
    await db.update(s.orders).set({ isTest: false, stripeChargeId: 'ch_9' }).where(eq(s.orders.id, k.orderId));
    await db.update(s.businesses).set({ stripeAccountId: 'acct_shop' }).where(eq(s.businesses.id, k.businessId));
    await db.update(s.drivers).set({ stripeAccountId: 'acct_driver', payoutsReady: true });
    await db.update(s.runs).set({ doneAt: old }).where(eq(s.runs.bookingId, k.id)); await db.update(s.bookings).set({ returnedAt: old }).where(eq(s.bookings.id, k.id));
    await runJobs(deps); await runJobs(deps);
    expect(calls.transfer.map((t) => [t.accountId, t.cents]).sort()).toEqual([['acct_driver', 4500], ['acct_driver', 4500], ['acct_shop', k.payoutCents - 9000]]);
  });
  it('holds new drivers for a paper check once real payments are on', async () => {
    deps.config.testPayments = false;
    const t = await signIn('new@x.test'), d = (await call('/driver', { as: t, body: { ...papers, name: 'New Driver' } })).json;
    expect(d.status).toBe('review');
    expect((await call('/driver/runs', { as: t })).json.open).toEqual([]);
    const [a, b] = [await photo(t), await photo(t)];
    await call('/driver', { method: 'PUT', as: t, body: { ...papers, name: 'New Driver', licenseDocId: a.id, insuranceDocId: b.id, insuranceExpires: date } });
    const [row] = await db.select().from(s.drivers).where(eq(s.drivers.name, 'New Driver'));
    expect((await call(`/admin/drivers/${row.id}`, { as: t, body: { action: 'approve' } })).status).toBe(403);
    await call('/auth/code', { body: { email: 'staff@venue44.test' } });
    const { createHash } = await import('node:crypto'), token = 'a'.repeat(64); const [staff] = await db.insert(s.users).values({ email: 'boss@venue44.test', admin: true }).returning();
    await db.insert(s.sessions).values({ tokenHash: createHash('sha256').update(token).digest('hex'), userId: staff.id, expiresAt: new Date(Date.now() + 1e7).toISOString() });
    expect((await call(`/admin/drivers/${row.id}`, { as: token, body: { action: 'approve' } })).status).toBe(200);
    expect((await call('/driver', { as: t })).json.status).toBe('live');
  });
  it('keeps sample runs on the coming weekend, once', async () => {
    await seedRuns(db); await seedRuns(db);
    expect(await db.select().from(s.runs).where(eq(s.runs.status, 'open'))).toHaveLength(4);
  });
});

describe('events, files and accounts', () => {
  it('builds a checklist and ticks it off from a print order', async () => {
    const t = await signIn('plan@x.test');
    const e = (await call('/events', { as: t, body: { type: 'kids', title: 'Leo turns six', date, guests: 20, zip: '75035', budgetCents: 150000 } })).json;
    expect((await call(`/events/${e.id}`, { as: t })).json.checklist.length).toBeGreaterThan(8);
    expect((await call('/events', { as: t })).json.events[0]).toMatchObject({ done: 0, total: 13 });
    expect((await call(`/events/${e.id}`, { as: await signIn('other@x.test') })).status).toBe(404);
    await call('/orders', { as: t, body: { cart: { window: null, rentals: [], how: {}, prints: [{ slug: 'stickers', optionId: '1', design: 'wild', brief: 'Dinosaurs with party hats' }] }, ...extra, eventId: e.id } });
    expect((await call(`/events/${e.id}`, { as: t })).json.printed).toEqual([{ slug: 'stickers', status: 'designing' }]);
  });
  it('checks file contents and keeps private files private', async () => {
    const t = await signIn('file@x.test'), up = (bytes: number[], priv: boolean) => { const f = new FormData(); f.set('file', new File([new Uint8Array(bytes)], 'a.png', { type: 'image/png' })); if (priv) f.set('private', '1'); return call('/files', { as: t, raw: f }); };
    expect((await up([1, 2, 3, 4], false)).status).toBe(415);
    const pub = (await up([0x89, 0x50, 0x4e, 0x47, 1], false)).json, priv = (await up([0x25, 0x50, 0x44, 0x46, 1], true)).json;
    expect((await call(`/files/${pub.id}`)).status).toBe(200);
    expect((await call(`/files/${priv.id}`)).status).toBe(401);
    expect((await call(`/files/${priv.id}`, { as: await signIn('peek@x.test') })).status).toBe(404);
    expect((await call(`/files/${priv.id}`, { as: t })).status).toBe(200);
  });
  it('deletes an account unless something is still open', async () => {
    const t = await signIn('bye@x.test');
    await call('/business', { as: t, body: { name: 'Bye Rentals', category: 'rentals', zip: '75034', about: 'We rent tables and chairs for small parties at home.', phone: '4695550102' } });
    expect((await call('/me', { as: t, method: 'DELETE' })).status).toBe(200);
    expect((await call('/businesses/bye-rentals')).status).toBe(404);
    expect((await call('/me', { as: t })).json.user).toBeNull();
    expect((await call('/me', { as: await signIn('rent@x.test') })).json.user).not.toBeNull();
  });
  it('keeps staff pages for staff', async () => {
    expect((await call('/admin', { as: await signIn('plain@x.test') })).status).toBe(403);
    await call('/auth/code', { body: { email: 'staff@venue44.test' } });
    await db.insert(s.users).values({ email: 'staff@venue44.test', admin: true }).onConflictDoNothing();
  });
});

describe('plan with us', () => {
  const ask = { name: 'Dana Reyes', email: 'Dana@x.test', phone: '', eventType: 'birthday', date: addDays(todayCentral(), 40), guests: 30, zip: '75034', budgetCents: 150000, needs: ['spaces', 'food'], details: 'Backyard or a small room, afternoon.', consent: true };
  it('saves a request with no account, emails the person and staff, and staff can act on it', async () => {
    const r = await call('/intake', { body: ask });
    expect(r.status).toBe(201);
    expect(r.json.ref).toHaveLength(8);
    expect(mail.map((m) => m.to).sort()).toEqual(['dana@x.test', 'staff@venue44.test']);
    const [row] = await db.select().from(s.inquiries).where(eq(s.inquiries.email, 'dana@x.test'));
    expect(row.status).toBe('new');
    expect(row.consentAt).toBeTruthy();
    const customer = await signIn('someone@x.test');
    expect((await call('/admin/intake', { as: customer })).status).toBe(403);
    const { createHash } = await import('node:crypto'), staff = 'b'.repeat(64); const [boss] = await db.insert(s.users).values({ email: 'desk@venue44.test', admin: true }).returning();
    await db.insert(s.sessions).values({ tokenHash: createHash('sha256').update(staff).digest('hex'), userId: boss.id, expiresAt: new Date(Date.now() + 1e7).toISOString() });
    const list = await call('/admin/intake', { as: staff });
    expect(list.json.events.some((e: any) => e.id === row.id)).toBe(true);
    expect((await call(`/admin/intake/${row.id}`, { as: staff, body: { status: 'contacted', note: 'Called, sent two rooms' } })).status).toBe(200);
    expect((await db.select().from(s.inquiries).where(eq(s.inquiries.id, row.id)))[0].staffNote).toBe('Called, sent two rooms');
    expect((await call(`/admin/intake/${row.id}`, { as: staff, body: { status: 'delete' } })).status).toBe(200);
    expect(await db.select().from(s.inquiries).where(eq(s.inquiries.id, row.id))).toHaveLength(0);
  });
  it('needs consent and a North Texas ZIP, and quietly drops bots', async () => {
    expect((await call('/intake', { body: { ...ask, email: 'b@x.test', consent: false } })).status).toBe(400);
    expect((await call('/intake', { body: { ...ask, email: 'c@x.test', zip: '10001' } })).status).toBe(400);
    const before = (await db.select().from(s.inquiries)).length;
    expect((await call('/intake', { body: { ...ask, email: 'bot@x.test', website: 'http://spam.test' } })).status).toBe(201);
    expect((await db.select().from(s.inquiries)).length).toBe(before);
    expect(mail).toHaveLength(0);
  });
  it('cannot be sent from another site', async () => {
    const r = await app.request('/api/intake', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(ask) });
    expect(r.status).toBe(403);
  });
});

describe('sign-up receipts', () => {
  it('emails a new driver and staff when someone signs up to drive', async () => {
    const t = await signIn('receipt@x.test');
    mail = [];
    const r = await call('/driver', { as: t, body: { kind: 'solo', name: 'Receipt Driver', phone: '4695550188', zip: '75034', radiusMiles: 20, vehicle: 'van', crew: 1 } });
    expect(r.status).toBe(201);
    expect(mail.map((m) => m.to)).toContain('receipt@x.test');
    expect(mail.map((m) => m.to)).toContain('staff@venue44.test');
  });
});

describe('email allowance', () => {
  it('stops one address from asking for codes all day', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 9; i++) statuses.push((await call('/auth/code', { body: { email: 'greedy@x.test' }, headers: { 'x-forwarded-for': `10.0.${Math.floor(i / 4)}.${i}` } })).status);
    expect(statuses.filter((x) => x === 429).length).toBeGreaterThan(0);
  });
  it('still saves an event request when the email cannot be sent', async () => {
    const real = deps.mail; deps.mail = async () => { throw new Error('daily limit'); };
    try {
      const r = await call('/intake', { body: { name: 'No Mail', email: 'nomail@x.test', eventType: 'other', zip: '75034', consent: true } });
      expect(r.status).toBe(201);
      expect(await db.select().from(s.inquiries).where(eq(s.inquiries.email, 'nomail@x.test'))).toHaveLength(1);
    } finally { deps.mail = real; }
  });
});

describe('live driver map', () => {
  const papers = { kind: 'solo', company: '', phone: '4695550177', zip: '75034', radiusMiles: 30, vehicle: 'van', crew: 1 };
  const here = { lat: 33.15, lng: -96.82, accuracy: 12 };
  const positions = async (runId: string) => (await db.select().from(s.runPositions).where(eq(s.runPositions.runId, runId))).length;
  it('shares only with consent, only during the run, and only with the right people', async () => {
    const host = await signIn('lia@x.test', 'Lia Park'), shop = await signIn('oak@x.test', 'Sam Oak'), drv = await signIn('rae@x.test', 'Rae Long'), stranger = await signIn('who@x.test');
    await own('elm-lane-rentals', shop);
    const elm = await biz('elm-lane-rentals'), chair = (await call('/businesses/elm-lane-rentals')).json.items.find((i: any) => i.name.startsWith('White'));
    await call('/orders', { as: host, body: { cart: cart(chair.id, 20, { [elm.id]: 'delivery' }), ...extra, address: '500 Live Oak Drive' } });
    const k = (await call('/business/bookings', { as: shop })).json.bookings.find((b: any) => b.status === 'requested' && b.customer === 'Lia');
    await call(`/business/bookings/${k.id}`, { as: shop, body: { action: 'accept' } });
    expect((await call(`/business/bookings/${k.id}/runs`, { as: shop, body: { legs: ['out', 'back'], payCents: 4100, vehicle: 'van', crew: 1, note: '' } })).status).toBe(201);
    expect((await call('/driver', { as: drv, body: { ...papers, name: 'Rae Long' } })).json.status).toBe('live');
    const out = (await call('/driver/runs', { as: drv })).json.open.find((r: any) => r.payCents === 4100 && r.leg === 'out');
    expect((await call(`/driver/runs/${out.id}/take`, { method: 'POST', as: drv })).status).toBe(200);

    // A month away: far too early to share, and no yes yet.
    expect((await call(`/driver/runs/${out.id}/position`, { as: drv, body: here })).status).toBe(403);
    expect((await call('/driver/location/consent', { as: drv, body: { yes: true } })).json.consent).toBe(true);
    expect((await call(`/driver/runs/${out.id}/position`, { as: drv, body: here })).status).toBe(409);
    const soon = new Date(Date.now() + 100 * 60_000).toISOString();
    await db.update(s.runs).set({ etaAt: soon, arriveAt: soon }).where(eq(s.runs.id, out.id));
    expect((await call(`/driver/runs/${out.id}/position`, { as: drv, body: { ...here, accuracy: 4000 } })).status).toBe(202);
    expect((await call(`/driver/runs/${out.id}/position`, { as: drv, body: here })).status).toBe(201);
    expect((await call(`/driver/runs/${out.id}/position`, { as: drv, body: here })).status).toBe(202);
    expect(await positions(out.id)).toBe(1);

    // Driving to the shop: the shop sees them, the host does not, a stranger gets nothing.
    const byShop = (await call(`/live/${out.id}`, { as: shop })).json;
    expect(byShop).toMatchObject({ viewer: 'shop', visible: true, sharing: true, consent: false });
    expect(byShop.driver).toMatchObject({ lat: 33.15, lng: -96.82 }); expect(byShop.driver.trail).toHaveLength(1);
    expect(byShop.stops.map((p: any) => p.kind)).toEqual(['shop', 'host']);
    const early = (await call(`/live/${out.id}`, { as: host })).json;
    expect(early).toMatchObject({ viewer: 'host', visible: false, driver: null });
    expect(early.why).toContain('loaded');
    expect((await call(`/live/${out.id}`, { as: stranger })).status).toBe(404);
    expect((await call(`/live/${out.id}`, { as: drv })).json).toMatchObject({ viewer: 'driver', consent: true, canShare: true });

    // Loaded and on the way: now the host sees the dot, without the trail behind it.
    await call(`/driver/runs/${out.id}/step`, { as: drv, body: { to: 'loaded' } });
    const onWay = (await call(`/live/${out.id}`, { as: host })).json;
    expect(onWay).toMatchObject({ visible: true, sharing: true });
    expect(onWay.driver.trail).toEqual([]); expect(onWay.milesLeft).toBeGreaterThanOrEqual(0);
    expect(onWay.stops[0]).toMatchObject({ kind: 'shop', exact: false });

    // Pausing forgets what was shared.
    await call(`/driver/runs/${out.id}/position`, { as: drv, method: 'DELETE' });
    expect(await positions(out.id)).toBe(0);
    expect((await call(`/live/${out.id}`, { as: host })).json).toMatchObject({ visible: true, sharing: false, driver: null });

    // Finishing forgets it too.
    expect((await call(`/driver/runs/${out.id}/position`, { as: drv, body: here })).status).toBe(201);
    await call(`/driver/runs/${out.id}/step`, { as: drv, body: { to: 'arrived' } });
    const f = new FormData(); f.set('file', new File([new Uint8Array([0xff, 0xd8, 0xff, 1])], 'a.jpg', { type: 'image/jpeg' })); f.set('private', '1');
    const pic = (await call('/files', { as: drv, raw: f })).json;
    expect((await call(`/driver/runs/${out.id}/step`, { as: drv, body: { to: 'done', photoId: pic.id } })).status).toBe(200);
    expect(await positions(out.id)).toBe(0);
    expect((await call(`/live/${out.id}`, { as: shop })).json).toMatchObject({ visible: false, driver: null });
    expect((await call(`/driver/runs/${out.id}/position`, { as: drv, body: here })).status).toBe(409);

    // The pickup: the host sees the driver on the way to them. Saying no later stops it at once.
    const back = (await call('/driver/runs', { as: drv })).json.open.find((r: any) => r.payCents === 4100 && r.leg === 'back');
    await call(`/driver/runs/${back.id}/take`, { method: 'POST', as: drv });
    const sooner = new Date(Date.now() + 60 * 60_000).toISOString();
    await db.update(s.runs).set({ etaAt: sooner, arriveAt: sooner }).where(eq(s.runs.id, back.id));
    expect((await call(`/driver/runs/${back.id}/position`, { as: drv, body: here })).status).toBe(201);
    expect((await call(`/live/${back.id}`, { as: host })).json).toMatchObject({ visible: true, sharing: true });
    await call('/driver/location/consent', { as: drv, body: { yes: false } });
    expect(await positions(back.id)).toBe(0);
    expect((await call(`/driver/runs/${back.id}/position`, { as: drv, body: here })).status).toBe(403);

    // Nothing is kept past the limit, even on a run that is still open.
    await db.insert(s.runPositions).values({ runId: back.id, ...here, at: new Date(Date.now() - 13 * 3_600_000).toISOString() });
    expect((await runJobs(deps)).forgotten).toBeGreaterThanOrEqual(1);
    expect(await positions(back.id)).toBe(0);
  });
  it('places stops at street level when a lookup is on, and never shows a host the shop’s street', async () => {
    const shop = await signIn('oak@x.test'), host = await signIn('lia@x.test');
    const [r] = await db.select({ id: s.runs.id }).from(s.runs).innerJoin(s.bookings, eq(s.bookings.id, s.runs.bookingId)).innerJoin(s.orders, eq(s.orders.id, s.bookings.orderId)).where(eq(s.orders.address, '500 Live Oak Drive'));
    await db.update(s.businesses).set({ address: '9 Elm Lane' }).where(eq(s.businesses.slug, 'elm-lane-rentals'));
    const asked: string[] = [];
    deps.geocode = async (q) => { asked.push(q); return { lat: 33.13, lng: -96.81 }; };
    try {
      const a = (await call(`/live/${r.id}`, { as: shop })).json;
      expect(a.stops.every((p: any) => p.exact)).toBe(true);
      const b = (await call(`/live/${r.id}`, { as: host })).json;
      expect(b.stops.find((p: any) => p.kind === 'shop').exact).toBe(false);
      expect(b.stops.find((p: any) => p.kind === 'host')).toMatchObject({ exact: true, label: 'Your event' });
      const n = asked.length; await call(`/live/${r.id}`, { as: shop }); expect(asked.length).toBe(n);
      expect(asked.some((q) => q.includes('500 live oak drive'))).toBe(true);
    } finally { deps.geocode = undefined; }
  });
});
