import { and, asc, desc, eq, gt, inArray, lt, notInArray, or, sql } from 'drizzle-orm';
import type { Hono } from 'hono';
import { z } from 'zod';
import { driveMinutes, LOAD_MINUTES } from '../src/shared/driving';
import { canSee, crowMiles, hiddenBecause, isActive, LIVE_KEEP_HOURS, nextStopKind, SEND_EVERY_SECONDS, shareWindowOpen, TRAIL_MINUTES, type Live, type Point, type Stop, type Viewer } from '../src/shared/live';
import { zipCity } from '../src/shared/rules';
import zips from '../src/shared/zips.json';
import { me, type Env } from './auth';
import type { DB, Deps } from './deps';
import * as s from './schema';
import { fail, limiter } from './util';

const Z = zips as unknown as Record<string, [number, number, string]>;
const uuid = (v: string) => (z.uuid().safeParse(v).success ? v : fail(404, 'We could not find that trip'));
const firstStopAt = (r: { leg: string; etaAt: string; miles: number }) => (r.leg === 'out' ? new Date(Date.parse(r.etaAt) - (driveMinutes(r.miles) + LOAD_MINUTES) * 60_000).toISOString() : r.etaAt);

/** Forgets every position of a run. Called the moment a run ends, is given up, called off or paused. */
export async function forgetRun(db: DB, runId: string) { await db.delete(s.runPositions).where(eq(s.runPositions.runId, runId)); }
/** Forgets positions of runs that are over, and anything older than LIVE_KEEP_HOURS. Runs on the jobs timer. */
export async function forgetOldPositions(db: DB) {
  const over = db.select({ id: s.runs.id }).from(s.runs).where(notInArray(s.runs.status, ['taken', 'loaded', 'arrived']));
  const gone = await db.delete(s.runPositions).where(or(lt(s.runPositions.at, sql`now() - make_interval(hours => ${LIVE_KEEP_HOURS})`), inArray(s.runPositions.runId, over))).returning({ id: s.runPositions.id });
  return gone.length;
}

/** The US Census Bureau's free address lookup. No key or account. Only street addresses are sent, never names or phone numbers. */
export const censusGeocode = async (q: string): Promise<Point | null> => {
  const u = `https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?benchmark=Public_AR_Current&format=json&address=${encodeURIComponent(q)}`;
  const r = await fetch(u, { signal: AbortSignal.timeout(6000) });
  if (!r.ok) return null;
  const j = (await r.json()) as { result?: { addressMatches?: { coordinates: { x: number; y: number } }[] } };
  const m = j.result?.addressMatches?.[0]?.coordinates;
  return m ? { lat: m.y, lng: m.x } : null;
};

/** A street address as a map point. Falls back to the middle of the ZIP, and says so. */
async function placeOf(deps: Deps, address: string, zip: string): Promise<Point & { exact: boolean }> {
  const centre = Z[zip] ? { lat: Z[zip][0], lng: Z[zip][1], exact: false } : { lat: 33.15, lng: -96.82, exact: false };
  if (!address.trim() || !deps.geocode) return centre;
  const query = `${address.trim()}, ${zipCity(zip) ?? ''}, TX ${zip}`.toLowerCase().replace(/\s+/g, ' ');
  const [hit] = await deps.db.select().from(s.places).where(eq(s.places.query, query));
  if (hit) return hit.lat != null && hit.lng != null ? { lat: hit.lat, lng: hit.lng, exact: true } : centre;
  let p: Point | null = null;
  try { p = await deps.geocode(query); } catch (e) { console.error('address lookup failed', (e as Error).message); return centre; }
  // Far from its own ZIP means the lookup picked the wrong street. Trust the ZIP instead.
  if (p && crowMiles(p, centre) > 15) p = null;
  await deps.db.insert(s.places).values({ query, lat: p?.lat ?? null, lng: p?.lng ?? null, source: 'census' }).onConflictDoNothing();
  return p ? { ...p, exact: true } : centre;
}

export function liveRoutes(app: Hono<Env>, deps: Deps) {
  const { db } = deps;
  const often = limiter(30, 60_000);
  const load = async (runId: string) => {
    const [x] = await db.select({ run: s.runs, hostId: s.orders.userId, address: s.orders.address, zip: s.orders.zip, shop: { ownerId: s.businesses.ownerId, name: s.businesses.name, address: s.businesses.address, zip: s.businesses.zip, city: s.businesses.city }, driver: { userId: s.drivers.userId, consentAt: s.drivers.locationConsentAt } })
      .from(s.runs).innerJoin(s.bookings, eq(s.bookings.id, s.runs.bookingId)).innerJoin(s.orders, eq(s.orders.id, s.bookings.orderId)).innerJoin(s.businesses, eq(s.businesses.id, s.bookings.businessId)).leftJoin(s.drivers, eq(s.drivers.id, s.runs.driverId))
      .where(eq(s.runs.id, uuid(runId)));
    return x;
  };
  type Loaded = NonNullable<Awaited<ReturnType<typeof load>>>;
  const viewerOf = (x: Loaded, userId: string): Viewer | null => (x.driver?.userId === userId ? 'driver' : x.shop.ownerId === userId ? 'shop' : x.hostId === userId ? 'host' : null);
  const ownRun = async (userId: string, runId: string) => { const x = await load(runId); return x && x.driver?.userId === userId ? x : fail(404, 'We could not find that run'); };

  /** The driver says yes, or takes it back. Taking it back stops every run's sharing at once. */
  app.post('/driver/location/consent', async (c) => {
    const u = me(c), { yes } = z.object({ yes: z.boolean() }).parse(await c.req.json());
    const [d] = await db.update(s.drivers).set({ locationConsentAt: yes ? new Date().toISOString() : null }).where(eq(s.drivers.userId, u.id)).returning();
    if (!d) fail(404, 'You have not signed up to drive yet');
    if (!yes) { const mine = db.select({ id: s.runs.id }).from(s.runs).where(eq(s.runs.driverId, d.id)); await db.delete(s.runPositions).where(inArray(s.runPositions.runId, mine)); }
    return c.json({ consent: yes });
  });

  app.post('/driver/runs/:id/position', async (c) => {
    const u = me(c), x = await ownRun(u.id, c.req.param('id'));
    if (!x.driver?.consentAt) fail(403, 'Turn on location sharing first');
    if (!isActive(x.run.status)) fail(409, 'This run is over, so your location is not shared');
    if (!shareWindowOpen({ status: x.run.status, firstStopAt: firstStopAt(x.run) })) fail(409, 'Sharing starts 90 minutes before your first stop');
    if (!often(x.run.id)) return c.json({ kept: false }, 202);
    const b = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), accuracy: z.number().min(0).max(100_000), heading: z.number().min(0).max(360).nullable().default(null), speed: z.number().min(0).max(100).nullable().default(null) }).parse(await c.req.json());
    // A fix that could be anywhere in town is worse than none.
    if (b.accuracy > 1500) return c.json({ kept: false }, 202);
    const [last] = await db.select({ at: s.runPositions.at }).from(s.runPositions).where(eq(s.runPositions.runId, x.run.id)).orderBy(desc(s.runPositions.at)).limit(1);
    if (last && Date.now() - Date.parse(last.at) < (SEND_EVERY_SECONDS - 3) * 1000) return c.json({ kept: false }, 202);
    await db.insert(s.runPositions).values({ runId: x.run.id, ...b, at: new Date().toISOString() });
    return c.json({ kept: true }, 201);
  });
  /** The driver pauses. What was shared for this run is forgotten at once. */
  app.delete('/driver/runs/:id/position', async (c) => {
    const x = await ownRun(me(c).id, c.req.param('id'));
    await forgetRun(db, x.run.id);
    return c.json({ sharing: false });
  });

  app.get('/live/:id', async (c) => {
    const u = me(c), x = await load(c.req.param('id')), viewer = x ? viewerOf(x, u.id) : null;
    if (!x || !viewer) return fail(404, 'We could not find that trip');
    const r = x.run;
    // A host is not shown the shop's street, only its part of town. Everyone else already has both addresses.
    const shopAt = await placeOf(deps, viewer === 'host' ? '' : x.shop.address, x.shop.zip), hostAt = await placeOf(deps, x.address, x.zip);
    const shop: Stop = { kind: 'shop', label: x.shop.name, ...shopAt }, host: Stop = { kind: 'host', label: viewer === 'host' ? 'Your event' : zipCity(x.zip) ?? 'The event', ...hostAt };
    const stops = r.leg === 'out' ? [shop, host] : [host, shop];
    const visible = canSee(viewer, r.leg, r.status);
    let driver: Live['driver'] = null;
    if (visible) {
      const rows = await db.select({ lat: s.runPositions.lat, lng: s.runPositions.lng, accuracy: s.runPositions.accuracy, heading: s.runPositions.heading, at: s.runPositions.at }).from(s.runPositions)
        .where(and(eq(s.runPositions.runId, r.id), gt(s.runPositions.at, sql`now() - make_interval(mins => ${TRAIL_MINUTES})`))).orderBy(asc(s.runPositions.at));
      const last = rows.at(-1);
      if (last) {
        const step = Math.max(1, Math.ceil(rows.length / 180));
        driver = { ...last, trail: viewer === 'host' ? [] : rows.filter((_, i) => i % step === 0 || i === rows.length - 1).map((p) => [p.lng, p.lat]) };
      }
    }
    const next = stops.find((p) => p.kind === nextStopKind(r.leg, r.status))!;
    const out: Live = {
      runId: r.id, leg: r.leg, status: r.status, viewer, etaAt: r.etaAt, stops, visible, why: visible ? '' : hiddenBecause(viewer, r.leg, r.status), driver,
      milesLeft: driver ? Math.round(crowMiles(driver, next) * 10) / 10 : null,
      sharing: Boolean(driver), consent: Boolean(x.driver?.consentAt), canShare: viewer === 'driver' && isActive(r.status) && shareWindowOpen({ status: r.status, firstStopAt: firstStopAt(r) }),
    };
    if (viewer !== 'driver') { out.consent = false; out.canShare = false; }
    return c.json(out);
  });
}
