import { and, desc, eq, gte, lt } from 'drizzle-orm';
import type { Hono } from 'hono';
import { z } from 'zod';
import { categoryIds, categoryLabel, eventType, eventTypeIds } from '../src/shared/catalog';
import { money, prettyDate, todayCentral, zipCity } from '../src/shared/rules';
import { admin, type Env } from './auth';
import type { Deps } from './deps';
import { send } from './orders';
import * as s from './schema';
import { fail, limiter } from './util';

const text = (max: number, min = 0, msg?: string) => z.string().trim().min(min, msg).max(max);
const body = z.object({
  name: text(80, 2, 'Enter your name'), email: z.string().trim().toLowerCase().pipe(z.email('Enter a full email address')), phone: text(30).default(''),
  eventType: z.enum(eventTypeIds), date: z.iso.date('Pick a date').nullable().default(null), guests: z.number().int().min(1).max(5000).nullable().default(null),
  zip: z.string().regex(/^\d{5}$/, 'Enter a five-digit ZIP').refine((v) => zipCity(v), 'We only cover North Texas ZIPs right now'),
  budgetCents: z.number().int().min(0).max(100_000_000).nullable().default(null), needs: z.array(z.enum(categoryIds)).max(12).default([]), details: text(3000).default(''),
  consent: z.literal(true, 'Tick the box so we can use these details to plan with you'),
  website: z.string().max(200).default(''), // left empty by people, filled by bots
});

/** Client intake, and the staff view of everything that came in: event requests, new businesses and new drivers. */
export function intakeRoutes(app: Hono<Env>, deps: Deps) {
  const { db, config } = deps;
  const perIp = limiter(6, 60 * 60_000), perEmail = limiter(3, 60 * 60_000);
  const ip = (h?: string) => h?.split(',')[0].trim() || 'local';

  app.post('/intake', async (c) => {
    const b = body.parse(await c.req.json());
    if (b.website) return c.json({ ok: true }, 201);
    if (!perIp(ip(c.req.header('x-forwarded-for'))) || !perEmail(b.email)) fail(429, 'We already have a few requests from you. We’ll be in touch, or try again in an hour.');
    if (b.date && b.date < todayCentral()) fail(400, 'Pick a date that hasn’t passed');
    const { consent, website, ...row } = b;
    const [r] = await db.insert(s.inquiries).values({ ...row, consentAt: new Date().toISOString() }).returning();
    const what = `${eventType(b.eventType).label}${b.guests ? `, ${b.guests} guests` : ''}${b.date ? `, ${prettyDate(b.date)}` : ''}, near ${zipCity(b.zip)}`;
    const needs = b.needs.length ? b.needs.map(categoryLabel).join(', ') : 'Not sure yet';
    await send(deps, b.email, 'We have your event, thank you', `Hi ${b.name.split(' ')[0]},\n\nThanks for telling us about your event. A person at Venue 44 reads every one, and we’ll get back to you within two working days.\n\n${what}\nLooking for: ${needs}${b.budgetCents ? `\nBudget: ${money(b.budgetCents)}` : ''}\n\nWe use these details only to plan this event with you. A business sees them only after you say yes to it. To change or delete your request, just reply to this email.\n\nVenue 44, Frisco, Texas`);
    for (const a of config.adminEmails) await send(deps, a, `New event request: ${what}`, `${b.name}, ${b.email}${b.phone ? `, ${b.phone}` : ''}\nLooking for: ${needs}${b.budgetCents ? `\nBudget: ${money(b.budgetCents)}` : ''}\n\n${b.details || '(no notes)'}\n\n${config.url}/admin`);
    return c.json({ ok: true, ref: r.id.slice(0, 8).toUpperCase() }, 201);
  });

  app.get('/admin/intake', async (c) => {
    admin(c);
    const since = new Date(Date.now() - 60 * 86_400_000).toISOString();
    const events = await db.select().from(s.inquiries).orderBy(desc(s.inquiries.createdAt)).limit(200);
    const businesses = await db.select({ id: s.businesses.id, slug: s.businesses.slug, name: s.businesses.name, category: s.businesses.category, city: s.businesses.city, status: s.businesses.status, phone: s.businesses.phone, email: s.users.email, createdAt: s.businesses.createdAt }).from(s.businesses).leftJoin(s.users, eq(s.users.id, s.businesses.ownerId)).where(and(eq(s.businesses.isSample, false), gte(s.businesses.createdAt, since))).orderBy(desc(s.businesses.createdAt)).limit(200);
    const drivers = await db.select({ id: s.drivers.id, name: s.drivers.name, company: s.drivers.company, city: s.drivers.city, status: s.drivers.status, phone: s.drivers.phone, email: s.users.email, createdAt: s.drivers.createdAt }).from(s.drivers).leftJoin(s.users, eq(s.users.id, s.drivers.userId)).where(and(gte(s.drivers.createdAt, since), eq(s.drivers.isSample, false))).orderBy(desc(s.drivers.createdAt)).limit(200);
    return c.json({ events, businesses, drivers });
  });
  app.post('/admin/intake/:id', async (c) => {
    admin(c);
    const id = z.uuid().safeParse(c.req.param('id')).success ? c.req.param('id') : fail(404, 'We could not find that');
    const b = z.object({ status: z.enum(['new', 'contacted', 'matched', 'closed', 'delete']), note: text(2000).optional() }).parse(await c.req.json());
    if (b.status === 'delete') { await db.delete(s.inquiries).where(eq(s.inquiries.id, id)); return c.json({ ok: true }); }
    const [row] = await db.update(s.inquiries).set({ status: b.status, ...(b.note !== undefined ? { staffNote: b.note } : {}) }).where(eq(s.inquiries.id, id)).returning();
    return row ? c.json({ ok: true }) : fail(404, 'We could not find that');
  });
}

/** The emails that go out when a business or driver signs up: a receipt for them, a heads-up for staff. */
export async function tellSignup(deps: Deps, who: { email: string; kind: 'business' | 'driver'; name: string; status: string; city: string }) {
  const next = { live: who.kind === 'business' ? 'Your page is live, and customers can find you now.' : 'You can see and take runs now.', review: 'A person at Venue 44 checks a few things before you go live. We’ll email you as soon as that’s done, usually within two working days.', waitlist: 'We’re opening around Frisco first. Your sign-up is saved, and we’ll email you when we reach your area.' }[who.status] ?? 'We’ll be in touch.';
  await send(deps, who.email, who.kind === 'business' ? `We have ${who.name} on Venue 44` : 'You’re signed up to drive with Venue 44', `Thanks for joining Venue 44.\n\n${next}\n\n${deps.config.url}/${who.kind === 'business' ? 'business/dashboard' : 'driver'}\n\nQuestions? Just reply to this email.`);
  for (const a of deps.config.adminEmails) await send(deps, a, `New ${who.kind === 'business' ? 'business' : 'driver'}: ${who.name} (${who.status})`, `${who.name}, ${who.city}. ${who.email}\n\n${deps.config.url}/admin`);
}

/** Event requests are kept for 18 months, as the privacy page says. */
export async function forgetOldInquiries(deps: Deps) {
  const cut = new Date(Date.now() - 548 * 86_400_000).toISOString();
  await deps.db.delete(s.inquiries).where(lt(s.inquiries.createdAt, cut));
}
