// Runs the real API and a real Postgres inside the browser, so the preview works without a server.
// Everything lives in memory: a reload starts over.
import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { createApp } from '../server/app';
import type { DB, Deps } from '../server/deps';
import init from '../server/migrations/0000_init.sql';
import lock from '../server/migrations/0001_lock_public_api.sql';
import drivers from '../server/migrations/0002_drivers.sql';
import intake from '../server/migrations/0003_intake.sql';
import live from '../server/migrations/0004_live_map.sql';
import merch from '../server/migrations/0005_merch.sql';
import { seedMerch } from '../server/merch';
import * as s from '../server/schema';
import { addDays, todayCentral } from '../src/shared/rules';
import { seedDemo, seedPrint, seedRuns } from '../server/seed';

const w = window as any, note = document.getElementById('note')!;
/* The page's address cannot change inside the preview frame, so the app gets its own. */
const stack: { state: any; path: string }[] = [{ state: null, path: '/' }]; let at = 0;
w.__loc = { get href() { return 'https://venue44.com' + stack[at].path; }, origin: 'https://venue44.com', protocol: 'https:', host: 'venue44.com', get pathname() { return new URL(this.href).pathname; }, get search() { return new URL(this.href).search; }, get hash() { return new URL(this.href).hash; }, toString() { return this.href; }, reload() {}, assign() {}, replace() {} };
const clean = (u: any) => { const x = new URL(String(u), w.__loc.href); return x.pathname + x.search + x.hash; };
w.__hist = { get state() { return stack[at].state; }, get length() { return stack.length; }, pushState(state: any, _t: string, u: any) { stack.splice(at + 1); stack.push({ state, path: clean(u) }); at++; }, replaceState(state: any, _t: string, u: any) { stack[at] = { state, path: u == null ? stack[at].path : clean(u) }; }, go(n: number) { setTimeout(() => { const to = at + n; if (to < 0 || to >= stack.length) return; at = to; window.dispatchEvent(new PopStateEvent('popstate', { state: stack[at].state })); }); }, back() { this.go(-1); }, forward() { this.go(1); } };

const real = window.fetch.bind(window);
let got = 0;
async function load(path: string, total: number) {
  const r = await real(path); if (!r.ok || !r.body) throw new Error(`${path} ${r.status}`);
  const parts: Uint8Array[] = [], reader = r.body.getReader();
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; note.textContent = `Setting up your test drive, ${Math.min(99, Math.round((got / total) * 100))}%`; }
  return new Blob(parts as BlobPart[]);
}
async function main() {
  const TOTAL = Number(document.body.dataset.total);
  const [wasm, initdb, packed] = await Promise.all([load('./db/pglite.wasm', TOTAL), load('./db/initdb.wasm', TOTAL), load('./db/files.txt', TOTAL)]);
  const zipped = Uint8Array.from(atob(await packed.text()), (c) => c.charCodeAt(0));
  const fsBundle = await new Response(new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'))).blob();
  const pg = new PGlite({ pgliteWasmModule: await WebAssembly.compile(await wasm.arrayBuffer()), initdbWasmModule: await WebAssembly.compile(await initdb.arrayBuffer()), fsBundle } as any);
  await pg.exec(init); await pg.exec(lock); await pg.exec(drivers); await pg.exec(intake); await pg.exec(live); await pg.exec(merch);
  const db = drizzle(pg, { schema: s }) as unknown as DB;
  await seedPrint(db, true); await seedMerch(db, true); await seedDemo(db); await seedRuns(db);
  const [owner] = await db.insert(s.users).values({ email: 'owner@example.com', name: 'Sam Owner' }).returning();
  await db.update(s.businesses).set({ ownerId: owner.id }).where(eq(s.businesses.slug, 'elm-lane-rentals'));
  let staffCode = '';
  const deps: Deps = { db, payments: null, lookupPermit: async () => 'unavailable', mail: async (to, subject) => { if (to === 'staff@example.com') staffCode = subject.slice(0, 6); },
    config: { url: 'https://venue44.com', testPayments: true, showCodes: true, secureCookies: false, adminEmails: ['staff@example.com'], reviewLogin: null, jobSecret: '', insuranceUrl: '' } };
  const api = createApp(deps), files = new Map<string, string>();
  let token = '';
  const who: Record<string, string> = {};
  /* One wedding, so each side opens with something in it: a host, their shop, and the driver on the way. */
  const story = async () => {
    const ask = async (as: string, url: string, body?: unknown) => { const r = await api.request('/api' + url, { method: body ? 'POST' : 'GET', headers: { 'x-venue44': 'native', 'content-type': 'application/json', authorization: `Bearer ${as}` }, body: body ? JSON.stringify(body) : undefined }); if (!r.ok) throw new Error(`${url} ${r.status} ${await r.text()}`); return r.json(); };
    const enter = async (email: string, name: string) => { const { code } = await ask('', '/auth/code', { email }); return (await ask('', '/auth/verify', { email, code, name })).token as string; };
    const host = await enter('host@example.com', 'Nina Reyes'), shop = await enter('owner@example.com', 'Sam Owner'), driver = await enter('driver@example.com', 'Marcus Webb');
    Object.assign(who, { host, shop, driver });
    const today = todayCentral(), date = addDays(today, 7 + ((6 - new Date(today + 'T12:00:00Z').getUTCDay() + 7) % 7));
    const e = await ask(host, '/events', { type: 'wedding', title: 'Nina and Theo', date, guests: 120, zip: '75034', budgetCents: 1200000 });
    const elm = await ask(host, '/businesses/elm-lane-rentals'), item = (n: string) => elm.items.find((i: any) => i.name.startsWith(n)).id;
    await ask(host, '/orders', { cart: { window: { date, time: '10:00', endDate: date, endTime: '22:00' }, rentals: [{ itemId: item('White'), quantity: 100 }], how: { [elm.business?.id ?? elm.id]: 'delivery' }, prints: [] }, address: '4400 Preston Road', zip: '75034', phone: '4695550144', eventId: e.id });
    const k = (await ask(shop, '/business/bookings')).bookings.find((b: any) => b.status === 'requested');
    await ask(shop, `/business/bookings/${k.id}`, { action: 'accept' }); await ask(shop, `/business/bookings/${k.id}/runs`, { legs: ['out', 'back'], payCents: 6500, vehicle: 'van', crew: 1, note: 'Use the service road. Ceremony chairs face the oak.' });
    await ask(driver, '/driver', { kind: 'solo', company: '', name: 'Marcus Webb', phone: '4695550133', zip: '75034', radiusMiles: 30, vehicle: 'van', crew: 1 });
    const run = (await ask(driver, '/driver/runs')).open.find((r: any) => r.payCents === 6500 && r.leg === 'out'); await ask(driver, `/driver/runs/${run.id}/take`, {});
  };
  await story().catch((e) => console.error('sample story', e));
  w.fetch = async (input: any, o: RequestInit = {}) => {
    const url = typeof input === 'string' ? input : input.url ?? String(input);
    if (!url.startsWith('/api/')) return real(input, o);
    const headers = new Headers(o.headers); headers.set('x-venue44', 'native'); if (token) headers.set('authorization', `Bearer ${token}`);
    const r = await api.request(url, { ...o, headers, credentials: undefined });
    if (url === '/api/auth/signout') token = '';
    if (url === '/api/auth/verify' && r.ok) token = (await r.clone().json()).token;
    if (url === '/api/auth/code' && r.ok && staffCode) { const code = staffCode; staffCode = ''; return Response.json({ sent: true, code }); }
    if (url === '/api/files' && r.ok) { const f = (o.body as FormData).get('file') as File; files.set((await r.clone().json()).url, URL.createObjectURL(f)); }
    return r;
  };
  const set = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src')!, attr = Element.prototype.setAttribute;
  Object.defineProperty(HTMLImageElement.prototype, 'src', { ...set, set(v) { set.set!.call(this, files.get(v) ?? v); } });
  Element.prototype.setAttribute = function (k, v) { attr.call(this, k, k === 'src' ? files.get(v) ?? v : v); };
  w.open = (u: string) => { const f = files.get(new URL(u, 'https://venue44.com').pathname); if (f) { const a = document.createElement('a'); a.href = f; a.target = '_blank'; a.click(); } return null; };
  document.getElementById('door')!.remove();
  /* Test-drive bar: jump between the three sides, or start fresh to walk through joining. Nothing leaves this page. */
  const go = (path: string, as: string) => { token = as; w.__hist.pushState(null, '', path); window.dispatchEvent(new Event('v44-refresh')); window.dispatchEvent(new PopStateEvent('popstate', { state: null })); };
  const bar = document.createElement('nav'); bar.id = 'drive'; bar.setAttribute('aria-label', 'Test drive');
  const pick = (label: string, path: string, as: () => string) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = () => { bar.querySelectorAll('button').forEach((x) => x.removeAttribute('aria-current')); b.setAttribute('aria-current', 'true'); go(path, as()); }; return b; };
  const tag = document.createElement('span'); tag.textContent = 'Test drive';
  bar.append(tag, pick('Host', '/plan', () => who.host ?? ''), pick('Vendor', '/business/dashboard', () => who.shop ?? ''), pick('Driver', '/driver', () => who.driver ?? ''), pick('New vendor', '/business', () => ''), pick('New driver', '/driver', () => ''));
  document.body.append(bar);
  for (const src of JSON.parse(document.body.dataset.scripts!)) await new Promise((ok, no) => { const t = document.createElement('script'); t.src = src; t.onload = ok; t.onerror = no; document.body.append(t); });
}
main().catch((e) => { console.error(e); note.textContent = 'The preview could not start in this browser. Try Chrome or Safari on a computer.'; });
