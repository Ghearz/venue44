/* The host's screens in the design kit's look: home, the four details, the plan, the budget and sign-in.
   Everything here reads and writes the real API. The plan preview is the real checklist for the event type, dated from the host's own day. */
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { api, setToken, useApi } from '../lib/api';
import { useSession } from '../lib/session';
import { eventType } from '../shared/catalog';
import { addDays, todayCentral, zipCity } from '../shared/rules';
import { Gallery, photoFor, useFrame, usePhoto, useScreen, type Photo } from './frame.web';
import { A, Actions, BackBar, Btn, Err, Facts, Field, fmt, Form, goTo, Icon, Item, money, Note, Select, Stack, Title } from './ui.web';

/** The kit's seven occasions, in its order, against the app's event types. */
export const TYPES: [string, string][] = [['kids', 'Kids party'], ['wedding', 'Wedding'], ['birthday', 'Birthday'], ['baby', 'Baby shower'], ['reunion', 'Family reunion'], ['holiday', 'Holiday party'], ['other', 'Other']];
const typeLabel = (id: string) => TYPES.find(([t]) => t === id)?.[1] ?? 'Event';
const occasion = (id: string) => (id === 'other' ? 'Celebration' : typeLabel(id));
const STORIES: [Photo, string, string][] = [['cake', 'Kids party', 'kids'], ['wedding', 'Wedding', 'wedding'], ['lights', 'Birthday', 'birthday']];
const tables = (guests: number) => Math.ceil(guests / 6);
/** The kit's sample details: a kids party for 24 in 75034, on March 13 (or nine weeks out once that is too close). */
export function sample() { const today = todayCentral(); return { type: 'kids', date: today <= '2027-02-01' ? '2027-03-13' : addDays(today, 63), guests: '24', zip: '75034' }; }
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

type Step = { id?: string; key: string; label: string; kind: 'quote' | 'rent' | 'print' | 'task'; target: string; weeks: number; status?: 'open' | 'started' | 'done' | 'skipped' };
type Ev = { id: string; type: string; title: string; date: string; guests: number; zip: string; budgetCents: number; spentCents: number; checklist: Step[]; asked: { category: string; status: string; n: number }[]; rented: { category: string | null; name: string; quantity: number; status: string }[]; printed: { slug: string; status: string }[] };
type Basics = { type: string; date: string; guests: number; zip: string };

/* ---------- Home ---------- */
export function Home() {
  const { user, ready } = useSession(), [story, setStory] = useState(0);
  const { data } = useApi<{ events: { id: string; date: string }[] }>(user ? '/events' : null);
  const today = todayCentral(), next = data?.events.find((e) => e.date >= today) ?? data?.events.at(-1);
  useScreen('home', ready && (!user || Boolean(data)));
  usePhoto(STORIES[story][0]);
  const f = useFrame(), move = (n: number) => setStory((s) => (s + n + STORIES.length) % STORIES.length);
  const s = sample();
  return <>
    <div className="eyebrow"><Icon k="pin" size={17} />Frisco, Texas</div>
    <h1 id="title">Four details.<br /><span>One {story === 1 ? 'wedding' : 'party'} plan.</span></h1>
    <p>See what to book and when, from the first invitation to the last chair picked up.</p>
    <Actions>{next ? <><Btn to={`/plan/${next.id}`}>Open my plan</Btn><Btn kind="link" to="/plan/new">Plan another event</Btn></>
      : <><Btn to={`/plan/new?type=${STORIES[story][2]}`}>Build my plan</Btn><Btn kind="link" to={`/plan/preview?${new URLSearchParams({ ...s, sample: '1' })}`}>See a sample</Btn></>}</Actions>
    <Gallery><b>0{story + 1} / 03</b><span>{STORIES[story][1]}</span><button type="button" aria-label="Previous scene" onClick={() => { move(-1); f.bump(); }}><Icon k="prev" /></button><button type="button" aria-label="Next scene" onClick={() => { move(1); f.bump(); }}><Icon k="right" /></button></Gallery>
  </>;
}

/* ---------- The four details ---------- */
export function Edit() {
  const p = useLocalSearchParams<{ type?: string; date?: string; guests?: string; zip?: string }>(), s = sample();
  const v = { type: one(p.type) || s.type, date: one(p.date) || s.date, guests: one(p.guests) || s.guests, zip: one(p.zip) || s.zip };
  const [error, setError] = useState('');
  useScreen('edit');
  usePhoto(photoFor(v.type));
  const min = addDays(todayCentral(), 1);
  const submit = (f: Record<string, string>) => {
    if (!f.date || f.date < min) return setError('Pick a date after today.');
    if (!(Number(f.guests) >= 1)) return setError('How many guests?');
    if (!/^\d{5}$/.test(f.zip)) return setError('Enter a five-digit ZIP.');
    goTo(`/plan/preview?${new URLSearchParams({ type: f.type, date: f.date, guests: String(Number(f.guests)), zip: f.zip })}`);
  };
  return <>
    <BackBar to="/" num="Host · 01 / 02" />
    <Title k="The occasion" t="What are we planning?" d="Four details are enough to get your first dates." />
    <Form onSubmit={submit} action="Show my plan" error={error}>
      <Select t="Event type" name="type" value={v.type} options={TYPES} />
      <Field t="Event date" name="date" value={v.date} full type="date" min={min} max="2099-12-31" />
      <Field t="Guests" name="guests" value={v.guests} type="number" min={1} max={5000} />
      <Field t="Event ZIP" name="zip" value={v.zip} pattern="[0-9]{5}" maxLength={5} inputMode="numeric" title="Enter five digits" />
    </Form>
    <Note>Try the sample details or change them. Nothing is saved until you choose Save my plan.</Note>
  </>;
}

/* ---------- The plan ---------- */
const due = (date: string, weeks: number) => { const d = addDays(date, -7 * weeks), t = todayCentral(); return d < t ? t : d; };
function subtitle(s: Step, e: Basics, ev?: Ev) {
  if (s.status === 'done') return s.key === 'own' ? 'Done · tap to reopen' : 'Done';
  if (ev) {
    if (s.kind === 'quote') { const q = ev.asked.filter((x) => x.category === s.target); if (q.some((x) => x.status === 'won')) return 'Quote accepted'; const r = q.find((x) => x.status === 'quoted'); if (r) return r.n === 1 ? '1 quote to compare' : `${r.n} quotes to compare`; if (q.some((x) => x.status === 'new')) return 'Waiting for replies'; }
    if (s.kind === 'rent') { const r = ev.rented.filter((x) => x.category === s.target && (x.category !== 'Tables and chairs' || /table/i.test(x.name) === /table/i.test(s.label))); if (r.length) return r.map((x) => `${x.quantity} × ${x.name} · ${x.status === 'pending' ? 'Waiting for shop' : x.status === 'accepted' ? 'Shop accepted' : x.status}`).join(', '); }
    if (s.kind === 'print') { const r = ev.printed.find((x) => x.slug === s.target); if (r) return r.status === 'proof' ? 'Check your proof' : r.status === 'shipped' ? 'Shipped' : 'In the works'; }
  }
  if (s.key === 'own') return 'Mark as done';
  if (s.key === 'chairs') return `${e.guests} chairs · Delivery`;
  if (s.key === 'tables') return `${tables(e.guests)} tables of up to six · Delivery`;
  if (s.kind === 'quote') return s.target === 'spaces' ? 'Compare spaces that fit your date' : 'Check who fits your plans';
  if (s.kind === 'rent') return 'Delivery and pickup';
  if (s.kind === 'print') return 'Choose a design route';
  if (s.target === 'insurance') return 'What a one-day policy covers';
  return 'Tell everyone the final number';
}
function link(s: Step, e: Basics): string | null {
  if (s.kind === 'quote') return `/find?${new URLSearchParams({ category: s.target, date: e.date, zip: e.zip, type: e.type, ...(['spaces', 'food'].includes(s.target) ? { guests: String(e.guests) } : { n: String(e.guests) }) })}`;
  if (s.kind === 'rent') return `/rentals?${new URLSearchParams({ category: s.target, guests: String(e.guests), date: e.date, type: e.type, zip: e.zip })}`;
  if (s.kind === 'print') return `/print/${s.target}`;
  if (s.target === 'insurance') return '/insurance';
  return null;
}
/** The kit shows the next four things to do. The rest of the real checklist opens below on request. */
function Rows({ steps, e, ev, toggle, all, setAll }: { steps: Step[]; e: Basics; ev?: Ev; toggle?: (s: Step) => void; all: boolean; setAll: (b: boolean) => void }) {
  const list = steps.filter((s) => s.status !== 'skipped').map((s, i) => ({ s, i, d: due(e.date, s.weeks) }))
    .sort((a, b) => Number(a.s.status === 'done') - Number(b.s.status === 'done') || a.d.localeCompare(b.d) || a.i - b.i);
  const hot = list.find((x) => x.s.status !== 'done'), shown = all ? list : list.slice(0, 4), f = useFrame();
  return <><Stack>{shown.map(({ s, d }) => {
    const to = s.key === 'own' ? null : link(s, e), c = hot?.s === s ? 'hot' : '', k = s.id ?? s.key;
    const props = { time: fmt(d), dateTime: d, t: s.label, d: subtitle(s, e, ev), className: c };
    if (s.key === 'own' && toggle) return <Item key={k} {...props} time={undefined} icon={s.status === 'done' ? 'check' : 'circle'} onClick={() => toggle(s)} label={`${s.label}. ${s.status === 'done' ? 'Done. Tap to reopen' : 'Mark as done'}`} />;
    return to ? <Item key={k} {...props} to={to} /> : <Item key={k} {...props} onClick={() => toggle?.(s)} />;
  })}</Stack>
  {list.length > 4 ? <div className="bar" style={{ marginTop: 10 }}><Btn kind="link" icon={false} onClick={() => { setAll(!all); f.bump(); }}>{all ? 'Show the next four' : `See all ${list.length} steps`}</Btn><span className="num">{list.filter((x) => x.s.status === 'done').length} of {list.length} done</span></div> : null}</>;
}
function Head({ e, edit }: { e: Basics; edit: string }) {
  return <>
    <div className="bar"><div className="eyebrow">{occasion(e.type)} · {e.zip}</div><Btn kind="link" icon="edit" to={edit}>Edit</Btn></div>
    <h1 id="title">Your plan for {fmt(e.date)}</h1>
    <p>{fmt(e.date, true)} · {e.guests} guests · {tables(e.guests)} tables of up to six</p>
    {zipCity(e.zip) ? null : <Note>This ZIP is outside our Frisco pilot area, so fewer shops will match. Your checklist still works.</Note>}
  </>;
}

/** The host's own details as a draft: the real checklist, not saved until they sign in. */
export function Preview() {
  const p = useLocalSearchParams<{ type?: string; date?: string; guests?: string; zip?: string; sample?: string }>(), { user, ready } = useSession();
  const s = sample(), e: Basics = { type: eventType(one(p.type) || s.type).id, date: one(p.date) || s.date, guests: Number(one(p.guests)) || Number(s.guests), zip: one(p.zip) || s.zip };
  const q = new URLSearchParams({ type: e.type, date: e.date, guests: String(e.guests), zip: e.zip });
  const [step, setStep] = useState<'plan' | 'save'>('plan'), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [all, setAll] = useState(false);
  useScreen('plan', ready, true, step === 'plan');
  usePhoto(photoFor(e.type));
  const save = async () => {
    setBusy(true); setErr('');
    try { const made = await api<{ id: string }>('/events', { body: { type: e.type, title: `My ${typeLabel(e.type).toLowerCase()}`, date: e.date, guests: e.guests, zip: e.zip, budgetCents: 0 } }); goTo(`/plan/${made.id}`, 'replace'); }
    catch (x) { setErr((x as Error).message); setBusy(false); }
  };
  if (step === 'save') return <>
    <BackBar onBack={() => setStep('plan')} num="Save · 01 / 02" />
    <CodeSignIn kicker="Save your plan" title="Where should we send your code?" after={save} />
  </>;
  return <>
    <Head e={e} edit={`/plan/new?${q}`} />
    <Rows steps={eventType(e.type).list} e={e} all={all} setAll={setAll} />
    <Err>{err}</Err>
    <Actions>{user ? <Btn busy={busy} onClick={save}>Save my plan</Btn> : <Btn onClick={() => setStep('save')}>Save my plan</Btn>}<Btn kind="link" to={`/plan/new?${q}`}>Edit details</Btn></Actions>
    <Note>{p.sample ? 'These are sample details. ' : ''}Dates count back from your event. Saving needs only an email, with no password.</Note>
  </>;
}

/** A saved event: its checklist, the budget, a task of your own and the details. */
export function Plan() {
  const { id, view } = useLocalSearchParams<{ id: string; view?: string }>();
  const { data: ev, error, reload } = useApi<Ev>(id ? `/events/${id}` : null);
  const [local, setLocal] = useState<Record<string, Step['status']>>({}), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [all, setAll] = useState(false);
  const v = one(view);
  useScreen(v || 'plan', Boolean(ev || error), true);
  usePhoto(ev ? photoFor(ev.type) : undefined);
  const f = useFrame();
  useEffect(() => { setErr(''); }, [v]);
  if (!ev) return error ? <><Title k="Your plan" t="We couldn’t open this plan." d={error.message} /><Actions><Btn onClick={() => void reload()}>Try again</Btn><Btn kind="link" to="/plan">All my events</Btn></Actions></> : <div className="loading"><Title k="Your plan" t="Opening your plan" /></div>;
  const base = `/plan/${ev.id}`, steps = ev.checklist.map((s) => ({ ...s, status: (s.id && local[s.id]) || s.status }));
  const run = async (fn: () => Promise<unknown>, then?: () => void) => { setBusy(true); setErr(''); try { await fn(); await reload(); then?.(); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); } };
  const toggle = (s: Step) => { if (!s.id) return; const to = s.status === 'done' ? 'open' : 'done'; setLocal((l) => ({ ...l, [s.id!]: to })); f.bump(); api(`/checklist/${s.id}`, { method: 'PATCH', body: { status: to } }).catch((x) => { setLocal((l) => ({ ...l, [s.id!]: s.status })); setErr((x as Error).message); }); };
  const arranged = ev.rented.length + ev.asked.filter((a) => a.status !== 'lost').length + ev.printed.length;

  if (v === 'add') return <>
    <BackBar to={base} />
    <Title k="Checklist" t="One more thing" />
    <Form onSubmit={(x) => x.text?.trim() && run(() => api(`/events/${ev.id}/checklist`, { body: { label: x.text.trim() } }), () => goTo(base, 'replace'))} action="Add to plan" busy={busy} error={err}>
      <Field t="Your task" name="text" full maxLength={62} placeholder="Pick up the candles" autoFocus />
    </Form>
  </>;
  if (v === 'budget') { const left = ev.budgetCents - ev.spentCents; return <>
    <BackBar to={base} />
    <Title k="Budget" t="A working estimate" d="Only accepted quotes and paid orders count." />
    {ev.budgetCents ? <Facts rows={[['Your budget', money(ev.budgetCents)], ['Booked so far', money(ev.spentCents)], [left < 0 ? 'Over by' : 'Left', money(Math.abs(left))]]} /> : <Facts rows={[['Booked so far', money(ev.spentCents)], ['Your budget', 'Not set']]} />}
    <Form onSubmit={(x) => run(() => api(`/events/${ev.id}`, { method: 'PATCH', body: { title: ev.title, date: ev.date, guests: ev.guests, zip: ev.zip, budgetCents: Math.round(Number(x.budget || 0) * 100) } }))} action={ev.budgetCents ? 'Update budget' : 'Set a budget'} busy={busy} error={err} back={base} backText="Back to plan">
      <Field t="Total budget in dollars" name="budget" full type="number" min={0} max={1000000} value={ev.budgetCents ? ev.budgetCents / 100 : ''} inputMode="decimal" required={false} />
    </Form>
  </>; }
  if (v === 'edit') { const min = addDays(todayCentral(), 1); return <>
    <BackBar to={base} num="Host · 01 / 02" />
    <Title k="The occasion" t="What are we planning?" d="Change a detail and your dates move with it." />
    <Form onSubmit={(x) => { if (!x.date || x.date < min) return setErr('Pick a date after today.'); if (!/^\d{5}$/.test(x.zip)) return setErr('Enter a five-digit ZIP.'); void run(() => api(`/events/${ev.id}`, { method: 'PATCH', body: { title: ev.title, date: x.date, guests: Number(x.guests), zip: x.zip, budgetCents: ev.budgetCents } }), () => goTo(base, 'replace')); }} action="Save details" busy={busy} error={err}>
      <Select t="Event type" name="type" value={ev.type} options={TYPES.filter(([t]) => t === ev.type)} />
      <Field t="Event date" name="date" value={ev.date} full type="date" min={min} max="2099-12-31" />
      <Field t="Guests" name="guests" value={ev.guests} type="number" min={1} max={5000} />
      <Field t="Event ZIP" name="zip" value={ev.zip} pattern="[0-9]{5}" maxLength={5} inputMode="numeric" title="Enter five digits" />
    </Form>
    <Note>{arranged ? `You already have ${arranged} ${arranged === 1 ? 'booking or request' : 'bookings and requests'} for ${fmt(ev.date)}. Only your open checklist dates move. Tell those shops yourself before you change the date.` : 'Only your open checklist dates move. The event type stays as it is.'}</Note>
  </>; }
  return <>
    <Head e={ev} edit={`${base}?view=edit`} />
    <Rows steps={steps} e={ev} ev={ev} toggle={toggle} all={all} setAll={setAll} />
    <Err>{err}</Err>
    <div className="bar" style={{ marginTop: 14 }}><Btn kind="link" icon="plus" to={`${base}?view=add`}>Add a task</Btn><Btn kind="link" icon="right" to={`${base}?view=budget`}>View budget</Btn></div>
  </>;
}

/** All of a host's events. */
export function Events() {
  const { user, ready } = useSession();
  const { data, error } = useApi<{ events: { id: string; type: string; title: string; date: string; guests: number; done: number; total: number }[] }>(user ? '/events' : null);
  useScreen('events', ready && (!user || Boolean(data || error)));
  usePhoto(data?.events[0] ? photoFor(data.events[0].type) : undefined);
  if (ready && !user) return <><Title k="Your plans" t="Sign in to see your plans." d="Your saved events and checklists are kept with your email." /><Actions><Btn to="/sign-in?next=/plan">Sign in</Btn><Btn kind="link" to="/plan/new">Build a plan</Btn></Actions></>;
  if (!data) return error ? <Title k="Your plans" t="We couldn’t load your plans." d={error.message} /> : <div className="loading"><Title k="Your plans" t="Opening your plans" /></div>;
  if (!data.events.length) return <><Title k="Your plans" t="Nothing planned yet." d="Four details are enough to get your first dates." /><Actions><Btn to="/plan/new">Build my plan</Btn></Actions></>;
  return <>
    <Title k="Your plans" t={data.events.length === 1 ? 'One event.' : `${data.events.length} events.`} />
    <Stack>{data.events.map((e) => <Item key={e.id} to={`/plan/${e.id}`} time={fmt(e.date)} dateTime={e.date} t={e.title} d={`${e.guests} guests · ${e.done} of ${e.total} done`} />)}</Stack>
    <Actions><Btn to="/plan/new">Plan another event</Btn></Actions>
  </>;
}

/* ---------- Sign-in by emailed code ---------- */
export function CodeSignIn({ kicker, title, after }: { kicker: string; title: string; after: () => void | Promise<void> }) {
  const { refresh } = useSession(), [email, setEmail] = useState(''), [sent, setSent] = useState(false), [shown, setShown] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  useScreen(sent ? 'code' : 'email');
  const ask = async (v: Record<string, string>) => { setBusy(true); setErr(''); try { const r = await api<{ code?: string }>('/auth/code', { body: { email: v.email } }); setEmail(v.email); setShown(r.code ?? ''); setSent(true); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); } };
  const verify = async (v: Record<string, string>) => { setBusy(true); setErr(''); try { const r = await api<{ token?: string }>('/auth/verify', { body: { email, code: v.code.trim(), ...(v.name?.trim() ? { name: v.name.trim() } : {}) } }); if (r.token) await setToken(r.token); await refresh(); await after(); } catch (x) { setErr((x as Error).message); setBusy(false); } };
  if (!sent) return <>
    <Title k={kicker} t={title} d="We email you a six-digit code. There’s no password to remember." />
    <Form id="email" onSubmit={ask} action="Email me a code" busy={busy} error={err}>
      <Field t="Email" name="email" full type="email" inputMode="email" autoComplete="email" maxLength={200} autoFocus />
    </Form>
    <Note>By continuing you agree to the <A to="/legal/terms">terms</A> and <A to="/legal/privacy">privacy policy</A>.</Note>
  </>;
  return <>
    <Title k={kicker} t="Check your email." d={`We sent a code to ${email}. It works for 15 minutes.`} />
    {shown ? <Note>Demo mode: no email was sent. Your code is {shown}.</Note> : null}
    <Form id="code" onSubmit={verify} action="Continue" busy={busy} error={err} back={() => { setSent(false); setErr(''); }} backText="Use another email">
      <Field t="Six-digit code" name="code" full inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" autoFocus />
      <Field t="Your name, if you’re new" name="name" full autoComplete="name" maxLength={80} required={false} />
    </Form>
  </>;
}
export function SignIn() {
  const { next } = useLocalSearchParams<{ next?: string }>(), n = one(next), to = n && /^\/(?![/\\])/.test(n) ? n : '/plan';
  usePhoto('wedding');
  return <><BackBar to="/" /><CodeSignIn kicker="Sign in" title="Sign in or join." after={() => goTo(to, 'replace')} /></>;
}
