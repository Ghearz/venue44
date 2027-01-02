/* What vendors and drivers fill in after they join, in the design kit's look: the business profile (in parts),
   quote requests and their conversations, and the driver's pay and profile. Same API as the old screens. */
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { api, useApi } from '../lib/api';
import { useSession } from '../lib/session';
import { CATEGORIES, categoryLabel, PROFILE_FACTS, TIERS } from '../shared/catalog';
import { VEHICLES } from '../shared/driving';
import { prettyDate, prettyWhen, todayCentral, type FitCheck } from '../shared/rules';
import type { Mine } from '../ui/business';
import { driverBody, type DriverForm, type Me, type Run } from '../ui/driver';
import { blank, type Draft } from '../ui/profile';
import { Bar, Paper as PrivatePaper } from './driver.web';
import { useScreen } from './frame.web';
import { Actions, BackBar, Btn, Detail, Err, Facts, Field, fmt, Form, goTo, Grid, Item, money, Note, Select, Stack, Stat, Title } from './ui.web';
import { Paper } from './vendor.web';

const dollarsOf = (v: string) => Math.round(Number(String(v ?? '').replace(/[^\d.]/g, '')) * 100) || 0;
const int = (v: string) => (v === '' || v == null ? null : Number(String(v).replace(/\D/g, '')) || null);
const Opening = ({ k }: { k: string }) => <div className="loading"><Title k={k} t="One moment" /></div>;
const checkIcon = (r: string) => (r === 'flag' ? 'clock' : r === 'skip' ? 'circle' : 'check');

/* ---------- Business profile ---------- */
type Part = '' | 'basics' | 'photos' | 'fit' | 'more' | 'days' | 'papers';
const PARTS: [Exclude<Part, ''>, string, string][] = [['basics', 'Basics', 'Name, what you do, phone and ZIP'], ['photos', 'Photos', 'Your cover and gallery'], ['fit', 'Jobs you take', 'Distance, party sizes and prices'], ['more', 'Good to know', 'Details customers ask about, delivery and your website'], ['days', 'Days you’re not free', 'Requests for these days won’t reach you'], ['papers', 'Paperwork', 'Texas taxpayer number and insurance']];
export function Profile() {
  const { ready, user, business, refresh } = useSession(), { part = '' } = useLocalSearchParams<{ part?: Part }>();
  const b = useApi<Mine>(business ? '/business' : null), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [saved, setSaved] = useState<{ status: string; checks: Mine['checks'] } | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null), [day, setDay] = useState('');
  useEffect(() => { if (b.data) setDraft(Object.fromEntries(Object.keys(blank).map((k) => [k, b.data![k as keyof Draft]])) as Draft); }, [b.data]);
  useScreen(`vprofile-${part}`, ready && (!business || Boolean(draft || b.error)));
  if (ready && !business) return <><Title k="Business" t="List your business first." d="It’s free, and takes about five minutes." /><Actions><Btn to={user ? '/business/join' : '/sign-in?next=/business/join'}>Build my listing</Btn></Actions></>;
  if (!draft || !b.data) return b.error ? <><Title k="Profile" t="We couldn’t open your profile." d={b.error.message} /><Actions><Btn onClick={() => void b.reload()}>Try again</Btn></Actions></> : <Opening k="Profile" />;
  const m = b.data, d = draft, tier = TIERS[m.tier];
  const save = async (x: Partial<Draft>, stay = false) => {
    const next = { ...d, ...x }; setErr(''); setBusy(true);
    try { const r = await api<{ status: string; checks: Mine['checks'] }>('/business', { method: 'PUT', body: next }); setDraft(next); setSaved(r); void refresh(); void b.reload(); if (!stay) goTo('/business/profile', 'replace'); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const back = <BackBar to="/business/profile" num="Business · Profile" />;
  if (part === 'basics') return <>{back}
    <Title k="Basics" t="Who you are." d="Your phone is shared only after a booking." />
    <Form key="basics" busy={busy} error={err} action="Save" back="/business/profile" backText="Cancel" onSubmit={(v) => {
      if (v.name.trim().length < 2) return setErr('Add your business name'); if (!/^\d{5}$/.test(v.zip)) return setErr('Enter a five-digit ZIP'); if ((v.about ?? '').trim().length < 40) return setErr('Tell customers a sentence or two about what you do');
      void save({ name: v.name.trim(), category: v.category as Draft['category'], tagline: v.tagline ?? '', about: v.about.trim(), phone: v.phone ?? '', zip: v.zip });
    }}>
      <Field t="Business name" name="name" value={d.name} maxLength={80} full autoComplete="organization" />
      <Select t="What do you do?" name="category" value={d.category} options={CATEGORIES.map((c) => [c.id, c.label] as [string, string])} />
      <Field t="Business ZIP" name="zip" value={d.zip} inputMode="numeric" maxLength={5} pattern="\d{5}" title="Five digits" />
      <Field t="Phone" name="phone" value={d.phone} type="tel" autoComplete="tel" />
      <Field t="One line about you" name="tagline" value={d.tagline} maxLength={120} full required={false} />
      <label className="full">More about you<textarea name="about" defaultValue={d.about} maxLength={2000} rows={4} required /></label>
    </Form>
  </>;
  if (part === 'photos') return <>{back}
    <Title k="Photos" t={d.photos.length ? 'Your photos.' : 'Add a cover photo.'} d={`${d.photos.length} of ${tier.photos} on ${tier.name}. The first one is your cover. Use only photos you have the right to share.`} />
    <Stack>
      {d.photos.map((p, i) => <div key={p} className="detail"><img src={p} alt="" /><span><strong>{i === 0 ? 'Cover photo' : `Photo ${i + 1}`}</strong><small><button type="button" className="link" onClick={() => void save({ photos: d.photos.filter((x) => x !== p) }, true)}>Remove</button>{i > 0 ? <> · <button type="button" className="link" onClick={() => void save({ photos: [p, ...d.photos.filter((x) => x !== p)] }, true)}>Make it the cover</button></> : null}</small></span></div>)}
      {d.photos.length < tier.photos ? <Paper label="Add a photo" pdf={false} isPrivate={false} done="" onDone={(f) => void save({ photos: [...d.photos, f.url] }, true)} /> : null}
    </Stack>
    <Err>{err}</Err>
    <Actions><Btn to="/business/profile">Done</Btn></Actions>
  </>;
  if (part === 'fit') return <>{back}
    <Title k="Jobs you take" t="Set your limits." d="We only send you requests that fit these numbers." />
    <Form key="fit" busy={busy} error={err} action="Save" back="/business/profile" backText="Cancel" onSubmit={(v) => {
      const radius = int(v.radius) ?? 0, min = int(v.min), max = int(v.max);
      if (!radius) return setErr('How far do you travel? Enter at least 1 mile.'); if (min && max && min > max) return setErr('The smallest party can’t be larger than the biggest');
      void save({ radiusMiles: radius, minGuests: min, maxGuests: max, priceFromCents: dollarsOf(v.price) || null, priceUnit: v.unit });
    }}>
      <Field t="Travel up to (miles)" name="radius" value={d.radiusMiles} type="number" min={1} max={200} inputMode="numeric" full />
      <Field t="Smallest party" name="min" value={d.minGuests ?? ''} type="number" min={1} inputMode="numeric" required={false} />
      <Field t="Biggest party" name="max" value={d.maxGuests ?? ''} type="number" min={1} inputMode="numeric" required={false} />
      <Field t="Prices start at ($)" name="price" value={d.priceFromCents ? d.priceFromCents / 100 : ''} inputMode="decimal" pattern="\d+(\.\d{1,2})?" title="Dollars, like 250" required={false} />
      <Select t="Per" name="unit" value={d.priceUnit} full={false} options={['event', 'hour', 'day', 'guest', 'item']} />
    </Form>
  </>;
  if (part === 'more') {
    const extra = tier.categories - 1, rents = d.category === 'rentals' || d.moreCategories.includes('rentals');
    return <>{back}
      <Title k="Good to know" t="What customers ask." d="Short answers. They show on your page." />
      <Form key="more" busy={busy} error={err} action="Save" back="/business/profile" backText="Cancel" onSubmit={(v) => {
        const facts = Object.fromEntries(PROFILE_FACTS[d.category].map((k) => [k, (v[`f:${k}`] ?? '').trim()]).filter(([, x]) => x));
        const more = extra > 0 ? CATEGORIES.filter((c) => c.id !== d.category && v[`c:${c.id}`]).map((c) => c.id).slice(0, extra) : d.moreCategories;
        const site = (v.website ?? '').trim(); if (site && !/^https?:\/\/\S+\.\S+/.test(site)) return setErr('Start the website with https://');
        void save({ facts, moreCategories: more, website: site, ...(rents ? { offersDelivery: v.how !== 'pickup', offersPickup: v.how !== 'delivery', deliveryFeeCents: v.how === 'pickup' ? 0 : dollarsOf(v.fee) } : {}) });
      }}>
        {PROFILE_FACTS[d.category].map((k) => <Field key={k} t={k} name={`f:${k}`} value={d.facts[k] ?? ''} maxLength={160} required={false} full />)}
        <Field t={m.tier === 'listed' ? 'Website (shown on Pro and Premium)' : 'Website'} name="website" value={d.website} type="url" placeholder="https://" required={false} full />
        {rents ? <><Select t="How customers get it" name="how" value={d.offersDelivery && d.offersPickup ? 'both' : d.offersDelivery ? 'delivery' : 'pickup'} options={[['both', 'Delivery or pickup'], ['delivery', 'We deliver only'], ['pickup', 'Customers pick up only']]} /><Field t="Delivery price ($)" name="fee" value={d.deliveryFeeCents ? d.deliveryFeeCents / 100 : ''} inputMode="decimal" pattern="\d+(\.\d{1,2})?" title="Dollars, like 60" required={false} full /></> : null}
        {extra > 0 ? <fieldset className="full" style={{ border: 0, padding: 0, margin: 0 }}><legend>Also show me in (up to {extra})</legend>{CATEGORIES.filter((c) => c.id !== d.category).map((c) => <label key={c.id} style={{ display: 'flex', gap: 10, alignItems: 'center', minHeight: 44 }}><input type="checkbox" name={`c:${c.id}`} defaultChecked={d.moreCategories.includes(c.id)} style={{ width: 20, height: 20 }} />{c.label}</label>)}</fieldset> : null}
      </Form>
    </>;
  }
  if (part === 'days') {
    const upcoming = d.blockedDates.filter((x) => x >= todayCentral()).sort();
    return <>{back}
      <Title k="Days you’re not free" t={upcoming.length ? `${upcoming.length === 1 ? 'One day' : `${upcoming.length} days`} blocked.` : 'Every day is open.'} d="Requests and bookings for these days won’t reach you." />
      <div className="fields"><label className="full">Block a day<input type="date" min={todayCentral()} value={day} onChange={(e) => setDay(e.target.value)} /></label></div>
      <Actions><Btn busy={busy} disabled={!day || d.blockedDates.includes(day)} onClick={() => { void save({ blockedDates: [...d.blockedDates, day] }, true).then(() => setDay('')); }}>Block this day</Btn><Btn kind="link" to="/business/profile">Done</Btn></Actions>
      <Err>{err}</Err>
      {upcoming.length ? <Stack>{upcoming.map((x) => <Item key={x} icon="clock" t={fmt(x, true)} d="Tap to open this day again" onClick={() => void save({ blockedDates: d.blockedDates.filter((y) => y !== x) }, true)} />)}</Stack> : null}
    </>;
  }
  if (part === 'papers') return <>{back}
    <Title k="Paperwork" t="Checks before you go live." d="We look up your Texas sales tax permit if you have one. Insurance is reviewed by a person." />
    <Stack><Paper label={d.insuranceDocId ? 'Replace insurance certificate' : `Liability insurance${d.category === 'food' ? '' : ' (optional)'}`} pdf isPrivate done={d.insuranceDocId ? (m.insuranceVerified ? 'Certificate checked' : 'Certificate received · A person reviews it') : ''} onDone={(f) => setDraft({ ...d, insuranceDocId: f.id })} /></Stack>
    <Form key="papers" busy={busy} error={err} action="Save" back="/business/profile" backText="Cancel" onSubmit={(v) => {
      if (v.permit && !/^\d{11}$/.test(v.permit)) return setErr('A Texas taxpayer number has 11 digits'); if (d.insuranceDocId && !v.expires) return setErr('Add the date your certificate expires');
      void save({ permitNo: v.permit ?? '', insuranceExpires: d.insuranceDocId ? v.expires : null });
    }}>
      <Field t="Texas taxpayer number" name="permit" value={d.permitNo} inputMode="numeric" maxLength={11} full required={false} placeholder="11 digits, or leave blank" />
      {d.insuranceDocId ? <Field t="Certificate expires on" name="expires" value={d.insuranceExpires ?? ''} type="date" min={todayCentral()} full /> : null}
    </Form>
  </>;
  const checks = saved?.checks ?? m.checks, flags = checks.filter((x) => x.result === 'flag');
  const status = saved?.status ?? m.status;
  return <>
    <BackBar to="/business/dashboard" num="Business · Profile" />
    <Title k={`Profile · ${status === 'live' ? 'Live' : status === 'review' ? 'In review' : status === 'waitlist' ? 'Waitlist' : 'Off Venue 44'}`} t={m.name} d={saved ? (status === 'live' ? 'Saved. Your page is live.' : 'Saved.') : `${categoryLabel(m.category)} · ${m.city}`} />
    {flags.length ? <Stack>{flags.map((x) => <Detail key={x.kind} icon="clock" t="Needs you" d={x.detail} />)}</Stack> : null}
    <Stack>{PARTS.map(([k, t, s]) => <Item key={k} to={`/business/profile?part=${k}`} icon={k === 'photos' ? 'photo' : k === 'days' ? 'clock' : k === 'papers' ? 'check' : k === 'fit' ? 'pin' : 'edit'} t={t} d={k === 'photos' ? `${d.photos.length} of ${tier.photos}` : k === 'days' ? `${d.blockedDates.filter((x) => x >= todayCentral()).length} blocked` : s} />)}</Stack>
    <Actions><Btn to={`/b/${m.slug}`}>See my page</Btn><Btn kind="link" to="/business/dashboard">Back to my desk</Btn></Actions>
  </>;
}

/* ---------- Quote requests ---------- */
type LeadRow = { id: string; status: string; quoteCents: number | null; customer: string; category: string; details: string; date: string; guests: number; city: string; budgetCents: number };
const LEAD_SAY: Record<string, string> = { new: 'Needs your quote', quoted: 'Quote sent', won: 'You got it', lost: 'They chose someone else', declined: 'You passed', credited: 'Removed' };
export function Leads() {
  const { ready, user, business } = useSession();
  const list = useApi<{ leads: LeadRow[] }>(business ? '/business/leads' : null);
  useScreen('vleads', ready && (!business || Boolean(list.data || list.error)));
  if (ready && !business) return <><Title k="Business" t="List your business first." /><Actions><Btn to={user ? '/business/join' : '/sign-in?next=/business/join'}>Build my listing</Btn></Actions></>;
  if (!list.data) return list.error ? <><Title k="Requests" t="We couldn’t load your requests." d={list.error.message} /><Actions><Btn onClick={() => void list.reload()}>Try again</Btn></Actions></> : <Opening k="Requests" />;
  const rows = list.data.leads, open = rows.filter((l) => ['new', 'quoted'].includes(l.status));
  return <>
    <BackBar to="/business/dashboard" num="Business · Requests" />
    <Title k="Requests" t={open.length ? `${open.length === 1 ? 'One open request' : `${open.length} open requests`}.` : rows.length ? 'Nothing open right now.' : 'No requests yet.'} d="These match the dates, distance, party size and price you set. Quote jobs are paid to you directly, with no fee." />
    {rows.length ? <Stack>{rows.map((l) => <Item key={l.id} to={`/business/leads/${l.id}`} icon="quote" className={l.status === 'new' ? 'hot' : ''} t={`${categoryLabel(l.category)} for ${l.guests} · ${LEAD_SAY[l.status] ?? l.status}`} d={`${l.customer} · ${l.city} · ${fmt(l.date)} · ${l.quoteCents ? `You quoted ${money(l.quoteCents)}` : `Budget ${money(l.budgetCents)}`}`} />)}</Stack> : <Stack><Detail icon="clock" t="Requests show up here and in your email" d="Make sure your limits and days off are right, so the right ones reach you." /></Stack>}
    <Actions><Btn kind="secondary" to="/business/profile?part=fit">Check my limits</Btn></Actions>
  </>;
}

/** One conversation, for the business (quote, pass, message) or the customer (accept, message). */
type Lead = { id: string; side: 'customer' | 'business'; status: string; checks: FitCheck[]; quoteCents: number | null; quoteNote: string; request: { category: string; details: string; date: string; guests: number; zip: string; city: string; budgetCents: number }; business: { name: string; slug: string }; customer: { name: string; email?: string; phone?: string } | null; canReview: boolean; messages: { id: string; body: string; mine: boolean; createdAt: string }[] };
export function Thread() {
  const { id, view } = useLocalSearchParams<{ id: string; view?: string }>(), { ready } = useSession();
  const { data: l, error, reload } = useApi<Lead>(id ? `/leads/${id}` : null), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [text, setText] = useState('');
  useEffect(() => { const t = setInterval(reload, 15_000); return () => clearInterval(t); }, [reload]);
  useScreen(`thread-${view ?? ''}`, ready && Boolean(l || error));
  if (!l) return error ? <><Title k="Conversation" t="We couldn’t open this conversation." d={error.message} /><Actions><Btn onClick={() => void reload()}>Try again</Btn></Actions></> : <Opening k="Conversation" />;
  const biz = l.side === 'business', open = ['new', 'quoted'].includes(l.status), other = biz ? l.customer?.name ?? 'The customer' : l.business.name, list = biz ? '/business/leads' : '/inbox', here = `${biz ? '/business/leads' : '/inbox'}/${l.id}`;
  const act = async (path: string, body: object, then?: string) => { setErr(''); setBusy(true); try { await api(`/leads/${l.id}/${path}`, { body }); await reload(); if (then) goTo(then, 'replace'); return true; } catch (x) { setErr((x as Error).message); return false; } finally { setBusy(false); } };
  const title = biz ? `${categoryLabel(l.request.category)} for ${l.request.guests}` : other, day = prettyDate(l.request.date, { month: 'long', day: 'numeric' });

  if (view === 'quote' && biz && open) return <>
    <BackBar to={here} num="Quote" />
    <Title k={`${other} · ${l.request.city}`} t="Send your price." d={`Their budget is ${money(l.request.budgetCents)}. The customer pays you directly, and Venue 44 takes no fee on quote jobs.`} />
    <Form busy={busy} error={err} action={l.quoteCents ? 'Send new quote' : 'Send quote'} back={here} backText="Cancel" onSubmit={(v) => { const c = dollarsOf(v.price); if (c < 100) return setErr('Enter a price'); void act('quote', { cents: c, note: v.note ?? '' }, here); }}>
      <Field t="Total price ($)" name="price" value={l.quoteCents ? l.quoteCents / 100 : ''} inputMode="decimal" pattern="\d+(\.\d{1,2})?" title="Dollars, like 450" full autoFocus />
      <label className="full">What it includes<textarea name="note" defaultValue={l.quoteNote} maxLength={2000} rows={4} placeholder="Setup, hours, delivery, what you bring" /></label>
    </Form>
  </>;
  if (view === 'close' && open) return <>
    <BackBar to={here} />
    <Title k="Close" t={biz ? 'Pass on this request?' : 'Turn down this quote?'} d="This closes the conversation for both of you." />
    <Err>{err}</Err>
    <Actions><Btn busy={busy} onClick={() => void act('decide', { decision: 'decline' }, list)}>Close it</Btn><Btn kind="link" to={here}>Go back</Btn></Actions>
  </>;
  if (view === 'accept' && !biz && l.status === 'quoted') return <>
    <BackBar to={here} />
    <Title k="Book" t={`Book ${l.business.name}?`} d="They get your name, email and phone so you can sign their agreement and pay them. Anyone else you asked for this is told you chose someone." />
    <Err>{err}</Err>
    <Actions><Btn busy={busy} onClick={() => void act('decide', { decision: 'accept' }, here)}>Accept {money(l.quoteCents ?? 0)}</Btn><Btn kind="link" to={here}>Not yet</Btn></Actions>
  </>;
  if (view === 'review' && l.canReview) return <>
    <BackBar to={here} />
    <Title k="Review" t={`How was ${l.business.name}?`} d="Your first name shows with it." />
    <Form busy={busy} error={err} action="Post review" back={here} backText="Cancel" onSubmit={async (v) => { setErr(''); setBusy(true); try { await api('/reviews', { body: { leadId: l.id, rating: Number(v.rating), body: v.body ?? '' } }); await reload(); goTo(here, 'replace'); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); } }}>
      <Select t="Rating, 5 is best" name="rating" value="5" options={[['5', '5 · Great'], ['4', '4'], ['3', '3'], ['2', '2'], ['1', '1 · Poor']]} />
      <label className="full">What should others know?<textarea name="body" maxLength={3000} rows={4} required minLength={10} /></label>
    </Form>
  </>;
  if (view === 'fake' && biz) return <>
    <BackBar to={here} />
    <Title k="Report" t="Report a fake request?" d="If a person at Venue 44 agrees, it stops counting toward your monthly limit." />
    <Err>{err}</Err>
    <Actions><Btn busy={busy} onClick={() => void act('fake', {}, here)}>Send report</Btn><Btn kind="link" to={here}>Go back</Btn></Actions>
  </>;
  if (view === 'block') return <>
    <BackBar to={here} />
    <Title k="Block" t={`Block ${other.split(' ')[0]}?`} d={`You won’t be able to message each other.${biz ? ' Their future requests won’t reach you.' : ''}`} />
    <Err>{err}</Err>
    <Actions><Btn busy={busy} onClick={() => void act('block', {}, list)}>Block</Btn><Btn kind="link" to={here}>Go back</Btn></Actions>
  </>;

  return <>
    <BackBar to={list} num={biz ? 'Business · Request' : 'Inbox'} />
    <Title k={biz ? `${other} · ${l.request.city} · ${LEAD_SAY[l.status] ?? l.status}` : `${categoryLabel(l.request.category)} · ${day}`} t={title} d={biz ? `${day} · ${l.request.guests} guests · budget ${money(l.request.budgetCents)}` : `${l.request.guests} guests in ${l.request.city}`} />
    {biz && l.checks.length ? <Stack>{l.checks.map((x) => <Detail key={x.key} icon={x.ok ? 'check' : 'clock'} t={x.ok ? 'Fits' : 'Check this'} d={x.text} />)}</Stack> : null}
    <Stack><Detail icon="quote" t="The request" d={l.request.details} /></Stack>
    <Facts rows={[...(l.quoteCents ? [[biz ? 'You quoted' : 'Their quote', money(l.quoteCents)] as [string, string]] : []), ...(l.quoteNote ? [['Includes', l.quoteNote] as [string, string]] : [])]} />
    {l.status === 'won' ? <Note>{biz ? `You got the job. Reach ${other.split(' ')[0]} at ${l.customer?.email ?? ''}${l.customer?.phone ? ` or ${l.customer.phone}` : ''}.` : `You’re booked with ${l.business.name}. They have your contact details and will arrange payment with you.`}</Note> : null}
    {l.messages.length ? <Stack>{l.messages.map((m) => <Detail key={m.id} icon={m.mine ? 'edit' : 'mail'} t={m.mine ? 'You' : other.split(' ')[0]} d={<>{m.body}<br /><span style={{ opacity: 0.7 }}>{prettyWhen(m.createdAt)}</span></>} />)}</Stack> : null}
    {['new', 'quoted', 'won'].includes(l.status) ? <form id="msg" onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; void act('messages', { body: text.trim() }).then((ok) => ok && setText('')); }}>
      <div className="fields"><label className="full">Message {other.split(' ')[0]}<textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} rows={3} /></label></div>
      <Err>{err}</Err>
      <div className="actions">
        {biz && open ? <Btn to={`${here}?view=quote`}>{l.quoteCents ? 'Change my quote' : 'Send a quote'}</Btn> : null}
        {!biz && l.status === 'quoted' ? <Btn to={`${here}?view=accept`}>Accept this quote</Btn> : null}
        <Btn kind={(biz && open) || (!biz && l.status === 'quoted') ? 'secondary' : 'primary'} submit busy={busy} disabled={!text.trim()} icon={false}>Send message</Btn>
      </div>
    </form> : <Note>This conversation is closed.</Note>}
    <Actions>
      {l.canReview ? <Btn kind="link" to={`${here}?view=review`}>Write a review</Btn> : null}
      {open ? <Btn kind="link" to={`${here}?view=close`}>{biz ? 'Pass' : 'No thanks'}</Btn> : null}
      {biz ? <Btn kind="link" to={`${here}?view=fake`}>Report a fake request</Btn> : <Btn kind="link" to={`/b/${l.business.slug}`}>See their page</Btn>}
      <Btn kind="link" to={`${here}?view=block`}>Block</Btn>
    </Actions>
  </>;
}

/** The host's inbox: every quote and message from the businesses they asked. */
type ThreadRow = { id: string; status: string; quoteCents: number | null; category: string; date: string; details: string; business: string; photo: string; last: string | null };
const HOST_SAY: Record<string, string> = { new: 'Waiting', quoted: 'Quote ready', won: 'Booked', lost: 'Closed', declined: 'Not available', credited: 'Closed' };
export function Inbox() {
  const { ready, user } = useSession(), list = useApi<{ threads: ThreadRow[] }>(user ? '/inbox' : null);
  useScreen('inbox', ready && (!user || Boolean(list.data || list.error)));
  if (ready && !user) return <><Title k="Inbox" t="Sign in to see your quotes." /><Actions><Btn to="/sign-in?next=/inbox">Sign in</Btn></Actions></>;
  if (!list.data) return list.error ? <><Title k="Inbox" t="We couldn’t load your inbox." d={list.error.message} /><Actions><Btn onClick={() => void list.reload()}>Try again</Btn></Actions></> : <Opening k="Inbox" />;
  const rows = list.data.threads;
  return <>
    <Title k="Inbox" t={rows.length ? 'Your quotes.' : 'No quotes yet.'} d="Every quote and message from the businesses you asked." />
    {rows.length ? <Stack>{rows.map((t) => <Item key={t.id} to={`/inbox/${t.id}`} icon="quote" className={t.status === 'quoted' ? 'hot' : ''} t={`${t.business} · ${HOST_SAY[t.status] ?? t.status}${t.quoteCents ? ` · ${money(t.quoteCents)}` : ''}`} d={`${categoryLabel(t.category)} · ${fmt(t.date)} · ${t.last ?? t.details}`} />)}</Stack> : <Stack><Detail icon="quote" t="Ask for quotes from your plan" d="Businesses answer here, usually within a day." /></Stack>}
    <Actions><Btn to="/plan">Open my plans</Btn><Btn kind="link" to="/find">Find vendors</Btn></Actions>
  </>;
}

/* ---------- Driver pay and profile ---------- */
function useDriverMe() {
  const { ready, user, driver } = useSession(), me = useApi<Me>(driver ? '/driver' : null);
  return { ready, user, driver, me };
}
const NoDriver = ({ user }: { user: unknown }) => <><Bar /><Title k="For drivers" t="Sign up to drive first." d="It takes about five minutes." /><Actions><Btn to={user ? '/driver/join' : '/sign-in?next=/driver/join'}>Set up a vehicle</Btn></Actions></>;
export function DriverPay() {
  const { ready, user, driver, me } = useDriverMe(), { meta } = useSession(), runs = useApi<{ past: Run[] }>(driver ? '/driver/runs' : null), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  useScreen('dpay', ready && (!driver || Boolean((me.data && runs.data) || me.error)));
  if (ready && !driver) return <NoDriver user={user} />;
  if (!me.data || !runs.data) return me.error ? <><Bar /><Title k="Pay" t="We couldn’t load your pay." d={me.error.message} /></> : <Opening k="Pay" />;
  const d = me.data, s = d.stats;
  const bank = async () => { setErr(''); setBusy(true); try { const r = await api<{ url: string }>('/driver/payouts', { method: 'POST' }); location.assign(r.url); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); } };
  return <>
    <Bar />
    <Title k="Pay" t={money(s.weekCents)} d={`Earned in the last seven days${s.dueCents ? ` · ${money(s.dueCents)} on its way` : ''}. Pay goes out a day after each run.`} />
    <Grid><Stat a="Runs finished" b={s.done} /><Stat a="Earned so far" b={money(s.cents)} /><Stat a="On its way" b={money(s.dueCents)} /></Grid>
    <Stack>
      {d.payoutsReady ? <Detail icon="check" t="Your bank" d="Your bank account is connected." /> : meta.paymentsOn && !meta.testPayments ? <Item icon="clock" onClick={bank} t={d.connected ? 'Finish bank setup' : 'Connect my bank'} d={busy ? 'Opening Stripe…' : 'So we can pay you a day after each run.'} /> : <Detail icon="clock" t="Your bank" d={meta.testPayments ? 'Test mode: runs work without a bank account.' : 'Online payments aren’t switched on yet. We’ll ask for your bank before your first paid run.'} />}
      {runs.data.past.map((r) => <Item key={r.id} to={`/driver/run/${r.id}`} icon="Driver" t={`${r.leg === 'out' ? 'Delivery' : 'Pickup'} · ${money(r.payCents)}`} d={`${fmt(r.arriveAt.slice(0, 10))} · ${r.status === 'done' ? (r.paid ? 'Paid' : 'Finished · pay on its way') : r.status === 'missed' ? 'Not finished in time' : 'Called off'}`} />)}
    </Stack>
    <Err>{err}</Err>
    <Actions><Btn to="/driver">See runs</Btn></Actions>
  </>;
}
export function DriverProfile() {
  const { ready, user, driver, me } = useDriverMe(), { refresh } = useSession(), { part = '' } = useLocalSearchParams<{ part?: string }>();
  const [d, setD] = useState<DriverForm | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [saved, setSaved] = useState<{ status: string; checks: Me['checks'] } | null>(null);
  useEffect(() => { if (me.data) setD(driverBody(me.data)); }, [me.data]);
  useScreen(`dprofile-${part}`, ready && (!driver || Boolean(d || me.error)));
  if (ready && !driver) return <NoDriver user={user} />;
  if (!d || !me.data) return me.error ? <><Bar /><Title k="Profile" t="We couldn’t load your profile." d={me.error.message} /></> : <Opening k="Profile" />;
  const save = async (x: Partial<DriverForm>, stay = false) => { const next = { ...d, ...x }; setErr(''); setBusy(true); try { const r = await api<{ status: string; checks: Me['checks'] }>('/driver', { method: 'PUT', body: driverBody(next) }); setD(next); setSaved(r); void refresh(); void me.reload(); if (!stay) goTo('/driver/profile', 'replace'); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  if (part === 'details') return <>
    <BackBar to="/driver/profile" num="Driver · Profile" />
    <Title k="Your details" t="How you drive." />
    <Form busy={busy} error={err} action="Save" back="/driver/profile" backText="Cancel" onSubmit={(v) => {
      const x: Partial<DriverForm> = { kind: v.kind === 'company' ? 'company' : 'solo', company: v.company ?? '', name: v.name ?? '', phone: v.phone ?? '', zip: v.zip ?? '', radiusMiles: Number(v.radius) || 0, vehicle: v.vehicle as DriverForm['vehicle'], crew: Number(v.crew) || 1 };
      if ((x.name ?? '').trim().length < 2) return setErr('Enter your name.'); if (x.kind === 'company' && (x.company ?? '').trim().length < 2) return setErr('Enter your company name.'); if ((x.phone ?? '').replace(/\D/g, '').length < 10) return setErr('Enter a phone number with the area code.'); if (!/^\d{5}$/.test(x.zip ?? '')) return setErr('Enter a five-digit ZIP.'); if (!x.radiusMiles) return setErr('How far will you drive?');
      void save(x);
    }}>
      <Select t="Account" name="kind" value={d.kind} options={[['solo', 'Individual'], ['company', 'Company']]} />
      <Field t="Company name, if a company" name="company" value={d.company} full required={false} autoComplete="organization" maxLength={80} />
      <Field t="Your full name" name="name" value={d.name} full autoComplete="name" maxLength={80} />
      <Field t="Phone for the day of a run" name="phone" value={d.phone} full type="tel" autoComplete="tel" maxLength={20} />
      <Field t="ZIP you start from" name="zip" value={d.zip} pattern="[0-9]{5}" maxLength={5} inputMode="numeric" />
      <Field t="Miles you’ll drive" name="radius" value={d.radiusMiles} type="number" min={1} max={200} />
      <Select t="Vehicle" name="vehicle" value={d.vehicle} options={VEHICLES.map((v) => [v.id, v.label] as [string, string])} />
      <Field t="People you can send" name="crew" value={d.crew} type="number" min={1} max={20} full />
    </Form>
  </>;
  if (part === 'papers') return <>
    <BackBar to="/driver/profile" num="Driver · Papers" />
    <Title k="Your papers" t="Documents stay private." d="Only Venue 44 staff can open them. A person checks them before your first run." />
    <Stack>
      <PrivatePaper label={d.licenseDocId ? 'Replace driver’s license' : 'Step 1 · Driver’s license'} done={Boolean(d.licenseDocId)} onDone={(id) => setD({ ...d, licenseDocId: id })} />
      <PrivatePaper label={d.insuranceDocId ? 'Replace vehicle insurance card' : 'Step 1 · Vehicle insurance card'} done={Boolean(d.insuranceDocId)} onDone={(id) => setD({ ...d, insuranceDocId: id })} />
    </Stack>
    {d.insuranceDocId ? <div className="fields"><label className="full">Step 2 · The date your insurance ends<input type="date" min={todayCentral()} defaultValue={d.insuranceExpires ?? ''} onChange={(e) => setD({ ...d, insuranceExpires: e.target.value || null })} /></label></div> : null}
    <Err>{err}</Err>
    <Actions><Btn busy={busy} disabled={Boolean(d.insuranceDocId && !d.insuranceExpires)} onClick={() => void save({})}>{d.insuranceDocId && !d.insuranceExpires ? 'Add the end date to save' : 'Step 3 · Save my papers'}</Btn><Btn kind="link" to="/driver/profile">Cancel</Btn></Actions>
    <Note>Three steps: upload both papers, add the date your insurance ends, then save. Nothing is sent to us until you save.</Note>
  </>;
  const checks = saved?.checks ?? me.data.checks, status = saved?.status ?? me.data.status;
  return <>
    <Bar />
    <Title k={`Profile · ${status === 'live' ? 'Ready to drive' : status === 'review' ? 'In review' : status === 'waitlist' ? 'Waiting list' : 'Paused'}`} t={d.company || d.name} d={saved ? (status === 'live' ? 'Saved. You can take runs.' : 'Saved.') : `${VEHICLES.find((v) => v.id === d.vehicle)?.label ?? ''} · ${d.radiusMiles} mi from ${d.zip}`} />
    <Stack>{checks.map((c) => <Detail key={c.kind} icon={checkIcon(c.result)} t={c.result === 'flag' ? 'Needs you' : c.result === 'skip' ? 'Not checked yet' : 'Done'} d={c.detail} />)}</Stack>
    <Stack>
      <Item to="/driver/profile?part=details" icon="edit" t="Your details" d="Name, phone, where you start and your vehicle" />
      <Item to="/driver/profile?part=papers" icon="check" t="Your papers" d={d.licenseDocId && d.insuranceDocId ? (me.data.docsVerified ? 'License and insurance checked' : 'Received · A person checks them') : 'Driver’s license and vehicle insurance'} />
      <Item to="/driver/pay" icon="Driver" t="Pay" d="What you’ve earned and your bank" />
    </Stack>
    <Actions><Btn to="/driver">See runs</Btn></Actions>
  </>;
}
