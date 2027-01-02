/* The remaining host-side pages in the design kit's look: "Tell us about your event", not found, the legal pages and insurance.
   Wording is unchanged from the old screens; only the look moved. */
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { api, useApi } from '../lib/api';
import { useSession } from '../lib/session';
import { CATEGORIES, EVENT_TYPES, eventType, LAUNCH_ZIP } from '../shared/catalog';
import { MERCH_LEAD_DAYS, MERCH_STATUS } from '../shared/merch';
import { addDays, todayCentral, zipCity } from '../shared/rules';
import { useScreen } from './frame.web';
import { A, Actions, BackBar, Btn, Field, goTo, Icon, Item, money, Note, Stack, Title } from './ui.web';

const dollarsOf = (v: string) => Math.round(Number(String(v ?? '').replace(/[^\d.]/g, '')) * 100) || 0;

/* ---------- Tell us about your event ---------- */
export function Start() {
  const p = useLocalSearchParams<{ type?: string; date?: string; guests?: string; zip?: string; need?: string; note?: string }>(), { user } = useSession();
  const [type, setType] = useState(p.type && EVENT_TYPES.some((e) => e.id === p.type) ? String(p.type) : 'wedding'), [zip, setZip] = useState(String(p.zip ?? LAUNCH_ZIP));
  const [guests, setGuests] = useState(String(p.guests ?? '')), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [done, setDone] = useState<{ ref: string; email: string } | null>(null);
  useScreen(done ? 'start-done' : 'start', true);
  const city = zipCity(zip);
  if (done) return <>
    <Title k="Plan my event · Sent" t="We have your event." d={`Thank you. A person at Venue 44 reads every request and will get back to you within two working days. We sent a copy to ${done.email}. Your reference is ${done.ref}.`} />
    <Actions><Btn to="/find">Look around meanwhile</Btn><Btn kind="link" to="/">Back to the start</Btn></Actions>
  </>;
  const send = async (v: Record<string, string>) => {
    const f = new FormData(document.getElementById('fields') as HTMLFormElement), needs = f.getAll('needs').map(String);
    const email = (v.email ?? '').trim(), name = (v.name ?? '').trim();
    if (name.length < 2) return setErr('Add your name.');
    if (!/\S+@\S+\.\S+/.test(email)) return setErr('Add an email we can reach you at.');
    if (!zipCity(v.zip)) return setErr('We only cover North Texas for now. Check the event ZIP.');
    if (v.consent !== 'yes') return setErr('Tick the box so we can use these details to plan this event with you.');
    setBusy(true); setErr('');
    try {
      const r = await api<{ ok: boolean; ref?: string }>('/intake', { body: { name, email, phone: (v.phone ?? '').trim(), eventType: v.type, date: v.date || null, guests: Number(v.guests) || null, zip: v.zip, budgetCents: dollarsOf(v.budget) || null, needs, details: (v.details ?? '').trim(), consent: true, website: v.website ?? '' } });
      setDone({ ref: r.ref ?? 'saved', email });
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return <>
    <BackBar to="/" num="Plan my event" />
    <Title k="We’re opening in Frisco now" t="Tell us about your event." d="Tell us what you’re planning, and a person at Venue 44 will find the spaces, vendors and rentals that fit, then get back to you. No account needed." />
    <form id="fields" onSubmit={(e) => { e.preventDefault(); void send(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>); }}>
      <div className="fields">
        <label className="full">What are you planning?<select name="type" value={type} onChange={(e) => { setType(e.target.value); if (!guests) setGuests(String(eventType(e.target.value).guests)); }}>{EVENT_TYPES.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}</select></label>
        <Field t="Date, if you know it" name="date" type="date" value={p.date ?? ''} min={addDays(todayCentral(), 1)} required={false} full />
        <label style={{ alignContent: 'start' }}>Guests<input name="guests" inputMode="numeric" pattern="\d*" maxLength={4} value={guests} onChange={(e) => setGuests(e.target.value.replace(/\D/g, ''))} /></label>
        <label style={{ alignContent: 'start' }}>Event ZIP<input name="zip" inputMode="numeric" maxLength={5} value={zip} onChange={(e) => setZip(e.target.value.replace(/\D/g, ''))} required /><small className="quiet">{city ? `${city}, Texas` : zip.length === 5 ? 'We only cover North Texas for now' : ' '}</small></label>
        <fieldset className="full" style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: 8 }}>
          <legend style={{ fontSize: 13, fontWeight: 650, marginBottom: 6 }}>What do you need? Pick all that apply, or none if you’re not sure yet.</legend>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(150px,1fr))', gap: 8 }}>{CATEGORIES.map((k) => <label key={k.id} className="detail" style={{ display: 'flex', gridColumn: 'auto', alignItems: 'center', gap: 10, minHeight: 50, padding: '10px 12px', fontWeight: 600, fontSize: 14, cursor: 'pointer' }}><input type="checkbox" name="needs" value={k.id} defaultChecked={p.need === k.id} style={{ flex: "none" }} />{k.label}</label>)}</div>
        </fieldset>
        <Field t="Rough budget for everything ($), optional" name="budget" inputMode="decimal" required={false} full />
        <label className="full">Anything else?<textarea name="details" defaultValue={String(p.note ?? '').slice(0, 1500)} maxLength={3000} rows={4} placeholder="Times, style, the venue if you have one, what worries you" /></label>
        <Field t="Your name" name="name" value={user?.name ?? ''} autoComplete="name" full />
        <Field t="Email" name="email" type="email" value={user?.email ?? ''} autoComplete="email" inputMode="email" />
        <Field t="Phone, optional" name="phone" value={user?.phone ?? ''} autoComplete="tel" required={false} />
        <div aria-hidden="true" style={{ position: 'absolute', left: -10000, width: 1, height: 1, overflow: 'hidden' }}><label>Leave this empty<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
        <label className="full" style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontWeight: 500, fontSize: 14 }}><input type="checkbox" name="consent" value="yes" style={{ flex: "none" }} />Venue 44 can use these details to plan this event with me</label>
      </div>
      {err ? <p className="error" role="alert">{err}</p> : null}
      <div className="actions"><Btn submit busy={busy}>Send my event</Btn></div>
    </form>
    <Note>Only Venue 44 staff read your request. A business sees your event details only after you say yes to it, and we never sell your information. To change or delete your request, reply to the confirmation email. <A to="/legal/privacy">Read how we handle your details</A>.</Note>
  </>;
}

/* ---------- Not found ---------- */
export function NotFound() {
  useScreen('missing', true);
  return <><Title k="Not found" t="We can’t find that page." d="The page may have moved, or the link has a typo." /><Actions><Btn to="/">Go home</Btn><Btn kind="link" to="/find">Find vendors</Btn></Actions></>;
}

/* ---------- Terms and Privacy ---------- */
export function Legal({ title, parts }: { title: string; parts: [string, string[]][] }) {
  useScreen(`legal-${title}`, true);
  return <>
    <BackBar to="/" num="Legal" />
    <Title k="Draft of January 1, 2027. A Texas attorney should review this before launch." t={title} />
    {parts.map(([h, ps]) => <section key={h} style={{ marginTop: 26 }}><div className="eyebrow">{h}</div>{ps.map((x, i) => <p key={i} style={{ marginTop: 10 }}>{x}</p>)}</section>)}
  </>;
}

/* ---------- Event insurance ---------- */
export function Insurance() {
  const { meta } = useSession();
  useScreen('insurance', true);
  return <>
    <BackBar to="/plan" />
    <Title k="Event insurance" t="Event insurance" d="Your venue may ask you for a one-day liability policy, in case a guest is hurt or something is damaged." />
    <div className="eyebrow" style={{ marginTop: 26 }}>Before you buy</div>
    <p style={{ marginTop: 10 }}>Ask your venue how much liability cover it needs, whether it must be named on the policy, and if alcohol has to be included. Ask how far ahead they need the certificate, too.</p>
    {meta.insuranceUrl ? <Actions><a className="btn primary" href={meta.insuranceUrl} target="_blank" rel="noopener noreferrer">Get a quote from our partner</a></Actions> : <Note>We’re choosing an insurance partner. Until then, ask your own home insurer or agent for a special event policy.</Note>}
    <Note>Venue 44 does not sell or give advice on insurance. The insurer sets the price and terms.</Note>
  </>;
}


/* ---------- Event merch (the designer itself keeps the wide page: Printful's tool needs the room) ---------- */
type MerchProduct = { slug: string; name: string; blurb: string; priceCents: number; technique: string; image: string };
type MyDesign = { id: string; status: string; saved: boolean; lines: { label: string; quantity: number }[]; quotedCents: number; product: { slug: string; name: string } };
export function Merch() {
  const { data, error } = useApi<{ products: MerchProduct[]; designer: boolean }>('/merch'), { user } = useSession(), mine = useApi<{ designs: MyDesign[] }>(user ? '/merch/designs' : null);
  useScreen('merch', Boolean(data || error));
  const open = (mine.data?.designs ?? []).filter((d) => d.status !== 'cancelled');
  return <>
    <BackBar to="/print" num="Merch" />
    <Title k="Print shop" t={data && !data.products.length ? 'Event merch opens soon.' : 'Event merch.'} d={data && !data.products.length ? 'We’re setting final prices with our printer. The print shop is open now.' : 'Shirts, hoodies, hats, totes, mugs and stickers with your event on them. Design it yourself on the real product, see it before it prints, and we ship it to your door.'} />
    {error ? <Note>{error.message}</Note> : !data ? <Note>Looking…</Note> : !data.products.length ? <Actions><Btn to="/print">See the print shop</Btn></Actions> : <>
      {open.length ? <><div className="eyebrow" style={{ marginTop: 26 }}>Your designs</div><Stack>{open.map((d) => <Item key={d.id} to={`/merch/design/${d.id}`} icon="edit" t={`${d.product.name} · ${d.status === 'designing' ? (d.saved ? 'Saved, choose sizes' : 'Not saved yet') : MERCH_STATUS[d.status] ?? d.status}`} d={d.lines.length ? `${d.lines.reduce((a, l) => a + l.quantity, 0)} pieces, ${money(d.quotedCents)} before shipping and tax` : 'Pick up where you left off'} />)}</Stack></> : null}
      <Stack>{data.products.map((p) => <a key={p.slug} className="btn item" href={`/merch/${p.slug}`} onClick={(e) => { e.preventDefault(); goTo(`/merch/${p.slug}`); }}>{p.image ? <img src={p.image} alt="" style={{ background: '#fff' }} /> : <Icon k="photo" size={22} />}<span><strong>{p.name} · {money(p.priceCents)} each</strong><small>{p.blurb}</small></span><Icon k="right" size={17} /></a>)}</Stack>
      <Note>Made and shipped by Printful for Venue 44. Product photos from Printful’s catalog.</Note>
    </>}
  </>;
}
export function MerchProductPage() {
  const { slug } = useLocalSearchParams<{ slug: string }>(), { user } = useSession();
  const { data, error } = useApi<{ product: MerchProduct; colors: { name: string; image: string }[]; sizes: string[]; designer: boolean }>(`/merch/products/${slug}`);
  const [look, setLook] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  useScreen(`merch-${slug}`, Boolean(data || error));
  if (error && !data) return <><BackBar to="/merch" /><Title k="Event merch" t="We don’t make that right now." /><Actions><Btn to="/merch">See event merch</Btn></Actions></>;
  if (!data) return <div className="loading"><Title k="Event merch" t="One moment" /></div>;
  const p = data.product, shown = data.colors.find((x) => x.name === look) ?? data.colors[0];
  const start = async () => { setBusy(true); setErr(''); try { const r = await api<{ id: string }>('/merch/designs', { body: { slug: p.slug } }); goTo(`/merch/design/${r.id}`); } catch (e) { setErr((e as Error).message); setBusy(false); } };
  return <>
    <BackBar to="/merch" num={p.technique} />
    <Title k={`Event merch · ${money(p.priceCents)} each`} t={p.name} d={p.blurb} />
    {shown?.image ? <img src={shown.image} alt={`${p.name}, ${shown.name}`} style={{ width: '100%', aspectRatio: '1', objectFit: 'contain', background: '#fff', borderRadius: 19, marginTop: 20, display: 'block' }} /> : null}
    {data.colors.length > 1 ? <div className="fields"><label className="full">{`${data.colors.length} colors`}<select value={shown?.name ?? ''} onChange={(e) => setLook(e.target.value)}>{data.colors.map((x) => <option key={x.name} value={x.name}>{x.name}</option>)}</select></label></div> : null}
    <Note>{data.sizes.length > 1 ? `Sizes ${data.sizes[0]} to ${data.sizes[data.sizes.length - 1]}. You pick colors, sizes and how many in the next step. ` : ''}Plan on about {MERCH_LEAD_DAYS} days from your yes to your door. We email a mockup first, and nothing is made until you approve it.</Note>
    {err ? <p className="error" role="alert">{err}</p> : null}
    {!data.designer ? <><Note>The online designer opens soon. Tell us what you want and we’ll design it with you.</Note><Actions><Btn to={`/start?note=${encodeURIComponent(`Event merch: ${p.name}`)}`}>Ask for a quote</Btn></Actions></>
      : <Actions>{user ? <Btn busy={busy} onClick={start}>Start designing</Btn> : <Btn to={`/sign-in?next=/merch/${p.slug}`}>Sign in to design</Btn>}</Actions>}
  </>;
}
