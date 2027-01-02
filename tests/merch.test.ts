import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../server/app';
import type { DB, Deps } from '../server/deps';
import { seedMerch } from '../server/merch';
import { printfulApi, type Printful } from '../server/printful';
import * as s from '../server/schema';
import { addDays, todayCentral } from '../src/shared/rules';

let db: DB, app: ReturnType<typeof createApp>, deps: Deps, mail: { to: string; subject: string; text: string }[] = [];
const sent: { estimate: any[]; orders: any[]; nonces: string[]; mockups: any[] } = { estimate: [], orders: [], nonces: [], mockups: [] };
const fake: Printful = {
  canDesign: true, canOrder: true,
  nonce: async (ext) => { sent.nonces.push(ext); return { nonce: 'n-' + ext, templateId: null, expiresAt: 1 }; },
  variants: async () => [{ id: 4012, label: 'Black, M', color: 'Black', size: 'M', costCents: 1150, inStock: true, image: 'https://files.cdn.printful.com/b.jpg' }, { id: 4013, label: 'Black, L', color: 'Black', size: 'L', costCents: 1150, inStock: true, image: '' }, { id: 9, label: 'Pink, S', color: 'Pink', size: 'S', costCents: 1150, inStock: false, image: '' }],
  estimate: async (o) => { sent.estimate.push(o); return { costCents: 11_500, shippingCents: 900, taxCents: 1000, totalCents: 13_400 }; },
  draftOrder: async (o) => { sent.orders.push(o); return { id: '98765' }; },
  mockups: async (o) => { sent.mockups.push(o); return ['https://printful.test/m1.jpg']; },
};
async function call(path: string, o: { as?: string; method?: string; body?: unknown } = {}) {
  const r = await app.request('/api' + path, { method: o.method ?? (o.body ? 'POST' : 'GET'), headers: { 'x-venue44': 'native', 'x-forwarded-for': String(Math.random()), ...(o.as ? { authorization: `Bearer ${o.as}` } : {}), ...(o.body ? { 'content-type': 'application/json' } : {}) }, body: o.body ? JSON.stringify(o.body) : undefined });
  return { status: r.status, json: await r.json() as any };
}
async function signIn(email: string) {
  const code = (await call('/auth/code', { body: { email } })).json.code;
  return (await call('/auth/verify', { body: { email, code, name: 'Tess Host' } })).json.token as string;
}
const ask = (extra: object = {}) => ({ lines: [{ variantId: 4012, quantity: 20 }, { variantId: 4013, quantity: 15 }], address: '123 Main Street', zip: '75034', needBy: null, note: 'Gold on black', rights: true, ...extra });

let host: string, staff: string, other: string;
beforeAll(async () => {
  const pg = drizzle(new PGlite(), { schema: s });
  await migrate(pg, { migrationsFolder: 'server/migrations' });
  db = pg as unknown as DB;
  await seedMerch(db, true); await seedMerch(db, true);
  deps = { db, mail: async (to, subject, text) => { mail.push({ to, subject, text }); }, payments: null, printful: fake, lookupPermit: async () => ({ found: false, active: false, name: '' }), config: { url: 'https://venue44.test', testPayments: true, showCodes: true, secureCookies: true, adminEmails: ['staff@venue44.test'], reviewLogin: null, jobSecret: 'job', insuranceUrl: '' } };
  app = createApp(deps);
  host = await signIn('host@x.test'); other = await signIn('other@x.test'); staff = await signIn('boss@x.test');
  await db.update(s.users).set({ admin: true }).where(eq(s.users.email, 'boss@x.test'));
});
beforeEach(() => { mail = []; sent.estimate = []; sent.orders = []; sent.nonces = []; sent.mockups = []; deps.printful = fake; });

describe('merch', () => {
  it('lists the seeded products once, with sizes from Printful', async () => {
    const m = await call('/merch');
    expect(m.json.products.map((p: any) => p.slug)).toEqual(['tee', 'crewneck', 'hoodie', 'hat', 'tote', 'mug', 'stickers']);
    expect(m.json.designer).toBe(true);
    const p = await call('/merch/products/tee');
    expect(p.json.sizes).toEqual(['M', 'L']);
    expect(p.json.colors).toEqual([{ name: 'Black', image: 'https://files.cdn.printful.com/b.jpg' }]);
  });
  it('takes a host from design to quote request, and keeps other people out', async () => {
    expect((await call('/merch/designs', { body: { slug: 'tee' } })).status).toBe(401);
    const id = (await call('/merch/designs', { as: host, body: { slug: 'tee' } })).json.id;
    expect((await call(`/merch/designs/${id}`, { as: other })).status).toBe(404);
    expect((await call(`/merch/designs/${id}/nonce`, { as: other, body: {} })).status).toBe(404);
    const n = await call(`/merch/designs/${id}/nonce`, { as: host, body: {} });
    expect(n.json).toMatchObject({ nonce: `n-v44-${id}`, externalProductId: `v44-${id}`, initProduct: { productId: 71, technique: 'DTG' } });
    expect((await call(`/merch/designs/${id}/request`, { as: host, body: ask() })).json.error).toMatch(/Save/);
    expect((await call(`/merch/designs/${id}/saved`, { as: host, body: { templateId: 555 } })).status).toBe(200);
    expect((await call(`/merch/designs/${id}/nonce`, { as: host, body: {} })).json.initProduct).toBeNull();
    expect((await call(`/merch/designs/${id}/request`, { as: host, body: ask({ rights: false }) })).status).toBe(400);
    expect((await call(`/merch/designs/${id}/request`, { as: host, body: ask({ lines: [{ variantId: 9, quantity: 2 }] }) })).json.error).toMatch(/isn’t available/);
    expect((await call(`/merch/designs/${id}/request`, { as: host, body: ask({ needBy: addDays(todayCentral(), 3) }) })).json.error).toMatch(/14 days/);
    const r = await call(`/merch/designs/${id}/request`, { as: host, body: ask() });
    expect(r.json.quotedCents).toBe(35 * 2800);
    expect(mail.map((m) => m.to).sort()).toEqual(['host@x.test', 'staff@venue44.test']);
    expect(mail.find((m) => m.to === 'host@x.test')!.text).toMatch(/Nothing is made until you say yes/);
    expect((await call(`/merch/designs/${id}/request`, { as: host, body: ask() })).status).toBe(409);
    expect((await call(`/merch/designs/${id}/nonce`, { as: host, body: {} })).status).toBe(409);
  });
  it('lets staff check Printful’s cost and send one draft, never two', async () => {
    const id = (await call('/merch/designs', { as: host, body: { slug: 'tee' } })).json.id;
    await call(`/merch/designs/${id}/saved`, { as: host, body: { templateId: 777 } });
    await call(`/merch/designs/${id}/request`, { as: host, body: ask() });
    expect((await call(`/admin/merch/${id}`, { as: host, body: { action: 'send' } })).status).toBe(403);
    const e = await call(`/admin/merch/${id}`, { as: staff, body: { action: 'estimate' } });
    expect(e.json).toMatchObject({ totalCents: 13_400, marginCents: 98_000 - 11_500 });
    expect(sent.estimate[0].items).toEqual([{ variant_id: 4012, product_template_id: 777, quantity: 20 }, { variant_id: 4013, product_template_id: 777, quantity: 15 }]);
    expect(sent.estimate[0].recipient).toMatchObject({ city: 'Frisco', state_code: 'TX', country_code: 'US', zip: '75034' });
    expect((await call(`/admin/merch/${id}`, { as: staff, body: { action: 'mockup' } })).json.mockups).toEqual(['https://printful.test/m1.jpg']);
    expect(sent.mockups[0]).toEqual({ productId: 71, templateId: 777, variantIds: [4012, 4013] });
    const [a, b] = await Promise.all([call(`/admin/merch/${id}`, { as: staff, body: { action: 'send' } }), call(`/admin/merch/${id}`, { as: staff, body: { action: 'send' } })]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(sent.orders).toHaveLength(1);
    expect(sent.orders[0].externalId).toBe(id.replace(/-/g, ''));
    expect(sent.orders[0].externalId.length).toBeLessThanOrEqual(32);
    const list = (await call('/admin/merch', { as: staff })).json;
    expect(list.designs.find((d: any) => d.id === id)).toMatchObject({ status: 'sent', printfulOrderId: '98765', mockups: ['https://printful.test/m1.jpg'] });
  });
  it('puts a design back in the queue when Printful refuses the order', async () => {
    const id = (await call('/merch/designs', { as: host, body: { slug: 'hoodie' } })).json.id;
    await call(`/merch/designs/${id}/saved`, { as: host, body: { templateId: 8 } });
    await call(`/merch/designs/${id}/request`, { as: host, body: ask() });
    deps.printful = { ...fake, draftOrder: async () => { throw new Error('Printful 400: bad address'); } };
    expect((await call(`/admin/merch/${id}`, { as: staff, body: { action: 'send' } })).json.error).toMatch(/bad address/);
    const [row] = await db.select().from(s.merchDesigns).where(eq(s.merchDesigns.id, id));
    expect(row.status).toBe('requested');
  });
  it('says so plainly when the designer is not switched on', async () => {
    deps.printful = { ...fake, canDesign: false, canOrder: false };
    const id = (await call('/merch/designs', { as: host, body: { slug: 'mug' } })).json.id;
    expect((await call(`/merch/designs/${id}/nonce`, { as: host, body: {} })).json.error).toMatch(/isn’t switched on/);
    expect((await call('/merch')).json.designer).toBe(false);
  });
  it('only sells products staff switched on', async () => {
    const [mug] = await db.select().from(s.merchProducts).where(eq(s.merchProducts.slug, 'mug'));
    expect((await call(`/admin/merch/products/${mug.id}`, { as: staff, method: 'PUT', body: { priceCents: 2000, active: false } })).status).toBe(200);
    expect((await call('/merch/products/mug')).status).toBe(404);
    expect((await call('/merch/designs', { as: host, body: { slug: 'mug' } })).status).toBe(404);
  });
});

describe('the Printful client', () => {
  it('sends drafts without confirm, with the store header, and reads the catalog without a token', async () => {
    const seen: { url: string; init: any }[] = [];
    const f = (async (url: string, init: any) => { seen.push({ url, init }); const body = url.includes('/products/') ? { result: { variants: [{ id: 1, color: 'Black', size: 'M', price: '11.50', in_stock: true }] } } : url.includes('estimate') ? { result: { costs: { subtotal: '10.00', shipping: '4.50', tax: '0.80', vat: 0, total: '15.30' } } } : { result: { id: 42, nonce: 'abc', template_id: null, expires_at: 9 } }; return new Response(JSON.stringify(body), { status: 200 }); }) as unknown as typeof fetch;
    const p = printfulApi({ storeToken: 'store', designToken: 'edm', storeId: '123', fetch: f });
    expect((await p.variants(71))[0]).toEqual({ id: 1, label: 'Black, M', color: 'Black', size: 'M', costCents: 1150, inStock: true, image: '' });
    expect(seen[0].init.headers.authorization).toBeUndefined();
    await p.variants(71); expect(seen).toHaveLength(1);
    expect(await p.estimate({ recipient: {} as any, items: [] })).toEqual({ costCents: 1000, shippingCents: 450, taxCents: 80, totalCents: 1530 });
    await p.draftOrder({ externalId: 'x', recipient: {} as any, items: [] });
    const order = seen.at(-1)!;
    expect(order.url).toBe('https://api.printful.com/orders');
    expect(order.init.headers).toMatchObject({ authorization: 'Bearer store', 'x-pf-store-id': '123' });
    await p.nonce('v44-1');
    expect(seen.at(-1)!.init.headers.authorization).toBe('Bearer edm');
    expect(JSON.parse(seen.at(-1)!.init.body)).toEqual({ external_product_id: 'v44-1' });
    expect(printfulApi({ storeToken: '', designToken: '' }).canDesign).toBe(false);
  });
  it('waits for Printful’s mockups', async () => {
    let polls = 0;
    const f = (async (url: string) => new Response(JSON.stringify({ result: url.includes('create-task') ? { task_key: 'k 1', status: 'pending' } : ++polls < 2 ? { status: 'pending' } : { status: 'completed', mockups: [{ mockup_url: 'https://cdn.test/a.jpg' }, { mockup_url: 'javascript:x' }] } }), { status: 200 })) as unknown as typeof fetch;
    expect(await printfulApi({ storeToken: 's', designToken: '', fetch: f, wait: 1 }).mockups({ productId: 71, templateId: 5, variantIds: [1] })).toEqual(['https://cdn.test/a.jpg']);
    expect(polls).toBe(2);
  });
});
