import { and, desc, eq, gt, sql } from 'drizzle-orm';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { z } from 'zod';
import type { Deps } from './deps';
import * as s from './schema';
import { fail, hoursFromNow, limiter, same, sha256, sixDigits, token } from './util';

export type User = typeof s.users.$inferSelect;
export type Env = { Variables: { user: User | null } };
const COOKIE = 'v44';
const DAYS = 60;

const readToken = (c: Context) => c.req.header('authorization')?.replace(/^Bearer /, '') || getCookie(c, COOKIE) || '';

export const withUser = ({ db }: Deps): MiddlewareHandler<Env> => async (c, next) => {
  const t = readToken(c);
  let user: User | null = null;
  if (t) {
    const [row] = await db.select({ user: s.users }).from(s.sessions).innerJoin(s.users, eq(s.users.id, s.sessions.userId)).where(and(eq(s.sessions.tokenHash, await sha256(t)), gt(s.sessions.expiresAt, sql`now()`)));
    user = row?.user ?? null;
  }
  c.set('user', user);
  await next();
};
export const me = (c: Context<Env>): User => c.get('user') ?? fail(401, 'Sign in to continue');
export const admin = (c: Context<Env>): User => { const u = me(c); return u.admin ? u : fail(403, 'This page is for Venue 44 staff'); };
export const publicUser = (u: User) => ({ id: u.id, email: u.email, name: u.name, phone: u.phone, admin: u.admin });

export function authRoutes(deps: Deps) {
  const { db, config } = deps;
  const app = new Hono<Env>();
  const perEmail = limiter(5, 15 * 60_000), perIp = limiter(30, 15 * 60_000), tries = limiter(40, 15 * 60_000);
  // Free email plans send about 100 a day. Codes may use most of that, never all of it, so receipts and staff alerts still go out.
  const DAY = 24 * 3_600_000, dailyCodes = Number(process.env.CODE_DAILY_LIMIT || 70), perIpDay = limiter(10, DAY), perEmailDay = limiter(8, DAY), allDay = limiter(dailyCodes, DAY);
  const ip = (c: Context) => c.req.header('x-forwarded-for')?.split(',')[0].trim() || 'local';
  const email = z.string().trim().toLowerCase().pipe(z.email('Enter a full email address'));

  app.post('/code', async (c) => {
    const body = z.object({ email }).parse(await c.req.json());
    if (!perEmail(body.email) || !perIp(ip(c))) fail(429, 'Too many codes requested. Wait 15 minutes and try again.');
    const staff = config.adminEmails.includes(body.email);
    if (!staff && (!perIpDay(ip(c)) || !perEmailDay(body.email))) fail(429, 'That’s a lot of codes for one day. Try again tomorrow, or tell us about your event at venue44.com/start, no sign-in needed.');
    if (!staff && !config.showCodes && !allDay('all')) fail(503, 'We’ve sent as many sign-in emails as we can today. Try again tomorrow, or tell us about your event at venue44.com/start, no sign-in needed.');
    const code = sixDigits();
    await db.insert(s.loginCodes).values({ email: body.email, codeHash: await sha256(body.email + code), expiresAt: hoursFromNow(0.25) });
    // Staff codes are never shown on screen, not even in demo mode.
    if (config.showCodes && !config.adminEmails.includes(body.email)) return c.json({ sent: true, code });
    if (body.email !== config.reviewLogin?.email) {
      try { await deps.mail(body.email, `${code} is your Venue 44 code`, `Your sign-in code is ${code}. It works for 15 minutes.\n\nIf you did not ask for it, you can ignore this email.`); }
      catch (e) { console.error('sign-in email failed', e); fail(503, 'We could not send the email. Try again later, or tell us about your event at venue44.com/start, no sign-in needed.'); }
    }
    return c.json({ sent: true });
  });

  app.post('/verify', async (c) => {
    const body = z.object({ email, code: z.string().trim().length(6, 'The code has six digits'), name: z.string().trim().max(80).optional() }).parse(await c.req.json());
    if (!tries(ip(c))) fail(429, 'Too many tries. Wait 15 minutes and try again.');
    const review = config.reviewLogin && body.email === config.reviewLogin.email && same(body.code, config.reviewLogin.code);
    if (!review) {
      const [row] = await db.select().from(s.loginCodes).where(and(eq(s.loginCodes.email, body.email), gt(s.loginCodes.expiresAt, sql`now()`))).orderBy(desc(s.loginCodes.createdAt)).limit(1);
      if (!row) return fail(400, 'That code has expired. Ask for a new one.');
      // Count the try before comparing, so parallel guesses cannot get past the limit.
      const [counted] = await db.update(s.loginCodes).set({ attempts: sql`${s.loginCodes.attempts} + 1` }).where(eq(s.loginCodes.id, row.id)).returning();
      if (!counted || counted.attempts > 5) fail(400, 'Too many wrong tries. Ask for a new code.');
      if (!same(row.codeHash, await sha256(body.email + body.code))) fail(400, 'That code does not match. Check the email and try again.');
      await db.delete(s.loginCodes).where(eq(s.loginCodes.email, body.email));
    }
    const isAdmin = config.adminEmails.includes(body.email);
    const [user] = await db.insert(s.users).values({ email: body.email, name: body.name ?? '', admin: isAdmin })
      .onConflictDoUpdate({ target: s.users.email, set: { admin: isAdmin, ...(body.name ? { name: body.name } : {}) } }).returning();
    const t = token();
    await db.insert(s.sessions).values({ tokenHash: await sha256(t), userId: user.id, expiresAt: hoursFromNow(DAYS * 24) });
    const native = c.req.header('x-venue44') === 'native';
    if (!native) setCookie(c, COOKIE, t, { httpOnly: true, sameSite: 'Lax', secure: config.secureCookies, path: '/', maxAge: DAYS * 86400 });
    return c.json({ user: publicUser(user), ...(native ? { token: t } : {}) });
  });

  app.post('/signout', async (c) => {
    const t = readToken(c);
    if (t) await db.delete(s.sessions).where(eq(s.sessions.tokenHash, await sha256(t)));
    deleteCookie(c, COOKIE, { path: '/' });
    return c.json({ ok: true });
  });
  return app;
}
