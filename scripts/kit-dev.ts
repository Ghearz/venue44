// A local API for working on the design-kit pages: the real app on an in-memory Postgres (PGlite), no sample shops,
// sign-in codes shown on screen. Run with: npx tsx scripts/kit-dev.ts, then start the app with: npx expo start --web
import { serve } from '@hono/node-server';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { readFileSync } from 'node:fs';
import { createApp } from '../server/app';
import type { DB, Deps } from '../server/deps';
import * as s from '../server/schema';
import { seedMerch } from '../server/merch';
import { printfulApi } from '../server/printful';
import { seedDemo, seedPrint, seedRuns } from '../server/seed';

async function main() {
const pg = new PGlite();
for (const f of ['0000_init', '0001_lock_public_api', '0002_drivers', '0003_intake', '0004_live_map', '0005_merch']) await pg.exec(readFileSync(`server/migrations/${f}.sql`, 'utf8'));
const db = drizzle(pg, { schema: s }) as unknown as DB;
await seedPrint(db, process.env.KIT_PRINT_ON === '1');
await seedMerch(db, true);
// KIT_SAMPLES=1 adds the sample shops and runs, to try the vendor and driver screens. Never on the live site.
if (process.env.KIT_SAMPLES === '1') { await seedDemo(db); await seedRuns(db); }
// Printful's catalog is public; set PRINTFUL_EDM_TOKEN (a test token) to open the real designer.
const deps: Deps = { db, payments: null, printful: printfulApi({ storeToken: process.env.PRINTFUL_TOKEN ?? '', designToken: process.env.PRINTFUL_EDM_TOKEN ?? '' }), lookupPermit: async () => 'unavailable', mail: async (to, subject) => { console.log('mail', to, subject); },
  config: { url: 'http://localhost:8081', testPayments: process.env.KIT_SAMPLES === '1', showCodes: true, secureCookies: false, adminEmails: ['staff@example.com'], reviewLogin: null, jobSecret: '', insuranceUrl: '' } };
const api = createApp(deps);
serve({ fetch: (r) => api.fetch(r), port: Number(process.env.PORT || 3000) });
console.log('kit API on', process.env.PORT || 3000);
}
void main();
