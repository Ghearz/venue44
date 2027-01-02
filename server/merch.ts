import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import type { Hono } from 'hono';
import { z } from 'zod';
import { bySize, MERCH, MERCH_LEAD_DAYS, MERCH_MAX_LINE, printfulOrderRef, printfulRef } from '../src/shared/merch';
import { addDays, money, prettyDate, todayCentral, zipCity } from '../src/shared/rules';
import { admin, me, type Env, type User } from './auth';
import type { DB, Deps } from './deps';
import { send } from './orders';
import type { Recipient } from './printful';
import * as s from './schema';
import { fail, limiter } from './util';

type Design = typeof s.merchDesigns.$inferSelect;
const uuid = (v: string) => (z.uuid().safeParse(v).success ? v : fail(404, 'We could not find that'));
const text = (max: number, min = 0, msg?: string) => z.string().trim().min(min, msg).max(max);

export async function seedMerch(db: DB, active: boolean) {
  await db.insert(s.merchProducts).values(MERCH.map((m, sort) => ({ slug: m.slug, name: m.name, blurb: m.blurb, printfulId: m.printfulId, technique: m.technique, priceCents: m.priceCents, active, sort }))).onConflictDoNothing();
}

const recipient = (d: Design, u: User): Recipient => ({ name: u.name || u.email, address1: d.address, city: zipCity(d.zip) ?? '', state_code: 'TX', country_code: 'US', zip: d.zip, email: u.email, ...(u.phone ? { phone: u.phone } : {}) });
const items = (d: Design) => d.lines.map((l) => ({ variant_id: l.variantId, product_template_id: d.templateId!, quantity: l.quantity }));
const count = (d: Pick<Design, 'lines'>) => d.lines.reduce((a, l) => a + l.quantity, 0);

/** Hosts design merch in Printful's designer, then ask for a quote. Staff check Printful's cost and send a draft order. */
export function merchRoutes(app: Hono<Env>, deps: Deps) {
  const { db, config } = deps, perUser = limiter(40, 60 * 60_000);
  const pf = () => deps.printful ?? null;
  const mine = async (c: { req: { param: (k: string) => string } }, u: User) => {
    const [row] = await db.select({ d: s.merchDesigns, p: s.merchProducts }).from(s.merchDesigns).innerJoin(s.merchProducts, eq(s.merchProducts.id, s.merchDesigns.productId)).where(and(eq(s.merchDesigns.id, uuid(c.req.param('id'))), eq(s.merchDesigns.userId, u.id)));
    return row ?? fail(404, 'We could not find that design');
  };
  const out = (d: Design, p: typeof s.merchProducts.$inferSelect) => ({ id: d.id, status: d.status, saved: d.templateId !== null, lines: d.lines, unitCents: d.unitCents, quotedCents: d.quotedCents, address: d.address, zip: d.zip, needBy: d.needBy, note: d.note, eventId: d.eventId, createdAt: d.createdAt, product: { slug: p.slug, name: p.name, priceCents: p.priceCents } });

  app.get('/merch', async (c) => {
    const products = await db.select().from(s.merchProducts).where(eq(s.merchProducts.active, true)).orderBy(asc(s.merchProducts.sort));
    const image = async (id: number) => { try { return ((await pf()?.variants(id)) ?? []).find((v) => v.inStock && v.image)?.image ?? ''; } catch { return ''; } };
    const images = await Promise.all(products.map((p) => image(p.printfulId)));
    return c.json({ products: products.map((p, i) => ({ slug: p.slug, name: p.name, blurb: p.blurb, priceCents: p.priceCents, technique: p.technique, image: images[i] })), designer: !!pf()?.canDesign });
  });
  app.get('/merch/products/:slug', async (c) => {
    const [p] = await db.select().from(s.merchProducts).where(and(eq(s.merchProducts.slug, c.req.param('slug')), eq(s.merchProducts.active, true)));
    if (!p) fail(404, 'We don’t make that right now');
    let variants: { color: string; size: string; image: string }[] = [];
    try { variants = ((await pf()?.variants(p.printfulId)) ?? []).filter((v) => v.inStock); } catch (e) { console.error('printful catalog', (e as Error).message); }
    const looks = new Map<string, string>();
    for (const v of variants) if (v.color && v.image && !looks.has(v.color)) looks.set(v.color, v.image);
    return c.json({ product: { slug: p.slug, name: p.name, blurb: p.blurb, priceCents: p.priceCents, technique: p.technique }, colors: [...looks].map(([name, image]) => ({ name, image })), sizes: [...new Set(variants.map((v) => v.size).filter(Boolean))].sort(bySize), designer: !!pf()?.canDesign });
  });

  app.get('/merch/designs', async (c) => {
    const u = me(c);
    const rows = await db.select({ d: s.merchDesigns, p: s.merchProducts }).from(s.merchDesigns).innerJoin(s.merchProducts, eq(s.merchProducts.id, s.merchDesigns.productId)).where(eq(s.merchDesigns.userId, u.id)).orderBy(desc(s.merchDesigns.createdAt)).limit(100);
    return c.json({ designs: rows.map((r) => out(r.d, r.p)) });
  });
  app.post('/merch/designs', async (c) => {
    const u = me(c);
    if (!perUser(u.id)) fail(429, 'That’s a lot of new designs. Try again in an hour.');
    const b = z.object({ slug: z.string().max(40), eventId: z.uuid().nullable().default(null) }).parse(await c.req.json());
    const [p] = await db.select().from(s.merchProducts).where(and(eq(s.merchProducts.slug, b.slug), eq(s.merchProducts.active, true)));
    if (!p) fail(404, 'We don’t make that right now');
    if (b.eventId) { const [e] = await db.select({ id: s.events.id }).from(s.events).where(and(eq(s.events.id, b.eventId), eq(s.events.userId, u.id))); if (!e) fail(404, 'We could not find that event'); }
    const [open] = await db.select({ n: sql<number>`count(*)::int` }).from(s.merchDesigns).where(and(eq(s.merchDesigns.userId, u.id), eq(s.merchDesigns.status, 'designing')));
    if (open.n >= 25) fail(409, 'You have 25 designs in progress. Finish or delete one first.');
    const [d] = await db.insert(s.merchDesigns).values({ userId: u.id, productId: p.id, eventId: b.eventId, unitCents: p.priceCents }).returning();
    return c.json({ id: d.id }, 201);
  });
  app.get('/merch/designs/:id', async (c) => {
    const u = me(c), { d, p } = await mine(c, u);
    let variants: { id: number; label: string }[] = [];
    try { variants = ((await pf()?.variants(p.printfulId)) ?? []).filter((v) => v.inStock).sort((a, b) => a.color.localeCompare(b.color) || bySize(a.size, b.size)).map(({ id, label }) => ({ id, label })); } catch (e) { console.error('printful catalog', (e as Error).message); }
    return c.json({ design: out(d, p), variants, designer: !!pf()?.canDesign, printfulProductId: p.printfulId, technique: p.technique, externalProductId: printfulRef(d.id) });
  });
  /** A one-time pass for Printful's designer. Made on the server so the token never reaches the browser. */
  app.post('/merch/designs/:id/nonce', async (c) => {
    const u = me(c), { d, p } = await mine(c, u), printful = pf();
    if (!printful?.canDesign) fail(503, 'The merch designer isn’t switched on yet. Ask for a quote and we’ll design it with you.');
    if (d.status !== 'designing') fail(409, 'This design is already with us. Start a new one to change it.');
    try {
      const n = await printful!.nonce(printfulRef(d.id));
      return c.json({ nonce: n.nonce, expiresAt: n.expiresAt, externalProductId: printfulRef(d.id), initProduct: d.templateId ? null : { productId: p.printfulId, technique: p.technique } });
    } catch (e) { console.error('printful nonce', (e as Error).message); return fail(502, 'Printful’s designer didn’t answer. Try again in a minute.'); }
  });
  app.post('/merch/designs/:id/saved', async (c) => {
    const u = me(c), { d } = await mine(c, u);
    const b = z.object({ templateId: z.number().int().positive() }).parse(await c.req.json());
    if (d.status !== 'designing') fail(409, 'This design is already with us.');
    await db.update(s.merchDesigns).set({ templateId: b.templateId, updatedAt: new Date().toISOString() }).where(eq(s.merchDesigns.id, d.id));
    return c.json({ ok: true });
  });
  app.post('/merch/designs/:id/request', async (c) => {
    const u = me(c), { d, p } = await mine(c, u);
    const b = z.object({
      lines: z.array(z.object({ variantId: z.number().int().positive(), quantity: z.number().int().min(1).max(MERCH_MAX_LINE) })).min(1, 'Choose at least one size').max(80),
      address: text(200, 8, 'Enter the full street address'), zip: z.string().regex(/^\d{5}$/, 'Enter a five-digit ZIP').refine((v) => zipCity(v), 'We only ship to North Texas ZIPs right now'),
      needBy: z.iso.date('Pick the date you need it').nullable().default(null), note: text(2000).default(''),
      rights: z.literal(true, 'Tick the box to confirm you may use everything in the design'),
    }).parse(await c.req.json());
    if (d.status !== 'designing') fail(409, 'We already have this one.');
    if (!d.templateId) fail(400, 'Press Save in the designer first');
    if (b.needBy && b.needBy < addDays(todayCentral(), MERCH_LEAD_DAYS)) fail(400, `Merch needs about ${MERCH_LEAD_DAYS} days to print and ship. Pick a later date, or leave it empty and we’ll tell you what’s possible.`);
    const known = new Map(((await pf()?.variants(p.printfulId).catch(() => null)) ?? []).map((v) => [v.id, v]));
    if (!known.size) fail(502, 'We couldn’t load Printful’s sizes. Try again in a minute.');
    const merged = new Map<number, number>();
    for (const l of b.lines) merged.set(l.variantId, (merged.get(l.variantId) ?? 0) + l.quantity);
    const lines = [...merged].map(([variantId, quantity]) => { const v = known.get(variantId); if (!v || !v.inStock) fail(400, 'One of those sizes isn’t available. Choose again.'); if (quantity > MERCH_MAX_LINE) fail(400, `Up to ${MERCH_MAX_LINE} of one size`); return { variantId, label: v!.label, quantity }; });
    const quotedCents = lines.reduce((a, l) => a + l.quantity * p.priceCents, 0);
    const [row] = await db.update(s.merchDesigns).set({ lines, unitCents: p.priceCents, quotedCents, address: b.address, zip: b.zip, needBy: b.needBy, note: b.note, rightsAt: new Date().toISOString(), status: 'requested', updatedAt: new Date().toISOString() }).where(and(eq(s.merchDesigns.id, d.id), eq(s.merchDesigns.status, 'designing'))).returning();
    if (!row) fail(409, 'We already have this one.');
    const what = `${count(row)} × ${p.name}`, list = lines.map((l) => `${l.quantity} × ${l.label}`).join('\n');
    await send(deps, u.email, 'We have your merch design', `Hi ${(u.name || 'there').split(' ')[0]},\n\nThanks, we have your ${p.name.toLowerCase()} design.\n\n${list}\n\nAt ${money(p.priceCents)} each that comes to ${money(quotedCents)} before shipping and tax. A person at Venue 44 checks the design and Printful’s cost, then emails you a final price and a mockup to approve. Nothing is made until you say yes.${b.needBy ? `\n\nYou need it by ${prettyDate(b.needBy)}.` : ''}\n\nVenue 44, Frisco, Texas`);
    for (const a of config.adminEmails) await send(deps, a, `Merch quote request: ${what}`, `${u.name || u.email}, ${u.email}\n${list}\nOur price: ${money(quotedCents)}\nShip to ${b.address}, ${b.zip}${b.needBy ? `\nNeeded by ${prettyDate(b.needBy)}` : ''}\n\n${b.note || '(no notes)'}\n\n${config.url}/admin`);
    return c.json({ ok: true, quotedCents });
  });
  app.delete('/merch/designs/:id', async (c) => {
    const u = me(c), { d } = await mine(c, u);
    if (d.status === 'sent') fail(409, 'This one is already with the printer. Email us to change it.');
    await db.update(s.merchDesigns).set({ status: 'cancelled', updatedAt: new Date().toISOString() }).where(eq(s.merchDesigns.id, d.id));
    return c.json({ ok: true });
  });

  /* ---------- Staff ---------- */
  app.get('/admin/merch', async (c) => {
    admin(c);
    const rows = await db.select({ d: s.merchDesigns, p: s.merchProducts, email: s.users.email, name: s.users.name }).from(s.merchDesigns).innerJoin(s.merchProducts, eq(s.merchProducts.id, s.merchDesigns.productId)).innerJoin(s.users, eq(s.users.id, s.merchDesigns.userId)).where(inArray(s.merchDesigns.status, ['requested', 'sent'])).orderBy(desc(s.merchDesigns.updatedAt)).limit(200);
    const products = await db.select().from(s.merchProducts).orderBy(asc(s.merchProducts.sort));
    return c.json({
      designs: rows.map((r) => ({ ...out(r.d, r.p), email: r.email, name: r.name, costCents: r.d.costCents, printfulOrderId: r.d.printfulOrderId, templateId: r.d.templateId, rightsAt: r.d.rightsAt, mockups: r.d.mockups })),
      products: products.map((p) => ({ id: p.id, slug: p.slug, name: p.name, priceCents: p.priceCents, active: p.active, fromCents: MERCH.find((m) => m.slug === p.slug)?.from ?? 0 })),
      printful: { canDesign: !!pf()?.canDesign, canOrder: !!pf()?.canOrder },
    });
  });
  app.put('/admin/merch/products/:id', async (c) => {
    admin(c);
    const b = z.object({ priceCents: z.number().int().min(100).max(100_000), active: z.boolean() }).parse(await c.req.json());
    const [row] = await db.update(s.merchProducts).set(b).where(eq(s.merchProducts.id, uuid(c.req.param('id')))).returning();
    return row ? c.json({ ok: true }) : fail(404, 'We could not find that');
  });
  app.post('/admin/merch/:id', async (c) => {
    admin(c);
    const b = z.object({ action: z.enum(['estimate', 'mockup', 'send', 'cancel']) }).parse(await c.req.json());
    const [row] = await db.select({ d: s.merchDesigns, u: s.users }).from(s.merchDesigns).innerJoin(s.users, eq(s.users.id, s.merchDesigns.userId)).where(eq(s.merchDesigns.id, uuid(c.req.param('id'))));
    if (!row) fail(404, 'We could not find that');
    const { d, u } = row!;
    if (b.action === 'cancel') { await db.update(s.merchDesigns).set({ status: 'cancelled', updatedAt: new Date().toISOString() }).where(eq(s.merchDesigns.id, d.id)); return c.json({ ok: true }); }
    const printful = pf();
    if (!printful?.canOrder) fail(503, 'Add PRINTFUL_TOKEN to the hosting panel first.');
    if (d.status !== 'requested' || !d.templateId || !d.lines.length) fail(409, 'Only a quote request with a saved design can go to Printful.');
    if (b.action === 'mockup') {
      const [p] = await db.select().from(s.merchProducts).where(eq(s.merchProducts.id, d.productId));
      try {
        const urls = await printful!.mockups({ productId: p.printfulId, templateId: d.templateId!, variantIds: d.lines.map((l) => l.variantId) });
        await db.update(s.merchDesigns).set({ mockups: urls }).where(eq(s.merchDesigns.id, d.id));
        return c.json({ ok: true, mockups: urls });
      } catch (e) { console.error('printful mockups', (e as Error).message); return fail(502, (e as Error).message); }
    }
    if (b.action === 'estimate') {
      try {
        const e = await printful!.estimate({ recipient: recipient(d, u), items: items(d) });
        await db.update(s.merchDesigns).set({ costCents: e.totalCents }).where(eq(s.merchDesigns.id, d.id));
        return c.json({ ok: true, ...e, marginCents: d.quotedCents - e.costCents });
      } catch (e) { console.error('printful estimate', (e as Error).message); return fail(502, `Printful said: ${(e as Error).message}`); }
    }
    // Claim the row first, so a double press can't make two Printful orders.
    const [claimed] = await db.update(s.merchDesigns).set({ status: 'sent', updatedAt: new Date().toISOString() }).where(and(eq(s.merchDesigns.id, d.id), eq(s.merchDesigns.status, 'requested'))).returning();
    if (!claimed) fail(409, 'This one already went to Printful.');
    try {
      const o = await printful!.draftOrder({ externalId: printfulOrderRef(d.id), recipient: recipient(d, u), items: items(d) });
      await db.update(s.merchDesigns).set({ printfulOrderId: o.id }).where(eq(s.merchDesigns.id, d.id));
      return c.json({ ok: true, printfulOrderId: o.id });
    } catch (e) {
      await db.update(s.merchDesigns).set({ status: 'requested' }).where(eq(s.merchDesigns.id, d.id));
      console.error('printful order', (e as Error).message);
      return fail(502, `Printful said: ${(e as Error).message}`);
    }
  });
}
