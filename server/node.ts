import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { compress } from 'hono/compress';
import { secureHeaders } from 'hono/secure-headers';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import nodemailer from 'nodemailer';
import { Pool } from 'pg';
import { explain, readAddress, type Target } from './database';
import { createApp } from './app';
import type { DB, Deps } from './deps';
import { graphMail } from './graphmail';
import { forgetOldInquiries } from './intake';
import { runJobs } from './orders';
import { censusGeocode } from './live';
import { seedMerch } from './merch';
import { pages } from './pages';
import { printfulApi } from './printful';
import { lookupPermit } from './permit';
import * as schema from './schema';
import { removeDemo, seedDemo, seedPrint, seedRuns } from './seed';
import { stripePayments } from './stripe';

if (existsSync('.env')) process.loadEnvFile('.env');
const env = (k: string) => (process.env[k] ?? '').trim();
const on = (k: string) => /^(1|true|yes|on)$/i.test(env(k));
const port = Number(env('PORT') || 3000);
const url = (env('APP_URL') || `http://localhost:${port}`).replace(/\/$/, '');
const demo = on('DEMO_MODE');
const here = __dirname;
const web = [join(here, '../web'), join(here, '../dist/web')].find(existsSync) ?? join(here, '../web');
const migrationsFolder = join(here, 'migrations');

const server = new Hono();
server.use(compress());
// The live map reads its style, tiles, fonts and icons from OpenFreeMap. Printful's merch designer loads its script and frame,
// and its catalog photos. Nothing else leaves the site.
const headers = secureHeaders({
  contentSecurityPolicy: { defaultSrc: ["'self'"], scriptSrc: ["'self'", 'https://files.cdn.printful.com'], frameSrc: ['https://www.printful.com'], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'data:', 'blob:', 'https://files.cdn.printful.com'], fontSrc: ["'self'", 'data:'], connectSrc: ["'self'", 'https://tiles.openfreemap.org'], objectSrc: ["'none'"], baseUri: ["'self'"], formAction: ["'self'"], frameAncestors: ["'none'"] },
  strictTransportSecurity: url.startsWith('https') ? 'max-age=31536000' : false, xFrameOptions: 'DENY', referrerPolicy: 'strict-origin-when-cross-origin',
});
server.use(headers);
server.use('/api/*', bodyLimit({ maxSize: 16_000_000, onError: (c) => c.json({ error: 'Files can be up to 15 MB' }, 413) }));

async function main() {
  // The port opens first, so the host sees a running app and a visitor sees a page instead of a bare 503.
  const notice = (title: string, text: string) => `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Venue 44</title><body style="margin:0;min-height:100vh;display:grid;place-content:center;background:#202940;color:#fff;font:18px/1.5 system-ui;padding:24px"><h1 style="color:#F1DDB5">${title}</h1><p style="max-width:60ch">${text.replace(/[&<>]/g, (x) => `&#${x.charCodeAt(0)};`)}</p></html>`;
  let answer: (r: Request, e: any) => Response | Promise<Response>;
  const hold = (why: string) => { answer = () => new Response(demo || !env('DATABASE_URL') ? notice('Almost there', why) : notice('Back shortly', 'Venue 44 is starting up. Please try again in a few minutes.'), { status: 503, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '60' } }); };
  // While the database connects, pages and files load as usual and only the API waits: it answers 503 with a header
  // the app recognises, and the app retries, so a form is never shown as sent before it is saved.
  const root = web.startsWith('/') ? web : join(process.cwd(), web);
  const shell = existsSync(join(web, 'index.html')) ? readFileSync(join(web, 'index.html'), 'utf8') : '<!doctype html><title>Venue 44</title><div id="root"></div>';
  const early = new Hono();
  early.use(headers);
  early.all('/api/*', (c) => c.json({ error: 'Venue 44 is starting. Try again in a few seconds.', starting: true, up: Math.round(process.uptime()) }, 503, { 'retry-after': '5', 'x-venue44-starting': '1', 'cache-control': 'no-store' }));
  early.use('*', async (c, next) => (c.req.path === '/' || c.req.path.endsWith('.html') ? next() : serveStatic({ root })(c, next)));
  early.get('*', (c) => c.html(shell, 200, { 'cache-control': 'no-store' }));
  const starting = () => { answer = (r, e) => early.fetch(r, e); };
  starting();
  serve({ fetch: (r, e) => answer(r, e), port });
  // A setting that is wrong stays wrong until someone fixes it, so that gets a page saying what to fix.
  const stuck = (why: string, retry = false) => { console.error(`Venue 44 is not open yet. ${why}`); if (retry) starting(); else hold(why); };
  if (!env('DATABASE_URL')) return stuck(`Add ${['DATABASE_URL', 'APP_URL'].filter((k) => !env(k)).join(' and ')} to the environment variables in your hosting panel, then redeploy.`);

  const socket = env('DATABASE_URL').includes('host=/');
  let target: Target | undefined;
  if (!socket) try { target = readAddress(env('DATABASE_URL')); } catch (e) { return stuck((e as Error).message); }
  if (target?.note) console.warn(target.note);
  const local = socket || target!.local, ca = env('DATABASE_CA').replace(/\\n/g, '\n');
  if (!local && !ca) console.warn('DATABASE_CA is not set: the database connection is encrypted, but the server certificate is not checked. The site works without it.');
  const where = target ? { host: target.host, port: target.port, user: target.user, password: target.password, database: target.database } : { connectionString: env('DATABASE_URL') };
  const pool = new Pool({ ...where, max: 8, connectionTimeoutMillis: 15_000, ssl: local ? false : ca ? { ca } : { rejectUnauthorized: false } });
  pool.on('error', (e) => console.error('database connection dropped', e.message));
  const pg = drizzle(pool, { schema });
  for (let wait = 5; ; wait = Math.min(wait * 2, 120)) {
    try { await pool.query('select 1'); await migrate(pg, { migrationsFolder }); break; } catch (e) {
      const why = explain(e, target); stuck(why.text, why.retry); if (!why.retry) return;
      console.log(`Trying the database again in ${wait} seconds.`); await new Promise((ok) => setTimeout(ok, wait * 1000));
    }
  }
  const db = pg as unknown as DB;
  await seedPrint(db, demo);
  await seedMerch(db, demo);
  if (demo) { await seedDemo(db); await seedRuns(db); } else if (on('REMOVE_SAMPLES')) await removeDemo(db);

  const graph = env('MS_CLIENT_ID') ? graphMail({ tenant: env('MS_TENANT_ID'), clientId: env('MS_CLIENT_ID'), secret: env('MS_CLIENT_SECRET'), from: env('MAIL_FROM').replace(/^.*<|>.*$/g, '').trim() }) : null;
  if (graph && (!env('MS_TENANT_ID') || !env('MS_CLIENT_SECRET') || !env('MAIL_FROM'))) console.error('Microsoft email needs MS_TENANT_ID, MS_CLIENT_ID, MS_CLIENT_SECRET and MAIL_FROM together.');
  const smtp = env('SMTP_HOST') ? nodemailer.createTransport({ host: env('SMTP_HOST'), port: Number(env('SMTP_PORT') || 465), secure: Number(env('SMTP_PORT') || 465) === 465, auth: { user: env('SMTP_USER'), pass: env('SMTP_PASS') } }) : null;
  const key = env('STRIPE_SECRET_KEY'), secret = env('STRIPE_WEBHOOK_SECRET');
  if (key && !secret) throw new Error('STRIPE_SECRET_KEY is set but STRIPE_WEBHOOK_SECRET is not. Without it, paid orders would never be confirmed.');
  const deps: Deps = {
    db,
    mail: async (to, subject, text) => {
      if (graph) return graph(to, subject, text);
      if (!smtp) { if (demo) { console.log(`[email not sent] to ${to}: ${subject}`); return; } throw new Error('SMTP_HOST is not set'); }
      await smtp.sendMail({ from: env('MAIL_FROM') || `Venue 44 <${env('SMTP_USER')}>`, to, subject, text });
    },
    payments: key ? stripePayments(key, secret, url) : null,
    lookupPermit: lookupPermit(env('COMPTROLLER_API_KEY')),
    // Off unless GEOCODER=census. Sends street addresses (nothing else) to the US Census Bureau.
    geocode: env('GEOCODER') === 'census' ? censusGeocode : undefined,
    // Venue 44's own Printful store. The catalog is public, so sizes show before the tokens are set.
    printful: printfulApi({ storeToken: env('PRINTFUL_TOKEN'), designToken: env('PRINTFUL_EDM_TOKEN'), storeId: env('PRINTFUL_STORE_ID') || undefined }),
    config: {
      url, testPayments: demo && !key, showCodes: demo && !smtp && !graph, secureCookies: url.startsWith('https'),
      adminEmails: env('ADMIN_EMAILS').toLowerCase().split(/[,\s]+/).filter(Boolean),
      reviewLogin: env('REVIEW_EMAIL') && /^\d{6}$/.test(env('REVIEW_CODE')) ? { email: env('REVIEW_EMAIL').toLowerCase(), code: env('REVIEW_CODE') } : null,
      jobSecret: env('JOB_SECRET'), insuranceUrl: env('INSURANCE_URL'),
    },
  };
  if (deps.config.reviewLogin && deps.config.adminEmails.includes(deps.config.reviewLogin.email)) throw new Error('REVIEW_EMAIL cannot also be in ADMIN_EMAILS.');

  const api = createApp(deps);
  server.all('/api/*', (c) => api.fetch(c.req.raw));
  server.get('/_expo/*', async (c, next) => { await next(); if (c.res.ok) c.res.headers.set('cache-control', 'public, max-age=31536000, immutable'); });
  server.use('*', async (c, next) => (c.req.path === '/' || c.req.path.endsWith('.html') ? next() : serveStatic({ root })(c, next)));
  server.route('/', pages(db, shell, url, demo));

  answer = (q, e) => server.fetch(q, e);
  console.log(`Venue 44 is running on port ${port}. Payments: ${key ? 'Stripe' : demo ? 'test' : 'off'}. Email: ${graph ? 'Microsoft' : smtp ? 'on' : 'off'}.`);
  let busy = false;
  const tick = async () => { if (busy) return; busy = true; try { await runJobs(deps); await forgetOldInquiries(deps); if (demo) await seedRuns(db); } catch (e) { console.error('jobs', e); } finally { busy = false; } };
  setInterval(tick, 10 * 60_000).unref();
  void tick();
  for (const sig of ['SIGTERM', 'SIGINT'] as const) process.on(sig, () => void pool.end().finally(() => process.exit(0)));
}
main().catch((e) => { console.error('Venue 44 could not start:', e); process.exit(1); });
