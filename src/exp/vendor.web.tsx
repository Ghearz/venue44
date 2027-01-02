/* The business side in the design kit's look: intro, a three-step listing, the rental desk, bookings with the
   24-hour answer, posting a run to drivers, inventory and plans. Everything reads and writes the real /business API. */
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { api, useApi } from '../lib/api';
import { useSession } from '../lib/session';
import { CATEGORIES, categoryLabel, ITEM_CATEGORIES, RIDE_CATEGORIES, TIERS, type TierId } from '../shared/catalog';
import { counted, suggestPay, VEHICLES, vehicleLabel, MIN_PAY, type Leg, type Vehicle } from '../shared/driving';
import { miles, prettyWhen, todayCentral } from '../shared/rules';
import { dayName, dayOf, hmFull } from '../ui/day';
import { useLive } from '../ui/live';
import { LiveMap } from '../ui/livemap';
import type { Mine } from '../ui/business';
import { blank, type Draft } from '../ui/profile';
import { promised, type Booking, type Trip } from '../ui/trips';
import { choose } from '../ui/upload';
import { useScreen } from './frame.web';
import { Actions, BackBar, Btn, Detail, Err, Facts, Field, fmt, Form, goTo, Grid, Icon, Item, money, Note, Select, Stack, Stat, Title } from './ui.web';

type Lead = { id: string; status: string; quoteCents: number | null; customer: string; category: string; details: string; date: string; guests: number; city: string; budgetCents: number };
type It = { id?: string; name: string; category: string; description: string; priceCents: number; unit: string; quantity: number; bufferHours: number; photo: string; active: boolean };
const pct = (r: number) => `${Math.round(r * 100)}%`;
const tierLine = (id: TierId) => { const t = TIERS[id]; return `${t.monthly ? money(t.monthly) : '$0'} / month · ${id === 'premium' ? '0% + card costs' : pct(t.feeRate)} · ${t.leads === Infinity ? 'All matching requests' : `${t.leads} requests monthly`} · ${t.items === Infinity ? 'Unlimited' : t.items} items`; };
const what = (b: Booking) => { const l = b.lines[0]; return !l ? 'Rental' : b.lines.length > 1 ? `${counted(l)} and ${b.lines.length - 1} more` : counted(l); };
const window2 = (iso: string, mins = 60) => `${hmFull(iso).replace(/\s?[AP]M$/, '')}–${hmFull(new Date(Date.parse(iso) + mins * 60_000).toISOString())}`;
const going = ['open', 'taken', 'loaded', 'arrived'];
const tripWord = (r: Trip) => { const who = r.driver?.company || r.driver?.name; return r.status === 'open' ? 'Run posted · waiting for a driver' : r.status === 'taken' ? `Driver assigned · ${who}` : r.status === 'loaded' ? `${who} · on the way` : r.status === 'arrived' ? `${who} · there now` : r.status === 'done' ? (r.leg === 'out' ? 'Delivered · photo received' : 'Returned to the shop') : r.status === 'missed' ? 'Not finished in time' : 'Called off'; };
const dollarsOf = (v: string) => Math.round(Number(String(v).replace(/[^\d.]/g, '')) * 100) || 0;
const int = (v: string) => (v === '' || v == null ? null : Number(String(v).replace(/\D/g, '')) || null);

/** Loads the owner's business; people without one are pointed to the listing. */
function useMine() {
  const { ready, user, business } = useSession();
  const b = useApi<Mine>(business ? '/business' : null);
  return { ready, user, has: Boolean(business), b };
}
function NoBusiness({ user }: { user: unknown }) {
  return <><Title k="Business" t="List your business first." d="It’s free, and takes about five minutes." /><Actions><Btn to={user ? '/business/join' : '/sign-in?next=/business/join'}>Build my listing</Btn></Actions></>;
}
const Loading = ({ k }: { k: string }) => <div className="loading"><Title k={k} t="Opening your desk" /></div>;

/* ---------- Intro ---------- */
export function Intro() {
  const { ready, user, business } = useSession(), { view } = useLocalSearchParams<{ view?: string }>();
  useScreen(view === 'plans' ? 'vplans-public' : 'vintro', ready);
  if (view === 'plans') return <>
    <BackBar to="/business" num="Business · Plans" />
    <Title k="Pricing" t="Choose your listing." d="Fees apply to rentals booked and paid on Venue 44. Jobs you win with a quote are paid directly to you, with no fee." />
    <Stack>{(['listed', 'pro', 'premium'] as TierId[]).map((id) => <Detail key={id} icon={id === 'listed' ? 'check' : 'circle'} t={TIERS[id].name} d={tierLine(id)} />)}</Stack>
    <Actions><Btn to={business ? '/business/membership' : user ? '/business/join' : '/sign-in?next=/business/join'}>{business ? 'Change my plan' : 'Start on Listed, free'}</Btn></Actions>
    <Note>You can switch plans from your desk at any time. New fees apply to bookings made after you switch.</Note>
  </>;
  return <>
    <Title k="For Frisco businesses" t="Get requests that fit." d="Set the dates, area and group sizes you can serve. See what a request includes before you spend time quoting." />
    <Stack>
      <Detail icon="Host" t="Set your limits" d="Block dates and define your service area." />
      <Detail icon="chair" t="Show your stock" d="List items, prices and quantities." />
      <Detail icon="quote" t="Choose how you earn" d="Quote jobs are paid directly. Rental fees vary by plan." />
    </Stack>
    <Actions>{business ? <Btn to="/business/dashboard">Open my desk</Btn> : <Btn to={user ? '/business/join' : '/sign-in?next=/business/join'}>Build my listing</Btn>}<Btn kind="link" to="/business?view=plans">Compare plans</Btn></Actions>
  </>;
}

/* ---------- Listing, three steps ---------- */
const SAY = { live: ['You’re live.', 'Customers around Frisco can find you now.'], review: ['Ready for review.', 'A person needs to look at the items below. We’ll email you when you’re live.'], waitlist: ['You’re on the waitlist.', 'We’re opening around Frisco first. Your listing stays private until your area opens.'] } as const;
export function Paper({ label, done, pdf, isPrivate, onDone }: { label: string; done: string; pdf: boolean; isPrivate: boolean; onDone: (f: { id: string; url: string; name: string }) => void }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const pick = async () => { setErr(''); try { const f = await choose(pdf); if (!f) return; setBusy(true); if (isPrivate) f.append('private', '1'); onDone(await api<{ id: string; url: string; name: string }>('/files', { body: f })); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); } };
  return <button type="button" className="item" onClick={pick} disabled={busy} aria-busy={busy || undefined}><Icon k={done ? 'check' : 'photo'} size={22} /><span><strong>{label}</strong><small>{err || (busy ? 'Uploading…' : done || (isPrivate ? 'Photo or PDF. Only Venue 44 staff can open it.' : 'Use only photos you have the right to share.'))}</small></span><Icon k="right" size={17} /></button>;
}
export function Join() {
  const { ready, user, business, refresh } = useSession();
  const [d, setD] = useState<Draft>({ ...blank, category: 'rentals' }), [step, setStep] = useState(0), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [res, setRes] = useState<{ status: keyof typeof SAY; slug: string; checks: Mine['checks'] } | null>(null), [files, setFiles] = useState({ cover: '', cert: '' });
  useScreen(res ? 'vjoined' : `vjoin${step}`, ready);
  if (ready && !user) return <><Title k="Business · 01 / 03" t="First, sign in." d="Your listing belongs to your account." /><Actions><Btn to="/sign-in?next=/business/join">Sign in or join</Btn></Actions></>;
  if (res) return <>
    <Title k="Listing checks" t={SAY[res.status][0]} d={`${d.name} · ${TIERS.listed.name}`} />
    <Stack>{res.checks.map((c) => <Detail key={c.kind} icon={c.result === 'flag' ? 'clock' : c.result === 'skip' ? 'circle' : 'check'} t={c.result === 'flag' ? 'Needs you' : c.result === 'skip' ? 'Not checked yet' : 'Done'} d={c.detail} />)}</Stack>
    <Actions><Btn to="/business/dashboard">Open my desk</Btn>{res.status === 'live' ? <Btn kind="link" to={`/b/${res.slug}`}>See my page</Btn> : null}</Actions>
    <Note>Food listings need an insurance review. Bounce houses stay unavailable until their paperwork clears.</Note>
  </>;
  if (business) return <><Title k="Business" t={`${business.name} is already here.`} /><Actions><Btn to="/business/dashboard">Open my desk</Btn></Actions></>;
  const merge = (x: Partial<Draft>) => setD((o) => ({ ...o, ...x }));
  const submit = async (v: Record<string, string>) => {
    setErr('');
    if (step === 0) { if (v.name.trim().length < 2) return setErr('Add your business name'); if (!/^\d{5}$/.test(v.zip)) return setErr('Enter a five-digit ZIP'); if ((v.about ?? '').trim().length < 40) return setErr('Tell customers a sentence or two about what you do'); merge({ name: v.name.trim(), category: v.category as Draft['category'], zip: v.zip, phone: v.phone, tagline: v.tagline, about: v.about.trim() }); return setStep(1); }
    if (step === 1) {
      const radius = int(v.radius) ?? 0, min = int(v.min), max = int(v.max);
      if (!radius) return setErr('How far do you travel? Enter at least 1 mile.');
      if (min && max && min > max) return setErr('The smallest party can’t be larger than the biggest');
      merge({ radiusMiles: radius, minGuests: min, maxGuests: max, priceFromCents: dollarsOf(v.price) || null, priceUnit: v.unit, offersDelivery: v.how !== 'pickup', offersPickup: v.how !== 'delivery' }); return setStep(2);
    }
    if (v.permit && !/^\d{11}$/.test(v.permit)) return setErr('A Texas taxpayer number has 11 digits');
    if (d.insuranceDocId && !v.expires) return setErr('Add the date your certificate expires');
    const body = { ...d, permitNo: v.permit ?? '', insuranceExpires: d.insuranceDocId ? v.expires : null };
    setBusy(true);
    try { const r = await api<typeof res & object>('/business', { body }); setRes(r); void refresh(); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  if (step === 0) return <>
    <BackBar to="/business" num="Business · 01 / 03" />
    <Title k="Business profile" t="Where do you work?" d="Your phone is shared only after a booking." />
    <Form key="s0" onSubmit={submit} action="Set your limits" error={err}>
      <Field t="Business name" name="name" value={d.name} maxLength={80} full autoComplete="organization" />
      <Select t="What do you do?" name="category" value={d.category} options={CATEGORIES.map((c) => [c.id, c.label] as [string, string])} />
      <Field t="Business ZIP" name="zip" value={d.zip} inputMode="numeric" maxLength={5} pattern="\d{5}" title="Five digits" />
      <Field t="Phone" name="phone" value={d.phone} type="tel" autoComplete="tel" />
      <Field t="One line about you" name="tagline" value={d.tagline} maxLength={120} full required={false} placeholder="Tables, chairs and tents, set up for you" />
      <label className="full">More about you<textarea name="about" defaultValue={d.about} maxLength={2000} rows={3} required placeholder="What you do, what comes with it, and how far you travel." /></label>
    </Form>
  </>;
  if (step === 1) return <>
    <BackBar onBack={() => setStep(0)} num="Business · 02 / 03" />
    <Title k="Jobs you take" t="Set your limits." d="We only send you requests that fit these numbers." />
    <Form key="s1" onSubmit={submit} action="Add paperwork" error={err}>
      <Field t="Travel up to (miles)" name="radius" value={d.radiusMiles} type="number" min={1} max={200} inputMode="numeric" full />
      <Field t="Smallest party" name="min" value={d.minGuests ?? ''} type="number" min={1} inputMode="numeric" required={false} />
      <Field t="Biggest party" name="max" value={d.maxGuests ?? ''} type="number" min={1} inputMode="numeric" required={false} />
      <Field t="Prices start at ($)" name="price" value={d.priceFromCents ? d.priceFromCents / 100 : ''} inputMode="decimal" pattern="\d+(\.\d{1,2})?" title="Dollars, like 250" required={false} />
      <Select t="Per" name="unit" value={d.priceUnit} full={false} options={['event', 'hour', 'day', 'guest', 'item']} />
      {d.category === 'rentals' ? <Select t="How customers get it" name="how" value="both" options={[['both', 'Delivery or pickup'], ['delivery', 'We deliver only'], ['pickup', 'Customers pick up only']]} /> : null}
    </Form>
  </>;
  return <>
    <BackBar onBack={() => setStep(1)} num="Business · 03 / 03" />
    <Title k="Paperwork" t="Checks before you go live." d="Most businesses go live right away. We check your area and look up your Texas sales tax permit if you have one." />
    <Stack>
      <Paper label="Cover photo" pdf={false} isPrivate={false} done={files.cover} onDone={(f) => { merge({ photos: [f.url] }); setFiles((o) => ({ ...o, cover: `${f.name} · Your cover photo` })); }} />
      <Paper label={`Liability insurance${d.category === 'food' ? '' : ' (optional)'}`} pdf isPrivate done={files.cert} onDone={(f) => { merge({ insuranceDocId: f.id }); setFiles((o) => ({ ...o, cert: `${f.name} · Only Venue 44 staff can open it` })); }} />
    </Stack>
    <Form key="s2" onSubmit={submit} action="List my business" busy={busy} error={err}>
      <Field t="Texas taxpayer number" name="permit" value={d.permitNo} inputMode="numeric" maxLength={11} full required={false} placeholder="11 digits, or leave blank" />
      {d.insuranceDocId ? <Field t="Certificate expires on" name="expires" type="date" min={todayCentral()} full /> : null}
    </Form>
  </>;
}

/* ---------- The rental desk ---------- */
export function Desk() {
  const { ready, user, has, b } = useMine(), { meta } = useSession();
  const book = useApi<{ bookings: Booking[] }>(has ? '/business/bookings' : null), asks = useApi<{ leads: Lead[] }>(has ? '/business/leads' : null), [payErr, setPayErr] = useState(''), [paying, setPaying] = useState(false);
  const loaded = Boolean(b.data && book.data && asks.data), err = b.error || book.error || asks.error;
  useScreen('desk', ready && (!has || loaded || Boolean(err)));
  if (ready && !has) return <NoBusiness user={user} />;
  if (!loaded) return err ? <><Title k="Rental desk" t="We couldn’t open your desk." d={err.message} /><Actions><Btn onClick={() => { void b.reload(); void book.reload(); void asks.reload(); }}>Try again</Btn></Actions></> : <Loading k="Rental desk" />;
  const m = b.data!, s = m.stats, t = TIERS[m.tier], all = book.data!.bookings, leads = asks.data!.leads;
  const waiting = all.filter((x) => x.status === 'requested'), fresh = leads.filter((l) => l.status === 'new');
  const upcoming = all.filter((x) => ['accepted', 'out'].includes(x.status));
  const flags = m.checks.filter((x) => x.result === 'flag');
  const needs = waiting.length + fresh.length;
  const pay = async () => { setPayErr(''); setPaying(true); try { const r = await api<{ url: string }>('/business/payouts', { method: 'POST' }); location.assign(r.url); } catch (x) { setPayErr((x as Error).message); } finally { setPaying(false); } };
  return <>
    <Title k={`Rental desk · ${t.name}`} t={m.name} d={`${m.city} · ${fmt(todayCentral(), true)}${needs ? ` · ${needs === 1 ? 'One answer needed' : `${needs} answers needed`}` : ''}`} />
    <Grid>
      <Stat a="Requests" b={t.leads === Infinity ? s.month : `${s.month} / ${t.leads + m.leadCredits}`} />
      <Stat a="Upcoming" b={s.upcoming} />
      <Stat a="This month" b={money(s.monthCents)} />
    </Grid>
    {m.status !== 'live' ? <Stack>{m.status === 'suspended' ? <Detail icon="clock" t="Your page is off Venue 44" d="Contact us if you think this is a mistake." /> : m.status === 'waitlist' ? <Detail icon="clock" t="On the waitlist" d="Your listing stays private until your area opens." /> : flags.map((x) => <Item key={x.kind} to="/business/profile" icon="clock" t="Before you go live" d={x.detail} />)}</Stack> : null}
    <Stack>
      {waiting.map((x) => <Item key={x.id} to={`/business/bookings?b=${x.id}`} icon="Host" className="hot" t={`Review rental · answer by ${x.confirmBy ? prettyWhen(x.confirmBy) : 'tomorrow'}`} d={`${x.customer} · ${what(x)} · ${dayName(x.startAt)} · ${money(x.payoutCents)}`} />)}
      {upcoming.map((x) => { const live = x.runs.filter((r) => r.status !== 'cancelled'), needsDriver = x.how === 'delivery' && !live.some((r) => r.leg === 'out') && x.status === 'accepted';
        return <Item key={x.id} to={`/business/bookings?b=${x.id}${needsDriver ? '&view=post' : ''}`} icon="Driver" className={needsDriver && !waiting.length ? 'hot' : ''} t={needsDriver ? 'Post a run' : live.length ? tripWord(live.find((r) => going.includes(r.status)) ?? live[live.length - 1]) : x.how === 'delivery' ? 'You deliver' : 'Customer picks up'} d={`${what(x)} · ${x.customer} · ${dayName(x.startAt)} ${hmFull(x.startAt)}`} />; })}
      {fresh.slice(0, 4).map((l) => <Item key={l.id} to={`/business/leads/${l.id}`} icon="quote" t={`Quote a request · ${categoryLabel(l.category)} for ${l.guests}`} d={`${l.customer} · ${l.city} · ${fmt(l.date)} · Budget ${money(l.budgetCents)}`} />)}
      {!needs && !upcoming.length ? <Detail icon="check" t="Nothing waiting on you" d="New requests show up here and in your email." /> : null}
      <Item to="/business/items" icon="chair" t="Inventory" d="Items, prices and quantities" />
      <Item to="/business/membership" icon="Vendor" t="Membership & fees" d={`${t.name} · ${m.tier === 'premium' ? '0% + card costs' : `${pct(t.feeRate)} of paid rentals`}`} />
      {m.payoutsReady ? <Detail icon="check" t="Getting paid" d="Your bank account is connected." /> : meta.paymentsOn ? <Item onClick={pay} icon="clock" t={m.connected ? 'Finish bank setup' : 'Connect my bank'} d={paying ? 'Opening Stripe…' : 'So customers can book and pay for your rentals.'} /> : <Detail icon="clock" t="Getting paid" d="Online payments aren’t switched on yet. Quote jobs are paid directly to you." />}
    </Stack>
    <Err>{payErr}</Err>
    <Actions><Btn to="/business/bookings">All bookings</Btn><Btn kind="link" to="/business/profile">Edit listing</Btn><Btn kind="link" to={`/b/${m.slug}`}>See my page</Btn></Actions>
  </>;
}

/* ---------- Bookings: the list, the 24-hour answer, the delivery, posting a run ---------- */
export function Bookings() {
  const { ready, user, has } = useMine(), q = useLocalSearchParams<{ b?: string; view?: string; show?: string }>();
  const list = useApi<{ shopZip: string; bookings: Booking[] }>(has ? '/business/bookings' : null), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const b = q.b ? list.data?.bookings.find((x) => x.id === q.b) : undefined;
  const watching = b?.runs.find((r) => ['taken', 'loaded', 'arrived'].includes(r.status));
  const live = useLive(watching?.id ?? null);
  useScreen(q.b ? `booking-${b?.status ?? ''}-${q.view ?? ''}` : `bookings-${q.show ?? 'open'}`, ready && (!has || Boolean(list.data || list.error)));
  if (ready && !has) return <NoBusiness user={user} />;
  if (!list.data) return list.error ? <><Title k="Bookings" t="We couldn’t load your bookings." d={list.error.message} /><Actions><Btn onClick={() => void list.reload()}>Try again</Btn></Actions></> : <Loading k="Bookings" />;
  const run = async (f: () => Promise<unknown>, then?: string) => { setErr(''); setBusy(true); try { await f(); await list.reload(); if (then) goTo(then, 'replace'); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); } };
  const act = (id: string, action: string, then?: string) => run(() => api(`/business/bookings/${id}`, { body: { action } }), then);

  if (!q.b) {
    const open = (x: Booking) => ['requested', 'accepted', 'out'].includes(x.status), past = q.show === 'past', rows = list.data.bookings.filter((x) => (past ? !open(x) : open(x)));
    return <>
      <BackBar to="/business/dashboard" num="Business · Bookings" />
      <Title k={past ? 'Past bookings' : 'Open bookings'} t={rows.length ? `${rows.length === 1 ? 'One booking' : `${rows.length} bookings`}.` : past ? 'Nothing past yet.' : 'No open bookings.'} d={past ? 'Returned, paid out, declined and refunded.' : 'Accept within 24 hours. Deliver it yourself, or post it to a driver.'} />
      <Stack>{rows.map((x) => <Item key={x.id} to={`/business/bookings?b=${x.id}`} icon={x.status === 'requested' ? 'Host' : 'Driver'} className={x.status === 'requested' ? 'hot' : ''} t={`${what(x)} · ${x.status === 'requested' ? 'Needs your yes' : x.status === 'out' ? 'With the customer' : x.status === 'accepted' ? 'Accepted' : x.status === 'paid_out' ? 'Paid out' : x.status === 'returned' ? 'Returned · payout pending' : x.status === 'declined' ? 'Declined' : x.status}`} d={`${x.customer} · ${x.city ?? 'Pickup'} · ${dayName(x.startAt)} ${hmFull(x.startAt)} · ${money(x.payoutCents - promised(x))}${x.isTest ? ' · Test' : ''}`} />)}</Stack>
      <Actions><Btn kind="secondary" to={past ? '/business/bookings' : '/business/bookings?show=past'}>{past ? 'Open bookings' : 'Past bookings'}</Btn><Btn kind="link" to="/business/items">Check my items</Btn></Actions>
    </>;
  }
  if (!b) return <><BackBar to="/business/bookings" /><Title k="Bookings" t="This booking is gone." d="It may have been refunded or moved on." /><Actions><Btn to="/business/bookings">See my bookings</Btn></Actions></>;
  const here = `/business/bookings?b=${b.id}`, when = `${dayName(b.startAt)} ${window2(b.startAt)}`, drivers = promised(b);
  const money4 = [['Customer paid, before tax', money(b.grossCents)], ...(b.feeCents ? [[`Venue 44 fee, ${pct(b.feeRate)}`, `−${money(b.feeCents)}`]] : []), ...(b.cardCostCents ? [['Card costs', `−${money(b.cardCostCents)}`]] : []), ...(drivers ? [['Drivers', `−${money(drivers)}`]] : []), [drivers ? 'You keep' : 'You get', money(b.payoutCents - drivers)]] as [string, string][];

  if (b.status === 'requested' && q.view === 'decline') return <>
    <BackBar to={here} />
    <Title k="Decline" t="Decline this booking?" d="The customer gets a full refund and we point them to other shops." />
    <Err>{err}</Err>
    <Actions><Btn busy={busy} onClick={() => act(b.id, 'decline', '/business/dashboard')}>Decline and refund</Btn><Btn kind="link" to={here}>Go back</Btn></Actions>
  </>;
  if (b.status === 'requested') return <>
    <BackBar to="/business/dashboard" />
    <Title k={`Pending · ${b.confirmBy ? `answer by ${prettyWhen(b.confirmBy)}` : '24 hours'}`} t="Can you fill this order?" d={`${b.customer} · ${b.city ?? 'Pickup'} · ${when}${b.isTest ? ' · Test order' : ''}`} />
    <Facts rows={[...b.lines.map((l) => [l.name, `× ${l.quantity}`] as [string, string]), [b.how === 'delivery' ? 'Delivery / pickup' : 'Customer pickup / return', `${hmFull(b.startAt)} / ${hmFull(b.endAt)}`], ...money4]} />
    <Err>{err}</Err>
    <Actions><Btn busy={busy} onClick={() => act(b.id, 'accept', here)}>Accept order</Btn><Btn kind="secondary" to={`${here}&view=decline`}>Decline</Btn></Actions>
    <Note>No answer in 24 hours means a full refund to the customer.</Note>
  </>;

  const legFree = (leg: Leg) => !b.runs.some((r) => r.leg === leg && (going.includes(r.status) || r.status === 'done')) && Date.parse(leg === 'out' ? b.startAt : b.endAt) > Date.now() && (leg === 'out' ? b.status === 'accepted' : ['accepted', 'out'].includes(b.status));
  const free = b.how === 'delivery' ? (['out', 'back'] as Leg[]).filter(legFree) : [];
  const far = miles(list.data.shopZip, b.zip) ?? 10, pieces = b.lines.reduce((n, l) => n + l.quantity, 0), first: Vehicle = pieces > 120 ? 'truck' : pieces > 12 ? 'van' : 'car';

  if (q.view === 'post' && free.length) {
    const tip = suggestPay(far, first, 1), room = b.payoutCents - drivers;
    const post = (v: Record<string, string>) => {
      const legs = (v.legs === 'both' ? free : [v.legs || free[0]]) as Leg[], payCents = dollarsOf(v.pay), crew = int(v.crew) ?? 1;
      if (payCents < MIN_PAY) return setErr(`Pay at least ${money(MIN_PAY)} a trip`);
      if (payCents * legs.length > room) return setErr(`That is more than the ${money(room)} you get for this booking`);
      void run(() => api(`/business/bookings/${b.id}/runs`, { body: { legs, payCents, vehicle: v.vehicle, crew, note: v.note ?? '' } }), here);
    };
    return <>
      <BackBar to={here} />
      <Title k="Dispatch" t="Price this delivery." d={`${vehicleLabel(first)} · ${Math.max(1, Math.round(far * 10) / 10)} mi to ${b.city ?? 'the customer'} · ${window2(b.startAt)}${free.length === 2 ? ' · Pickup can be its own run.' : ''}`} />
      <Stack><Detail icon="chair" t={b.lines.map(counted).join(' · ')} d="Confirm vehicle capacity before posting. Drivers nearby see the pay, the load and the times." /></Stack>
      <Form id="post" onSubmit={post} action="Post run" busy={busy} error={err} back={here} backText="Cancel">
        {free.length === 2 ? <Select t="Trips" name="legs" value="both" options={[['both', 'Delivery and pickup'], ['out', 'Delivery only'], ['back', 'Pickup only']]} /> : null}
        <Select t="Vehicle" name="vehicle" value={first} full={false} options={VEHICLES.map((v) => [v.id, v.label] as [string, string])} />
        <Field t="People needed" name="crew" value={1} type="number" min={1} max={10} inputMode="numeric" />
        <Field t={`Driver pay per trip, from your ${money(room)} ($)`} name="pay" value={tip / 100} inputMode="decimal" pattern="\d+(\.\d{1,2})?" title="Dollars, like 45" full />
        <Field t="Notes for the driver" name="note" maxLength={500} full required={false} placeholder="Gate code, where to set up, who to ask for" />
      </Form>
      <Note>We suggest {money(tip)} for this distance and vehicle. Only your driver sees the notes.</Note>
    </>;
  }

  const shown = b.runs.filter((r) => r.status !== 'cancelled'), out = shown.find((r) => r.leg === 'out'), back = shown.find((r) => r.leg === 'back');
  const driven = (leg: Leg) => b.runs.some((r) => r.leg === leg && ['taken', 'loaded', 'arrived'].includes(r.status));
  const head = b.status === 'accepted' ? (b.how === 'delivery' ? (out ? tripWord(out) : 'Accepted · needs a driver') : 'Accepted · customer picks up') : b.status === 'out' ? (back && going.includes(back.status) ? tripWord(back) : 'With the customer') : b.status === 'returned' ? 'Returned · payout pending' : b.status === 'paid_out' ? 'Paid out' : 'Closed';
  return <>
    <BackBar to="/business/dashboard" />
    <Title k={b.how === 'delivery' ? 'Delivery' : 'Pickup order'} t={head} d={`${what(b)} · ${b.customer} · ${when}`} />
    <Facts rows={[
      ...(out ? [['Delivery driver', out.driver ? `${out.driver.name} · ${money(out.payCents)}` : `Unassigned · ${money(out.payCents)}`] as [string, string], ['ETA', out.status === 'open' ? 'Unassigned' : hmFull(out.etaAt)] as [string, string]] : []),
      ...(back ? [['Pickup driver', back.driver ? `${back.driver.name} · ${money(back.payCents)}` : `Unassigned · ${money(back.payCents)}`] as [string, string]] : []),
      ['Return window', `${dayName(b.endAt)} ${window2(b.endAt)}`],
      ...(b.address ? [['Address', b.address] as [string, string]] : []), ...(b.phone ? [['Customer phone', b.phone] as [string, string]] : []),
      ...money4,
    ]} />
    {live.data ? <div style={{ marginTop: 18, borderRadius: 19, overflow: 'hidden' }}><LiveMap live={live.data} height={220} /></div> : null}
    {shown.some((r) => ['open', 'taken'].includes(r.status) || r.photo) ? <Stack>{shown.map((r) => r.photo ? <Detail key={r.id} img={r.photo} t={`${r.leg === 'out' ? 'Delivery' : 'Pickup'} photo`} d={`Taken by ${r.driver?.name ?? 'your driver'} · ${r.doneAt ? hmFull(r.doneAt) : ''}`} /> : ['open', 'taken'].includes(r.status) ? <Item key={r.id} icon="reset" onClick={() => void run(() => api(`/business/runs/${r.id}`, { method: 'DELETE' }))} t={r.status === 'open' ? `Take back the ${r.leg === 'out' ? 'delivery' : 'pickup'} run` : `Call off ${r.driver?.name ?? 'the driver'}`} d={`${money(r.payCents)} · ${dayName(r.arriveAt)} ${hmFull(r.arriveAt)}`} /> : null)}</Stack> : null}
    <Err>{err}</Err>
    <Actions>
      {free.length ? <Btn to={`${here}&view=post`}>{shown.length ? `Post the ${free[0] === 'out' ? 'delivery' : 'pickup'} run` : 'Post a run'}</Btn> : null}
      {b.status === 'accepted' && !driven('out') ? <Btn kind={free.length ? 'secondary' : 'primary'} busy={busy} onClick={() => act(b.id, 'handed_over')}>{b.how === 'delivery' ? 'Mark as delivered' : 'Mark as picked up'}</Btn> : null}
      {b.status === 'out' && !driven('back') ? <Btn busy={busy} onClick={() => act(b.id, 'returned')}>Mark as returned</Btn> : null}
      {out?.driver?.phone ? <a className="btn link" href={`tel:${out.driver.phone.replace(/[^\d+]/g, '')}`}>Call {out.driver.name.split(' ')[0]}</a> : null}
    </Actions>
    {b.status === 'returned' ? <Note>Your payout goes out a day after the return.</Note> : <Note>The host sees the same arrival time as you and the driver.</Note>}
  </>;
}

/* ---------- Inventory ---------- */
const freshItem: It = { name: '', category: ITEM_CATEGORIES[0], description: '', priceCents: 0, unit: 'each', quantity: 1, bufferHours: 2, photo: '', active: true };
export function Items() {
  const { ready, user, has } = useMine(), { meta } = useSession(), { edit } = useLocalSearchParams<{ edit?: string }>();
  const list = useApi<{ items: It[]; limit: number | null; ridesVerified: boolean }>(has ? '/business/items' : null), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [photo, setPhoto] = useState<string | null>(null);
  const e = edit === 'new' ? freshItem : list.data?.items.find((i) => i.id === edit);
  useScreen(edit ? `item-${edit}` : 'items', ready && (!has || Boolean(list.data || list.error)));
  if (ready && !has) return <NoBusiness user={user} />;
  if (!list.data) return list.error ? <><Title k="Inventory" t="We couldn’t load your items." d={list.error.message} /><Actions><Btn onClick={() => void list.reload()}>Try again</Btn></Actions></> : <Loading k="Inventory" />;
  const ride = (c: string) => RIDE_CATEGORIES.includes(c) && !list.data!.ridesVerified;
  if (edit && e) {
    const pic = photo ?? e.photo;
    const save = async (v: Record<string, string>) => {
      setErr(''); const body = { name: v.name, category: v.category, description: v.description ?? '', priceCents: dollarsOf(v.price), unit: v.unit, quantity: int(v.quantity) ?? 0, bufferHours: int(v.buffer) ?? 0, photo: pic, active: v.active !== 'hidden' };
      if (body.priceCents < 50) return setErr('Enter a price');
      if (body.quantity < 1) return setErr('How many do you have?');
      setBusy(true);
      try { await api(`/business/items${e.id ? `/${e.id}` : ''}`, { method: e.id ? 'PUT' : 'POST', body }); await list.reload(); setPhoto(null); goTo('/business/items', 'replace'); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
    };
    return <>
      <BackBar to="/business/items" num="Business · Inventory" />
      <Title k="Inventory" t={e.id ? e.name : 'Add an item.'} d="Set the quantity and hours between rentals you can honor." />
      <Stack><Paper label={pic ? 'Change photo' : 'Add a photo'} pdf={false} isPrivate={false} done={pic ? 'Photo added' : ''} onDone={(f) => setPhoto(f.url)} /></Stack>
      <Form key={edit} onSubmit={save} action="Save item" busy={busy} error={err} back="/business/items" backText="Cancel">
        <Field t="Name" name="name" value={e.name} maxLength={80} full />
        <Select t="Kind" name="category" value={e.category} options={[...ITEM_CATEGORIES]} />
        <Field t="Price ($)" name="price" value={e.priceCents ? e.priceCents / 100 : ''} inputMode="decimal" pattern="\d+(\.\d{1,2})?" title="A price in dollars, like 3.50" />
        <Select t="Charged" name="unit" value={e.unit} full={false} options={['each', 'per event', 'per day']} />
        <Field t="How many you have" name="quantity" value={e.quantity} type="number" min={1} inputMode="numeric" />
        <Field t="Hours between rentals" name="buffer" value={e.bufferHours} type="number" min={0} max={72} inputMode="numeric" />
        <Field t="Description" name="description" value={e.description} maxLength={1000} full required={false} />
        {e.id ? <Select t="Show to customers" name="active" value={e.active ? 'shown' : 'hidden'} options={[['shown', 'Shown'], ['hidden', 'Hidden']]} /> : null}
      </Form>
      {ride(e.category) ? <Note>Bounce houses need a state sticker, a current inspection and insurance. Customers can book once we’ve checked them.</Note> : null}
    </>;
  }
  const active = list.data.items.filter((i) => i.active).length, payOff = !meta.paymentsOn && !meta.testPayments;
  return <>
    <BackBar to="/business/dashboard" num="Business · Inventory" />
    <Title k="Inventory" t={list.data.items.length ? 'Show your stock.' : 'Nothing listed yet.'} d={`${active} listed${list.data.limit ? ` of ${list.data.limit} on your plan` : ''}. Customers only see what’s shown and in stock.`} />
    <Stack>{list.data.items.map((i) => <Item key={i.id} to={`/business/items?edit=${i.id}`} icon="chair" t={i.name} d={`${money(i.priceCents)} ${i.unit} · ${i.quantity} in stock${!i.active ? ' · Hidden' : ride(i.category) ? ' · Waiting for our safety check' : ''}`} />)}</Stack>
    <Actions><Btn icon="plus" to="/business/items?edit=new">Add an item</Btn><Btn kind="link" to="/business/membership">Compare plans</Btn></Actions>
    {payOff ? <Note>Your items show on Rentals once online payments open. Until then customers find you under Vendors and ask you for a quote.</Note> : null}
  </>;
}

/* ---------- Plans ---------- */
export function Plans() {
  const { ready, user, has, b } = useMine(), { meta } = useSession(), { to, done } = useLocalSearchParams<{ to?: TierId; done?: string }>(), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  useScreen(to ? `plan-${to}` : 'plans', ready && (!has || Boolean(b.data || b.error)));
  if (ready && !has) return <NoBusiness user={user} />;
  if (!b.data) return b.error ? <><Title k="Membership" t="We couldn’t load your plan." d={b.error.message} /></> : <Loading k="Membership" />;
  const m = b.data, open = meta.paymentsOn || meta.testPayments;
  if (to && TIERS[to] && to !== m.tier) {
    const t = TIERS[to];
    const change = async () => { setErr(''); setBusy(true); try { const r = await api<{ url: string | null }>('/business/membership', { body: { tier: to } }); if (r.url) location.assign(r.url); else { await b.reload(); goTo('/business/membership', 'replace'); } } catch (x) { setErr((x as Error).message); } finally { setBusy(false); } };
    return <>
      <BackBar to="/business/membership" num="Business · Plans" />
      <Title k="Membership" t={`Switch to ${t.name}?`} d={t.monthly ? `${money(t.monthly)} a month, and ${to === 'premium' ? '0% plus card costs' : pct(t.feeRate)} on each paid booking. Cancel whenever you like.` : 'Your paid plan ends with the current billing period. Bookings after that have a 15% fee.'} />
      <Stack>{t.points.map((p) => <Detail key={p} icon="check" t={p} d={t.name} />)}</Stack>
      <Err>{err}</Err>
      {open ? <Actions><Btn busy={busy} onClick={change}>{t.monthly && !m.hasSubscription && !meta.testPayments ? 'Go to payment' : `Switch to ${t.name}`}</Btn><Btn kind="link" to="/business/membership">Stay on {TIERS[m.tier].name}</Btn></Actions> : <Actions><Btn kind="secondary" to="/business/membership">Stay on {TIERS[m.tier].name}</Btn></Actions>}
      <Note>{open ? (meta.testPayments ? 'Test mode: nothing is charged.' : 'Payment is handled by Stripe. New fees apply to bookings made after you switch.') : 'Paid plans open when online payments are switched on. Until then you stay on Listed, free.'}</Note>
    </>;
  }
  return <>
    <BackBar to="/business/dashboard" num="Business · Plans" />
    <Title k="Membership" t="Choose your listing." d="Fees shown apply to paid rentals. Quote jobs are paid directly to you." />
    {done ? <Note>Thanks. Your plan updates here as soon as the payment is confirmed.</Note> : null}
    <Stack>{(['listed', 'pro', 'premium'] as TierId[]).map((id) => <Item key={id} to={id === m.tier ? undefined : `/business/membership?to=${id}`} icon={id === m.tier ? 'check' : 'circle'} className={id === m.tier ? 'pick' : ''} t={id === m.tier ? `${TIERS[id].name} · your plan` : TIERS[id].name} d={tierLine(id)} />)}</Stack>
    <Note>{open ? 'New fees apply to bookings made after you switch.' : 'Paid plans open when online payments are switched on. Listed is free.'}</Note>
  </>;
}

