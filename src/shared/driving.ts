// What the app and the server must agree on about deliveries.
import { LAUNCH_RADIUS, LAUNCH_ZIP } from './catalog';
import { miles, zipCity, type SignupCheck } from './rules';

export const VEHICLES = [
  { id: 'car', label: 'Car or SUV', fits: 'Letters, linens, a few chairs' },
  { id: 'van', label: 'Cargo van or pickup', fits: 'Up to 120 chairs or 20 tables' },
  { id: 'truck', label: 'Box truck', fits: 'Tents, bounce houses, full events' },
] as const;
export type Vehicle = (typeof VEHICLES)[number]['id'];
export const vehicleIds = VEHICLES.map((v) => v.id) as [Vehicle, ...Vehicle[]];
export const vehicleLabel = (id: string) => VEHICLES.find((v) => v.id === id)?.label ?? id;
const size = (v: string) => vehicleIds.indexOf(v as Vehicle);
/** A bigger vehicle can always take a smaller load. */
export const carries = (has: string, needs: string) => size(has) >= size(needs);

export type Leg = 'out' | 'back';
export type RunStatus = 'open' | 'taken' | 'loaded' | 'arrived' | 'done' | 'cancelled' | 'missed';
export const ACTIVE: RunStatus[] = ['open', 'taken', 'loaded', 'arrived'];
/** Out: load at the shop, arrive, set up. Back: arrive at the event, load up, return to the shop. */
const ORDER: Record<Leg, RunStatus[]> = { out: ['taken', 'loaded', 'arrived', 'done'], back: ['taken', 'arrived', 'loaded', 'done'] };
export const nextStep = (leg: Leg, at: RunStatus): RunStatus | null => { const i = ORDER[leg].indexOf(at); return i < 0 ? null : ORDER[leg][i + 1] ?? null; };

/** A planning estimate from straight-line miles, until live traffic is connected. */
export const driveMinutes = (m: number) => Math.round(8 + m * 2.3);
export const LOAD_MINUTES = 30;
const BASE: Record<Vehicle, number> = { car: 2500, van: 3500, truck: 6500 };
/** A starting point for what a shop offers. The shop can change it. */
export const suggestPay = (m: number, vehicle: Vehicle, crew: number) => Math.round((BASE[vehicle] + m * 175 + (crew - 1) * 3000) / 500) * 500;
export const MIN_PAY = 1500;

export type DriverFacts = { zip: string; phone: string; licenseDocId: string | null; insuranceDocId: string | null; insuranceExpires: string | null; docsVerified: boolean };
/** In test mode, papers are not needed, so the whole flow can be tried in a minute. */
export function checkDriver(d: DriverFacts, today: string, test: boolean): SignupCheck[] {
  const m = miles(LAUNCH_ZIP, d.zip), near = m != null && m <= LAUNCH_RADIUS;
  const papers = d.licenseDocId && d.insuranceDocId, current = Boolean(d.insuranceExpires && d.insuranceExpires >= today);
  return [
    { kind: 'area', result: near ? 'pass' : 'flag', detail: near ? `${zipCity(d.zip)} is inside the launch area` : 'Outside the Frisco launch area, so you are on the waiting list' },
    { kind: 'profile', result: d.phone.replace(/\D/g, '').length >= 10 ? 'pass' : 'flag', detail: d.phone.replace(/\D/g, '').length >= 10 ? 'Phone number is filled in' : 'Add a phone number, so shops and hosts can reach you on the day' },
    { kind: 'insurance', result: papers && current && d.docsVerified ? 'pass' : test ? 'skip' : 'flag', detail: !papers ? (test ? 'Test mode: license and insurance are not checked yet' : 'Upload your driver’s license and vehicle insurance') : !current ? 'Your vehicle insurance has expired or has no end date' : d.docsVerified ? 'License and vehicle insurance checked' : 'Papers received. A person checks them before your first run.' },
  ];
}

/** "120 white folding chairs", "1 photo booth", "12 six-foot tables, brick pattern". */
export function counted(l: { name: string; quantity: number }) {
  const [head, ...rest] = l.name.split(','), low = /^[A-Z][a-z]/.test(head) ? head[0].toLowerCase() + head.slice(1) : head;
  return `${l.quantity} ${low}${l.quantity > 1 && /[a-rt-z]$/i.test(low) ? (/(ch|sh|x)$/.test(low) ? 'es' : 's') : ''}${rest.length ? `,${rest.join(',')}` : ''}`;
}
