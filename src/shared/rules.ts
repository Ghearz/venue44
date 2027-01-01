import zips from './zips.json';
import { INSURED_CATEGORIES, LAUNCH_RADIUS, LAUNCH_ZIP, TAX_RATE, TIERS, type TierId } from './catalog';

const Z = zips as unknown as Record<string, [number, number, string]>;
export const zipCity = (zip: string) => Z[zip]?.[2] ?? null;

export function miles(a: string, b: string): number | null {
  const p = Z[a], q = Z[b];
  if (!p || !q) return null;
  const r = Math.PI / 180;
  const h = Math.sin(((q[0] - p[0]) * r) / 2) ** 2 + Math.cos(p[0] * r) * Math.cos(q[0] * r) * Math.sin(((q[1] - p[1]) * r) / 2) ** 2;
  return Math.round(7918 * Math.asin(Math.sqrt(h)) * 10) / 10;
}

export const money = (cents: number) =>
  (cents < 0 ? '-' : '') + '$' + (Math.abs(cents) / 100).toLocaleString('en-US', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 });

/* ---------- Is this request a real fit for this business? ---------- */
export type FitCheck = { key: 'date' | 'distance' | 'guests' | 'budget' | 'limit'; ok: boolean; text: string };
export type FitInput = {
  request: { date: string; guests: number; zip: string; budgetCents: number };
  business: { zip: string; radiusMiles: number; minGuests: number | null; maxGuests: number | null; priceFromCents: number | null; priceUnit: string; blockedDates: string[] };
  today: string;
};
/** The least this job could cost, so a request below it never reaches the business. */
export const startingPrice = (b: FitInput['business'], guests: number) => (b.priceFromCents ?? 0) * (b.priceUnit === 'guest' ? guests : 1);

export function checkFit({ request: r, business: b, today }: FitInput): FitCheck[] {
  const d = miles(r.zip, b.zip);
  const start = startingPrice(b, r.guests);
  const past = r.date < today;
  const blocked = b.blockedDates.includes(r.date);
  const tooMany = b.maxGuests != null && r.guests > b.maxGuests;
  const tooFew = b.minGuests != null && r.guests < b.minGuests;
  return [
    { key: 'date', ok: !past && !blocked, text: past ? 'That date has passed' : blocked ? 'Not free on your date' : 'Date looks open' },
    { key: 'distance', ok: d != null && d <= b.radiusMiles, text: d == null ? 'ZIP is outside North Texas' : d <= b.radiusMiles ? `${Math.round(d)} miles away` : `${Math.round(d)} miles away, travels ${b.radiusMiles}` },
    { key: 'guests', ok: !tooMany && !tooFew, text: tooMany ? `Holds up to ${b.maxGuests}` : tooFew ? `Needs at least ${b.minGuests} guests` : `Fits ${r.guests} guests` },
    { key: 'budget', ok: start <= r.budgetCents, text: start <= r.budgetCents ? 'In your budget' : `Starts at ${money(start)}` },
  ];
}
export const fits = (checks: FitCheck[]) => checks.every((c) => c.ok);

/* ---------- Can this business go live? ---------- */
export type SignupCheck = { kind: 'area' | 'duplicate' | 'permit' | 'insurance' | 'profile'; result: 'pass' | 'flag' | 'skip'; detail: string };
export type PermitLookup = { found: boolean; active: boolean; name: string } | 'unavailable';

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 1 && !['llc', 'inc', 'co', 'the', 'and', 'company', 'corp', 'ltd', 'lp', 'of'].includes(w));
export const namesMatch = (a: string, b: string) => { const B = new Set(words(b)); return words(a).some((w) => B.has(w)); };

export function checkSignup(b: { name: string; zip: string; category: string; about: string; phone: string; permitNo: string; insuranceExpires: string | null; insuranceDocId: string | null; insuranceVerified: boolean }, ctx: { duplicate: boolean; permit: PermitLookup; today: string }): SignupCheck[] {
  const d = miles(LAUNCH_ZIP, b.zip);
  const out: SignupCheck[] = [];
  out.push(d != null && d <= LAUNCH_RADIUS
    ? { kind: 'area', result: 'pass', detail: `${zipCity(b.zip)} is inside the launch area` }
    : { kind: 'area', result: 'flag', detail: 'Outside the Frisco launch area, so you are on the waiting list' });
  out.push(b.about.trim().length >= 40 && b.phone.replace(/\D/g, '').length >= 10
    ? { kind: 'profile', result: 'pass', detail: 'Description and phone number are filled in' }
    : { kind: 'profile', result: 'flag', detail: 'Add a phone number and at least a sentence or two about your business' });
  out.push(ctx.duplicate
    ? { kind: 'duplicate', result: 'flag', detail: 'A business with this name and ZIP is already listed' }
    : { kind: 'duplicate', result: 'pass', detail: 'No other listing matches yours' });
  if (!b.permitNo) out.push({ kind: 'permit', result: 'skip', detail: 'No sales tax permit number given. Sole owners without one can still list.' });
  else if (ctx.permit === 'unavailable') out.push({ kind: 'permit', result: 'flag', detail: 'We could not reach the Texas Comptroller lookup, so a person will check your permit' });
  else if (!ctx.permit.found) out.push({ kind: 'permit', result: 'flag', detail: 'The Texas Comptroller has no permit with that number' });
  else if (!ctx.permit.active) out.push({ kind: 'permit', result: 'flag', detail: 'That sales tax permit is inactive' });
  else if (!namesMatch(b.name, ctx.permit.name)) out.push({ kind: 'permit', result: 'flag', detail: `That permit belongs to ${ctx.permit.name}` });
  else out.push({ kind: 'permit', result: 'pass', detail: 'Active Texas sales tax permit' });
  const needs = INSURED_CATEGORIES.includes(b.category);
  if (!b.insuranceDocId) out.push(needs
    ? { kind: 'insurance', result: 'flag', detail: 'Food and drink businesses need a liability certificate on file' }
    : { kind: 'insurance', result: 'skip', detail: 'No certificate uploaded. You can add one later.' });
  else if (!b.insuranceExpires || b.insuranceExpires < ctx.today) out.push({ kind: 'insurance', result: 'flag', detail: 'The certificate has expired or has no end date' });
  else if (b.insuranceVerified) out.push({ kind: 'insurance', result: 'pass', detail: 'Certificate checked and current' });
  else out.push({ kind: 'insurance', result: needs ? 'flag' : 'skip', detail: 'Certificate received. A person confirms it before “Insurance on file” shows.' });
  return out;
}
export const signupStatus = (checks: SignupCheck[]): 'live' | 'review' | 'waitlist' =>
  checks.some((c) => c.kind === 'area' && c.result === 'flag') ? 'waitlist' : checks.some((c) => c.result === 'flag') ? 'review' : 'live';

/* ---------- Who gets what from a booking ---------- */
export const tax = (cents: number, rate = TAX_RATE) => Math.round(cents * rate);
export const cardCost = (chargedCents: number) => Math.round(chargedCents * 0.029);
export function split(o: { tier: TierId; itemsCents: number; deliveryCents: number; taxCents: number; shareOfFixed: number }) {
  const gross = o.itemsCents + o.deliveryCents;
  const rate = TIERS[o.tier].feeRate;
  const fee = Math.round(gross * rate);
  const card = o.tier === 'premium' ? cardCost(gross + o.taxCents) + o.shareOfFixed : 0;
  return { feeRate: rate, feeCents: fee, cardCostCents: card, payoutCents: Math.max(0, gross - fee - card) };
}

/* ---------- Dates, always in Frisco time ---------- */
export const ZONE = 'America/Chicago';
export const todayCentral = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(now);
export function centralToUtc(date: string, time: string): Date {
  const guess = new Date(`${date}T${time}:00Z`);
  const offset = (at: Date) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: ZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(at).map((x) => [x.type, x.value]));
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - at.getTime();
  };
  const first = new Date(guess.getTime() - offset(guess));
  return new Date(guess.getTime() - offset(first));
}
export const addDays = (date: string, n: number) => { const d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const prettyDate = (date: string, o: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric', year: 'numeric' }) => new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', ...o });
export const prettyWhen = (iso: string) => new Date(iso).toLocaleString('en-US', { timeZone: ZONE, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const clock = (time: string) => { const [h, m] = time.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
