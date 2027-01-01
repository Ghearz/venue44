import type { Leg, RunStatus } from './driving';

/** The rules for sharing a driver's position. The app and the server both read them, so they never disagree. */

/** Sharing can start this long before the driver is due at the first stop. Before that, nobody sees where they are. */
export const SHARE_EARLY_MINUTES = 90;
/** No position is kept longer than this, even if a run is never finished. */
export const LIVE_KEEP_HOURS = 12;
/** A position older than this shows as "last seen", not as live. */
export const STALE_SECONDS = 120;
/** The phone sends at most one position this often. */
export const SEND_EVERY_SECONDS = 10;
/** The shop sees this much of the trail behind the driver. The host sees only the dot. */
export const TRAIL_MINUTES = 30;

export type Viewer = 'driver' | 'shop' | 'host';
export type Point = { lat: number; lng: number };
export type Stop = Point & { kind: 'shop' | 'host'; label: string; exact: boolean };
export type Live = {
  runId: string; leg: Leg; status: RunStatus; viewer: Viewer; etaAt: string;
  /** Where the trip goes, in the order the driver drives it. */
  stops: Stop[];
  /** Whether this person is allowed to see the driver right now, and why not. */
  visible: boolean; why: string;
  driver: (Point & { accuracy: number; heading: number | null; at: string; trail: [number, number][] }) | null;
  /** Straight-line miles to the next stop. Not a route, so it only ever reads as "about". */
  milesLeft: number | null;
  sharing: boolean; consent: boolean; canShare: boolean;
};

const ACTIVE: RunStatus[] = ['taken', 'loaded', 'arrived'];
export const isActive = (status: RunStatus) => ACTIVE.includes(status);

/** When the driver may share: from a little before the first stop until the run ends. */
export function shareWindowOpen(r: { status: RunStatus; firstStopAt: string }, now = Date.now()) {
  if (r.status === 'loaded' || r.status === 'arrived') return true;
  return r.status === 'taken' && now >= Date.parse(r.firstStopAt) - SHARE_EARLY_MINUTES * 60_000;
}

/**
 * Who sees the driver. The shop, for the whole trip: it is their load and their driver.
 * The host, only while the driver is coming to them or is with them, so a host never sees where a driver was before.
 */
export function canSee(viewer: Viewer, leg: Leg, status: RunStatus) {
  if (!isActive(status)) return false;
  if (viewer !== 'host') return true;
  return leg === 'out' ? status === 'loaded' || status === 'arrived' : status === 'taken' || status === 'arrived';
}
export function hiddenBecause(viewer: Viewer, leg: Leg, status: RunStatus) {
  if (!isActive(status)) return status === 'open' ? 'No driver has taken this trip yet.' : 'This trip is over, so the map is off.';
  if (viewer === 'host') return leg === 'out' ? 'You see your driver here once your rentals are loaded and on the way.' : 'You see your driver here once they are on the way to you.';
  return '';
}

/** Miles as the crow flies. */
export function crowMiles(a: Point, b: Point) {
  const r = Math.PI / 180, h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 7918 * Math.asin(Math.sqrt(h));
}

/** The stop the driver is heading for now. Out: shop, then host. Back: host, then shop. */
export function nextStopKind(leg: Leg, status: RunStatus): 'shop' | 'host' {
  if (leg === 'out') return status === 'taken' ? 'shop' : 'host';
  return status === 'taken' || status === 'arrived' ? 'host' : 'shop';
}
