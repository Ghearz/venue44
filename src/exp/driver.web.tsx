/* The driver's screens in the design kit's look (dark navy panel, tan action, sunlight mode), on the real runs API. */
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, useApi, type ApiError } from '../lib/api';
import { useSession } from '../lib/session';
import { counted, VEHICLES, vehicleLabel, nextStep } from '../shared/driving';
import { dayName, hmFull } from '../ui/day';
import { todayCentral } from '../shared/rules';
import { choose } from '../ui/upload';
import { useLive } from '../ui/live';
import { LiveMap } from '../ui/livemap';
import { blankDriver, driverBody, type DriverForm, type Me, type Run } from '../ui/driver';
import { useFrame, useScreen } from './frame.web';
import { A, Actions, BackBar, Btn, Detail, Err, Field, fmt, Form, goTo, Icon, Item, money, Note, Select, Stack, Title } from './ui.web';

const day = (iso: string) => iso.slice(0, 10);
const loadText = (r: Pick<Run, 'load'>) => r.load.map(counted).join(', ') || 'Load list from the shop';
const window2 = (a: string, mins = 60) => `${hmFull(a).replace(/\s?[AP]M$/, '')}–${hmFull(new Date(Date.parse(a) + mins * 60_000).toISOString())}`;
const legWord = (r: Run) => (r.leg === 'out' ? 'Delivery' : 'Pickup');
const miles = (r: Run) => `${Math.max(1, Math.round(r.miles * 10) / 10)} mi`;
/** The kit's delivery() wording for where a run stands. */
const stateWord = (r: Run) => r.status === 'open' ? 'Run posted' : r.status === 'taken' ? 'Driver assigned' : r.status === 'loaded' ? (r.leg === 'out' ? 'Loaded · on the way' : 'Loaded · heading back') : r.status === 'arrived' ? (r.leg === 'out' ? 'Arrived · photo due' : 'Arrived · load up') : r.status === 'done' ? (r.leg === 'out' ? 'Photo received' : 'Returned to the shop') : 'Not finished';

/** The bar on every driver screen: where you are, and the sunlight switch. */
export function Bar({ label = 'Frisco · Pilot' }: { label?: string }) {
  const f = useFrame();
  return <div className="bar"><span className="num">{label}</span><Btn kind="link" icon="sun" onClick={() => f.setSun(!f.sun)}>{f.sun ? 'Standard' : 'Sunlight'}</Btn></div>;
}

/* ---------- Intro and board ---------- */
export function Runs() {
  const { ready, driver, user } = useSession();
  const me = useApi<Me>(driver ? '/driver' : null), runs = useApi<{ active: Run[]; open: Run[]; past: Run[] }>(driver ? '/driver/runs' : null);
  useEffect(() => { if (!driver) return; const t = setInterval(() => void runs.reload(), 45_000); return () => clearInterval(t); }, [driver, runs.reload]);
  useScreen(driver ? 'runs' : 'intro', ready && (!driver || Boolean((me.data && runs.data) || me.error || runs.error)));
  if (!driver) return <>
    <Bar />
    <Title k="For drivers" t="See the load first." d="Check the pay, miles, time window and load before you take a run." />
    <Stack>
      <Detail icon="Driver" t="Solo or company" d="Use a car, van or box truck that fits the job." />
      <Detail icon="clock" t="Before the first run" d="License and vehicle insurance need human review." />
    </Stack>
    <Actions><Btn to={user ? '/driver/join' : '/sign-in?next=/driver/join'}>Set up a vehicle</Btn>{user ? null : <Btn kind="link" to="/sign-in?next=/driver">I already drive</Btn>}</Actions>
  </>;
  const d = me.data, data = runs.data, err = me.error || runs.error;
  if (!d || !data) return err ? <><Bar /><Title k="Runs" t="We couldn’t load your runs." d={err.message} /><Actions><Btn onClick={() => { void me.reload(); void runs.reload(); }}>Try again</Btn></Actions></> : <div className="loading"><Bar /><Title k="Runs" t="Opening your runs" /></div>;
  const first = d.name.split(' ')[0];
  return <>
    <Bar label={`${vehicleLabel(d.vehicle)} · ${d.radiusMiles} mi from ${d.city || d.zip}`} />
    <Title k={d.status === 'live' ? 'Available runs' : 'Driver · checks'} t={d.status !== 'live' ? `Almost there, ${first}.` : data.active.length ? `You’re on, ${first}.` : data.open.length ? `${data.open.length === 1 ? 'One run' : `${data.open.length} runs`} near you.` : 'No posted runs.'}
      d={d.status === 'live' ? (d.stats.weekCents ? `${money(d.stats.weekCents)} earned in the last seven days.` : 'Shops post most runs early in the week for Friday to Sunday.') : d.status === 'suspended' ? 'Your runs are on hold. Contact us if you think this is a mistake.' : 'You can take runs as soon as these checks clear.'} />
    {d.status !== 'live' ? <Stack>{d.checks.map((c) => <Detail key={c.kind} icon={c.result === 'flag' ? 'clock' : c.result === 'skip' ? 'circle' : 'check'} t={c.result === 'flag' ? 'Needs you' : c.result === 'skip' ? 'Not checked yet' : 'Done'} d={c.detail} />)}</Stack> : null}
    {data.active.length || data.open.length ? <Stack>
      {data.active.map((r) => <Item key={r.id} to={`/driver/run/${r.id}`} icon="Driver" className="hot" t={`${legWord(r)} · ${stateWord(r)}`} d={`${dayName(r.arriveAt)} · ${hmFull(r.etaAt)} · ${money(r.payCents)}`} />)}
      {data.open.map((r) => <Item key={r.id} to={`/driver/run/${r.id}`} icon="Driver" t={`${money(r.payCents)} for ${miles(r)}`} d={`${fmt(day(r.arriveAt))} · ${window2(r.arriveAt)} · ${vehicleLabel(r.vehicle)} · ${loadText(r)}${r.isSample ? ' · Sample' : ''}`} />)}
    </Stack> : null}
    <Actions>{d.status !== 'live' ? <Btn to="/driver/profile">Fix in my profile</Btn> : data.open.length || data.active.length ? null : <Btn kind="secondary" to="/driver/profile">Change my distance</Btn>}<Btn kind="link" to="/driver/pay">Pay</Btn></Actions>
    <Note>Make updates only when parked.</Note>
  </>;
}

/* ---------- Sign-up ---------- */
const SAY = { live: ['You’re ready to drive.', 'Take your first run whenever one suits you.'], review: ['Almost there.', 'A person checks your papers. We’ll email you when you can take runs.'], waitlist: ['You’re on the waiting list.', 'We’re opening around Frisco first. Your details are saved for when we reach you.'] } as const;
export function Paper({ label, done, onDone }: { label: string; done: boolean; onDone: (id: string) => void }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [name, setName] = useState('');
  const pick = async () => { setErr(''); try { const f = await choose(true); if (!f) return; setBusy(true); f.append('private', '1'); const r = await api<{ id: string; name: string }>('/files', { body: f }); setName(r.name); onDone(r.id); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); } };
  return <button type="button" className="item" onClick={pick} disabled={busy} aria-busy={busy || undefined}><Icon k={done ? 'check' : 'photo'} size={22} /><span><strong>{label}</strong><small>{err || (busy ? 'Uploading…' : done ? `${name || 'Received'} · Only Venue 44 staff can open it` : 'Photo or PDF. Only Venue 44 staff can open it.')}</small></span><Icon k="right" size={17} /></button>;
}
export function Join() {
  const { user, driver, ready, refresh, meta } = useSession();
  const [d, setD] = useState<DriverForm>(blankDriver), [step, setStep] = useState(0), [res, setRes] = useState<{ status: keyof typeof SAY; checks: Me['checks'] } | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { if (user) setD((o) => ({ ...o, name: o.name || user.name, phone: o.phone || user.phone })); }, [user]);
  useScreen(res ? 'joined' : `join${step}`, ready);
  if (ready && !user) return <><Bar /><Title k="Driver · 01 / 02" t="First, sign in." d="Your runs and your pay belong to your account." /><Actions><Btn to="/sign-in?next=/driver/join">Sign in or join</Btn></Actions></>;
  if (res) return <><Bar /><Title k="Driver · checks" t={SAY[res.status][0]} d={SAY[res.status][1]} /><Stack>{res.checks.map((c) => <Detail key={c.kind} icon={c.result === 'flag' ? 'clock' : c.result === 'skip' ? 'circle' : 'check'} t={c.result === 'flag' ? 'Needs you' : c.result === 'skip' ? 'Not checked yet' : 'Done'} d={c.detail} />)}</Stack><Actions><Btn to="/driver">{res.status === 'live' ? 'See open runs' : 'Go to my runs'}</Btn></Actions></>;
  if (driver) return <><Bar /><Title k="For drivers" t="You’re already signed up." /><Actions><Btn to="/driver">See my runs</Btn></Actions></>;
  if (step === 0) return <>
    <Bar />
    <Title k="Driver · 01 / 02" t="How do you drive?" />
    <Form onSubmit={(v) => {
      const x: DriverForm = { ...d, kind: v.kind === 'company' ? 'company' : 'solo', company: v.company ?? '', name: v.name ?? '', phone: v.phone ?? '', zip: v.zip ?? '', radiusMiles: Number(v.radius) || 0, vehicle: v.vehicle as DriverForm['vehicle'], crew: Number(v.crew) || 1 };
      setD(x); setErr('');
      if (x.name.trim().length < 2) return setErr('Enter your name.'); if (x.kind === 'company' && x.company.trim().length < 2) return setErr('Enter your company name.'); if (x.phone.replace(/\D/g, '').length < 10) return setErr('Enter a phone number with the area code.'); if (!/^\d{5}$/.test(x.zip)) return setErr('Enter a five-digit ZIP.'); if (!x.radiusMiles) return setErr('How far will you drive? Enter at least 1 mile.');
      setStep(1);
    }} action="View checks" error={err} back="/driver">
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
  const finish = async () => { setBusy(true); setErr(''); try { const r = await api<{ status: keyof typeof SAY; checks: Me['checks'] }>('/driver', { body: driverBody(d) }); setRes(r); void refresh(); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); } };
  return <>
    <Bar />
    <Title k="Driver · 02 / 02" t="Documents stay private." d="License and insurance are checked by a person before your first live run." />
    <Stack>
      <Paper label="Driver’s license" done={Boolean(d.licenseDocId)} onDone={(id) => setD((o) => ({ ...o, licenseDocId: id }))} />
      <Paper label="Vehicle insurance card" done={Boolean(d.insuranceDocId)} onDone={(id) => setD((o) => ({ ...o, insuranceDocId: id }))} />
    </Stack>
    {d.insuranceDocId ? <div className="fields"><label className="full">The date your insurance ends<input type="date" min={todayCentral()} defaultValue={d.insuranceExpires ?? ''} onChange={(e) => setD((o) => ({ ...o, insuranceExpires: e.target.value || null }))} /></label></div> : null}
    <Err>{err}</Err>
    <Actions><Btn busy={busy} disabled={Boolean(d.insuranceDocId && !d.insuranceExpires)} onClick={finish}>{d.insuranceDocId && !d.insuranceExpires ? 'Add the insurance end date' : 'Finish sign-up'}</Btn><Btn kind="link" onClick={() => setStep(0)}>Back</Btn></Actions>
    <Note>{meta.testPayments ? 'Test mode: you can skip the papers and add them later.' : 'You can also finish now and add papers from your profile. Runs open once they are checked.'} Payouts need a Stripe account, which opens when payments are switched on.</Note>
  </>;
}

/* ---------- One run ---------- */
const UNDO_MS = 6000;
export function RunPage() {
  const { id } = useLocalSearchParams<{ id: string }>(), { ready } = useSession();
  const { data: r, error, reload } = useApi<Run>(ready && id ? `/driver/runs/${id}` : null);
  const [view, setView] = useState<'' | 'eta' | 'give' | 'photo'>(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const [held, setHeld] = useState<string | null>(null), timer = useRef<ReturnType<typeof setTimeout> | null>(null), pendingStep = useRef<(() => void) | null>(null);
  const live = useLive(r && ['taken', 'loaded', 'arrived'].includes(r.status) ? r.id : null);
  useScreen(`run-${r?.status ?? ''}-${view}`, Boolean(r || error));
  // A bump on the road should not move the run on: each step waits six seconds, the kit's undo window, before it is sent.
  useEffect(() => () => { if (timer.current) { clearTimeout(timer.current); pendingStep.current?.(); } }, []);
  useEffect(() => { setErr(''); }, [view]);
  if (!r) return error ? <><Bar /><Title k="Run" t="This run is gone." d={(error as ApiError).message} /><Actions><Btn to="/driver">See my runs</Btn></Actions></> : <div className="loading"><Bar /><Title k="Run" t="Opening the run" /></div>;
  const run = async (fn: () => Promise<unknown>, then?: () => void) => { setBusy(true); setErr(''); try { await fn(); await reload(); then?.(); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); } };
  const head = `${legWord(r)} · ${fmt(day(r.arriveAt))}`, next = nextStep(r.leg, r.status);
  const loadRow = <Detail icon="Driver" t={loadText(r)} d={`${vehicleLabel(r.vehicle)} or larger · ${r.crew > 1 ? `${r.crew} people` : 'One person'} · ${r.leg === 'out' ? 'Delivery only' : 'Pickup only'}`} />;

  if (r.status === 'open') return <>
    <Bar />
    <Title k={head} t={`${money(r.payCents)} for ${miles(r)}`} d={`${r.shop.city} · ${window2(r.arriveAt)} · ${r.crew > 1 ? `${r.crew} people` : 'One person'}`} />
    <Stack>{loadRow}<Detail icon="pin" t="Address hidden" d="First successful claim gets the run. Check capacity before claiming." /></Stack>
    <Err>{err}</Err>
    <Actions><Btn busy={busy} onClick={() => run(() => api(`/driver/runs/${r.id}/take`, { method: 'POST' }))}>Take this run</Btn><Btn kind="link" to="/driver">Pass</Btn></Actions>
    <Note>{r.isSample ? 'This is a sample run. ' : ''}You get the address, gate notes and phone numbers once you take it.</Note>
  </>;

  if (r.status === 'done' || r.status === 'missed' || r.status === 'cancelled') return <>
    <Bar />
    <Title k={head} t={r.status === 'done' ? (r.paid ? 'Paid to you.' : stateWord(r)) : 'This run was not finished.'} d={r.status === 'done' ? `${money(r.payCents)} · ${r.paid ? 'Paid' : 'Payout pending until the provider confirms it'}` : 'No pay is due for it.'} />
    <Stack>{loadRow}</Stack>
    <Actions><Btn to="/driver">See my runs</Btn></Actions>
  </>;

  const atShop = r.leg === 'out' ? r.status === 'taken' : r.status === 'loaded', place = atShop ? r.shop : r.host;
  const shifted = Math.round((Date.parse(r.etaAt) - Date.parse(r.arriveAt)) / 60_000), canShift = ['taken', 'loaded'].includes(r.status) && !(r.leg === 'back' && r.status === 'loaded');
  const to = `${place.address ? `${place.address}, ` : ''}${place.city}, TX ${place.zip}`;

  if (view === 'eta') return <>
    <Bar />
    <Title k="Arrival update" t="When will you arrive?" d={`Planned for ${hmFull(r.arriveAt)}. The shop and host will see the new estimate.`} />
    <Form onSubmit={(v) => run(() => api(`/driver/runs/${r.id}/eta`, { body: { minutes: Number(v.eta) } }), () => setView(''))} action="Update arrival" busy={busy} error={err} back={() => setView('')}>
      <Select t="Revised ETA" name="eta" value={String(shifted)} options={[-15, 0, 10, 15, 30, 45, 60].map((m) => [String(m), `${hmFull(new Date(Date.parse(r.arriveAt) + m * 60_000).toISOString())} · ${m < 0 ? `${-m} min early` : m ? `${m} min late` : 'On time'}`] as [string, string])} />
    </Form>
  </>;
  if (view === 'give') return <>
    <Bar />
    <Title k={head} t="Give back this run?" d={`It goes back to other drivers, and ${r.shop.name} gets an email. Do it early, so someone else has time to take it.`} />
    <Err>{err}</Err>
    <Actions><Btn busy={busy} onClick={() => run(() => api(`/driver/runs/${r.id}/release`, { method: 'POST' }), () => goTo('/driver', 'replace'))}>Give back run</Btn><Btn kind="link" onClick={() => setView('')}>Keep it</Btn></Actions>
  </>;
  if (view === 'photo') return <Proof r={r} done={() => { setView(''); void reload(); }} cancel={() => setView('')} />;

  const press = () => {
    if (!next) return;
    if (next === 'done' && r.leg === 'out') return setView('photo');
    const send = () => { pendingStep.current = null; timer.current = null; setHeld(null); void run(() => api(`/driver/runs/${r.id}/step`, { body: { to: next } })); };
    pendingStep.current = send; setHeld(next); timer.current = setTimeout(send, UNDO_MS);
  };
  const undo = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; pendingStep.current = null; setHeld(null); };
  const label = next === 'loaded' ? 'Mark loaded' : next === 'arrived' ? 'Mark arrived' : r.leg === 'out' ? 'Attach photo' : 'Mark back at the shop';
  return <>
    <Bar />
    <Title k={head} t={held ? (held === 'loaded' ? 'Marking loaded…' : held === 'arrived' ? 'Marking arrived…' : 'Finishing…') : stateWord(r)} d={`${hmFull(r.etaAt)} estimated arrival${shifted ? ` · ${Math.abs(shifted)} min ${shifted > 0 ? 'late' : 'early'}` : ''} · ${money(r.payCents)}`} />
    <Stack>
      {loadRow}
      <Detail icon="pin" t={place.address || place.name || place.city} d={[atShop ? r.shop.name : r.host.name, place.city, r.note].filter(Boolean).join(' · ')} />
    </Stack>
    <Err>{err}</Err>
    <Actions>
      <Btn busy={busy} disabled={Boolean(held)} onClick={press}>{label}</Btn>
      {r.status === 'taken' ? <Btn kind="link" onClick={() => setView('give')}>Give back run</Btn> : canShift ? <Btn kind="link" onClick={() => setView('eta')}>Update ETA</Btn> : null}
    </Actions>
    <div className="bar" style={{ marginTop: 6 }}><a className="btn link" href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(to)}`} target="_blank" rel="noreferrer">Directions</a>{place.phone ? <a className="btn link" href={`tel:${place.phone.replace(/[^\d+]/g, '')}`}>Call {atShop ? 'the shop' : 'the host'} · {place.phone}</a> : null}</div>
    <Note>Make updates only when parked.</Note>
    {held ? <Btn kind="link" icon="reset" onClick={undo}>Undo last step</Btn> : null}
    {live.data ? <div style={{ marginTop: 18, borderRadius: 19, overflow: 'hidden' }}><LiveMap live={live.data} height={220} /></div> : null}
  </>;
}

/** The delivery photo. It stays on this device until the server has it, because back halls and barns have no signal. */
function Proof({ r, done, cancel }: { r: Run; done: () => void; cancel: () => void }) {
  const [shot, setShot] = useState<{ form: FormData; uri: string } | null>(null), [state, setState] = useState<'' | 'sending' | 'waiting'>(''), [err, setErr] = useState(''), sent = useRef('');
  useScreen(`proof-${shot ? 'shot' : 'none'}-${state}`);
  const take = async () => { setErr(''); try { const f = await choose(false, true); if (!f) return; f.append('private', '1'); sent.current = ''; setState(''); setShot({ form: f, uri: f.uri ?? '' }); } catch { setErr('The camera did not open. Allow it in your browser settings, then try again.'); } };
  const send = useCallback(async () => {
    if (!shot) return; setState('sending'); setErr('');
    try { if (!sent.current) sent.current = (await api<{ id: string }>('/files', { body: shot.form })).id; await api(`/driver/runs/${r.id}/step`, { body: { to: 'done', photoId: sent.current } }); done(); }
    catch (e) { const code = (e as ApiError).status; if (code === 409) return done(); if (code === 0) return setState('waiting'); setState(''); setErr((e as Error).message); }
  }, [shot, r.id, done]);
  useEffect(() => { if (state !== 'waiting') return; const t = setTimeout(send, 8_000); window.addEventListener('online', send); return () => { clearTimeout(t); window.removeEventListener('online', send); }; }, [state, send]);
  return <>
    <Bar />
    <Title k={`Delivery · ${fmt(day(r.arriveAt))}`} t={state === 'waiting' ? 'Photo queued · offline' : 'Arrived · photo due'} d={`Fit everything in the frame. The host and ${r.shop.name} both see this photo, and no one else.`} />
    <Stack>{shot ? <Detail img={shot.uri} t="Your photo of the setup" d={state === 'waiting' ? 'Saved on this device. It sends by itself once you’re back in range.' : 'Not sent yet'} /> : <Detail icon="photo" t={loadText(r)} d="Use a clear, private proof of the delivery." />}</Stack>
    <Err>{err}</Err>
    <Actions>{shot ? <><Btn busy={state === 'sending'} onClick={send}>{state === 'waiting' ? 'Retry photo upload' : 'Send and finish'}</Btn><Btn kind="link" onClick={take}>Retake</Btn></> : <><Btn onClick={take}>Take the photo</Btn><Btn kind="link" onClick={cancel}>Back</Btn></>}</Actions>
    <Note>{state === 'waiting' ? 'Keep this page open. The run is only finished once the server has the photo.' : 'Make updates only when parked.'}</Note>
  </>;
}
