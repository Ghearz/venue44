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
import { createApp } from './app';
import type { DB, Deps } from './deps';
import { runJobs } from './orders';
import { pages } from './pages';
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
server.use(secureHeaders({
  contentSecurityPolicy: { defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'data:', 'blob:'], fontSrc: ["'self'", 'data:'], connectSrc: ["'self'"], objectSrc: ["'none'"], baseUri: ["'self'"], formAction: ["'self'"], frameAncestors: ["'none'"] },
  strictTransportSecurity: url.startsWith('https') ? 'max-age=31536000' : false, xFrameOptions: 'DENY', referrerPolicy: 'strict-origin-when-cross-origin',
}));
server.use('/api/*', bodyLimit({ maxSize: 16_000_000, onError: (c) => c.json({ error: 'Files can be up to 15 MB' }, 413) }));

async function main() {
  const missing = ['DATABASE_URL', 'APP_URL'].filter((k) => !env(k));
  if (!env('DATABASE_URL')) {
    // A page that says what is missing beats a crash nobody can read.
    console.error('DATABASE_URL is not set, so the site cannot start.');
    server.all('*', (c) => c.html(`<!doctype html><meta name="viewport" content="width=device-width"><title>Venue 44</title><body style="margin:0;min-height:100vh;display:grid;place-content:center;background:#202940;color:#fff;font:18px/1.5 system-ui;padding:24px"><h1 style="color:#F1DDB5">Almost there</h1><p>The app is running. Add ${missing.join(' and ')} to the environment variables in your hosting panel, then redeploy.</p>`, 503));
    serve({ fetch: server.fetch, port });
    return;
  }
  const local = /@(localhost|127\.0\.0\.1|\[::1\])/.test(env('DATABASE_URL')) || env('DATABASE_URL').includes('host=/');
  const ca = env('DATABASE_CA').replace(/\\n/g, '\n');
  if (!local && !ca) console.warn('DATABASE_CA is not set: the database connection is encrypted, but the server certificate is not checked.');
  const pool = new Pool({ connectionString: env('DATABASE_URL').replace(/([?&])sslmode=[^&]*&?/, '$1').replace(/[?&]$/, ''), max: 8, ssl: local ? false : ca ? { ca } : { rejectUnauthorized: false } });
  pool.on('error', (e) => console.error('database connection dropped', e.message));
  const pg = drizzle(pool, { schema });
  await migrate(pg, { migrationsFolder });
  const db = pg as unknown as DB;
  await seedPrint(db, demo);
  if (demo) { await seedDemo(db); await seedRuns(db); } else if (on('REMOVE_SAMPLES')) await removeDemo(db);

  const smtp = env('SMTP_HOST') ? nodemailer.createTransport({ host: env('SMTP_HOST'), port: Number(env('SMTP_PORT') || 465), secure: Number(env('SMTP_PORT') || 465) === 465, auth: { user: env('SMTP_USER'), pass: env('SMTP_PASS') } }) : null;
  const key = env('STRIPE_SECRET_KEY'), secret = env('STRIPE_WEBHOOK_SECRET');
  if (key && !secret) throw new Error('STRIPE_SECRET_KEY is set but STRIPE_WEBHOOK_SECRET is not. Without it, paid orders would never be confirmed.');
  const deps: Deps = {
    db,
    mail: async (to, subject, text) => {
      if (!smtp) { if (demo) { console.log(`[email not sent] to ${to}: ${subject}`); return; } throw new Error('SMTP_HOST is not set'); }
      await smtp.sendMail({ from: env('MAIL_FROM') || `Venue 44 <${env('SMTP_USER')}>`, to, subject, text });
    },
    payments: key ? stripePayments(key, secret, url) : null,
    lookupPermit: lookupPermit(env('COMPTROLLER_API_KEY')),
    config: {
      url, testPayments: demo && !key, showCodes: demo && !smtp, secureCookies: url.startsWith('https'),
      adminEmails: env('ADMIN_EMAILS').toLowerCase().split(/[,\s]+/).filter(Boolean),
      reviewLogin: env('REVIEW_EMAIL') && /^\d{6}$/.test(env('REVIEW_CODE')) ? { email: env('REVIEW_EMAIL').toLowerCase(), code: env('REVIEW_CODE') } : null,
      jobSecret: env('JOB_SECRET'), insuranceUrl: env('INSURANCE_URL'),
    },
  };
  if (deps.config.reviewLogin && deps.config.adminEmails.includes(deps.config.reviewLogin.email)) throw new Error('REVIEW_EMAIL cannot also be in ADMIN_EMAILS.');

  const api = createApp(deps);
  server.all('/api/*', (c) => api.fetch(c.req.raw));
  const root = web.startsWith('/') ? web : join(process.cwd(), web);
  server.get('/_expo/*', async (c, next) => { await next(); if (c.res.ok) c.res.headers.set('cache-control', 'public, max-age=31536000, immutable'); });
  server.use('*', async (c, next) => (c.req.path === '/' || c.req.path.endsWith('.html') ? next() : serveStatic({ root })(c, next)));
  const shell = existsSync(join(web, 'index.html')) ? readFileSync(join(web, 'index.html'), 'utf8') : '<!doctype html><title>Venue 44</title><div id="root"></div>';
  server.route('/', pages(db, shell, url, demo));

  serve({ fetch: server.fetch, port }, () => console.log(`Venue 44 is running on port ${port}. Payments: ${key ? 'Stripe' : demo ? 'test' : 'off'}. Email: ${smtp ? 'on' : 'off'}.`));
  let busy = false;
  const tick = async () => { if (busy) return; busy = true; try { await runJobs(deps); if (demo) await seedRuns(db); } catch (e) { console.error('jobs', e); } finally { busy = false; } };
  setInterval(tick, 10 * 60_000).unref();
  void tick();
  for (const sig of ['SIGTERM', 'SIGINT'] as const) process.on(sig, () => void pool.end().finally(() => process.exit(0)));
}
main().catch((e) => { console.error('Venue 44 could not start:', e); process.exit(1); });
