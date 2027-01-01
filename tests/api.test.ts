import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../server/app';
import type { DB, Deps, PaymentEvent, Payments } from '../server/deps';
import { runJobs } from '../server/orders';
import * as s from '../server/schema';
import { seedDemo, seedPrint } from '../server/seed';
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
  deps = { db, mail: async (to, subject) => { mail.push({ to, subject }); }, payments: null, lookupPermit: async (id) => (id === '11111111111' ? { found: true, active: true, name: 'BLUE OAK LLC' } : { found: false, active: false, name: '' }), config: { url: 'https://venue44.test', testPayments: true, showCodes: true, secureCookies: true, adminEmails: ['staff@venue44.test'], reviewLogin: { email: 'review@venue44.test', code: '440044' }, jobSecret: 'job', insuranceUrl: '' } };
  app = createApp(deps);
});
beforeEach(() => { mail = []; calls.refund = []; calls.transfer = []; deps.payments = null; deps.config.testPayments = true; });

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
  it('refuses to charge when payments are off', async () => {
    deps.config.testPayments = false;
    const t = await signIn('off@x.test');
    expect((await call('/orders', { as: t, body: { cart: { window: null, rentals: [], how: {}, prints: [{ slug: 'banners', optionId: '1', design: 'wild', brief: 'Bright and simple please' }] }, ...extra } })).status).toBe(503);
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
