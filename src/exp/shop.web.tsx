/* Finding vendors and asking them for quotes, in the design kit's look (the kit's quote, match and request screens).
   Same API as the old screens: /businesses to browse, /requests/check to test the fit, /requests to send. */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { api, setToken, useApi } from '../lib/api';
import { useCart } from '../lib/cart';
import { useSession } from '../lib/session';
import { tellUs } from '../lib/tellus';
import { CATEGORIES, categoryLabel, DESIGN_FEE, ITEM_CATEGORIES, LAUNCH_ZIP, PROFILE_FACTS, type CategoryId } from '../shared/catalog';
import { addDays, todayCentral, type FitCheck } from '../shared/rules';
import { fromPrice, type Biz } from '../ui/cards';
import { Report } from '../ui/report';
import { useScreen } from './frame.web';
import { Paper } from './vendor.web';
import { Actions, BackBar, Btn, Detail, Facts, Field, fmt, Form, goTo, Item, money, Note, Select, Stack, Title } from './ui.web';

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';
const dollarsOf = (v: string) => Math.round(Number(String(v ?? '').replace(/[^\d.]/g, '')) * 100) || 0;
const from = (b: Biz) => (b.priceFromCents ? `From ${money(b.priceFromCents)}${b.priceUnit && b.priceUnit !== 'job' ? ` per ${b.priceUnit}` : ''}` : 'Price on request');
const about = (b: Biz) => [b.city, b.miles != null ? `${Math.round(b.miles)} mi` : '', b.rating ? `${b.rating.toFixed(1)} from ${b.reviews}` : '', b.insured ? 'Insured' : '', b.isSample ? 'Sample' : ''].filter(Boolean).join(' · ');

/* ---------- Find vendors ---------- */
export function Find() {
  const p = useLocalSearchParams<{ category?: string; q?: string; guests?: string; zip?: string; date?: string; type?: string; n?: string; page?: string }>();
  const cat = CATEGORIES.find((x) => x.id === p.category), page = Number(p.page) || 0, cart = useCart();
  const query = new URLSearchParams({ page: String(page), ...(cat ? { category: cat.id } : {}), ...(p.q ? { q: p.q } : {}), ...(Number(p.guests) > 0 ? { guests: String(p.guests) } : {}), ...(/^\d{5}$/.test(p.zip ?? '') ? { zip: String(p.zip) } : {}), ...(p.date ? { date: String(p.date) } : {}) });
  const { data, error, loading } = useApi<{ businesses: Biz[]; more: boolean }>(`/businesses?${query}`);
  useScreen(`find-${cat?.id ?? 'all'}`, Boolean(data || error));
  const picked = cart.compare.filter((x) => x.category === cat?.id);
  const search = (v: Record<string, string>) => router.setParams({ category: v.category || '', q: v.q.trim(), date: v.date, guests: v.guests, zip: v.zip, page: '' });
  const ask = `/quote?${new URLSearchParams({ category: cat?.id ?? '', ids: picked.map((x) => x.id).join(','), ...(p.date ? { date: String(p.date) } : {}), ...(p.guests || p.n ? { guests: String(p.guests || p.n) } : {}), ...(p.zip ? { zip: String(p.zip) } : {}) })}`;
  const list = data?.businesses ?? [];
  return <>
    <BackBar to="/plan" num={cat ? categoryLabel(cat.id) : 'Everyone'} />
    <Title k={p.date ? `Free on ${fmt(String(p.date), true)}` : 'Find vendors'} t={cat ? `${cat.label}.` : 'Who do you need?'} d={cat ? `${cat.who}. Choose up to four and ask them all at once. No one gets your phone or email until you accept a quote.` : 'Pick a kind of business to compare and ask up to four for a quote at once.'} />
    <Form key={String(query)} id="search" onSubmit={search} action="Search">
      <Select t="What you need" name="category" value={cat?.id ?? ''} options={[['', 'Everyone'], ...CATEGORIES.map((x) => [x.id, x.label] as [string, string])]} />
      <Field t="Search" name="q" value={p.q ?? ''} required={false} placeholder="Brisket, tents, DJ" full />
      <Field t="Date" name="date" type="date" value={p.date ?? ''} min={addDays(todayCentral(), 1)} required={false} />
      <Field t="Guests" name="guests" value={p.guests ?? ''} inputMode="numeric" pattern="\d*" required={false} />
      <Field t="Near ZIP" name="zip" value={p.zip ?? LAUNCH_ZIP} inputMode="numeric" pattern="\d{5}" maxLength={5} required={false} />
    </Form>
    {error ? <Note>{error.message}</Note> : !data ? <Note>Looking…</Note> : list.length ? <div style={{ opacity: loading ? 0.5 : 1 }}>
      <Stack>{list.map((b) => cat
        ? <Item key={b.id} icon={picked.some((x) => x.id === b.id) ? 'check' : 'circle'} className={picked.some((x) => x.id === b.id) ? 'pick' : ''} pressed={picked.some((x) => x.id === b.id)} onClick={() => cart.toggleCompare({ id: b.id, name: b.name, category: b.category })} t={`${b.name} · ${from(b)}`} d={[about(b), b.tagline].filter(Boolean).join(' · ')} />
        : <Item key={b.id} to={`/b/${b.slug}`} icon="Vendor" t={b.name} d={[categoryLabel(b.category), about(b), from(b)].filter(Boolean).join(' · ')} />)}</Stack>
      {cat ? <Note>{picked.length ? `${picked.length} of 4 picked${picked.length === 4 ? ', the most you can ask at once' : ''}. ` : ''}See a business first: {list.map((b, i) => <span key={b.id}>{i ? ', ' : ''}<a href={`/b/${b.slug}`} onClick={(e) => { e.preventDefault(); goTo(`/b/${b.slug}`); }}>{b.name}</a></span>)}.</Note> : null}
      <Actions>
        {cat ? <Btn to={ask} disabled={!picked.length}>{picked.length ? `Ask ${picked.length === 1 ? picked[0].name : `these ${picked.length}`} for a quote` : 'Pick who to ask'}</Btn> : null}
        {page > 0 ? <Btn kind="secondary" onClick={() => router.setParams({ page: String(page - 1) })}>Previous</Btn> : null}
        {data.more ? <Btn kind="secondary" onClick={() => router.setParams({ page: String(page + 1) })}>More</Btn> : null}
      </Actions>
    </div> : <>
      <Note>No one matches that yet. Try fewer guests, a wider search or another kind of business. New businesses join every week as we open up North Texas.</Note>
      <Actions><Btn to={`/start?${tellUs({ type: p.type, date: p.date, guests: p.guests || p.n, zip: p.zip, need: cat?.id })}`}>Tell us, and we’ll find someone</Btn><Btn kind="link" to={cat ? `/find?category=${cat.id}` : '/find'}>Clear the filters</Btn></Actions>
    </>}
  </>;
}

/* ---------- Ask for quotes: budget, the fit, review, sent ---------- */
type Result = { businessId: string; name: string; ok: boolean; checks: FitCheck[] };
type Ev = { id: string; title: string; date: string; guests: number; zip: string };
type Ask = { eventId: string; date: string; guests: string; zip: string; budget: string; details: string };
const KEY = 'v44-quote';
export function Quote() {
  const p = useLocalSearchParams<{ category?: string; ids?: string; event?: string; date?: string; guests?: string; zip?: string }>(), { ready, user } = useSession(), cart = useCart();
  const category = one(p.category), ids = useMemo(() => one(p.ids).split(',').filter(Boolean), [p.ids]);
  const biz = useApi<{ businesses: Biz[] }>(ids.length ? `/businesses?ids=${ids.join(',')}` : null), events = useApi<{ events: Ev[] }>(user ? '/events' : null);
  const saved = (() => { try { const s = JSON.parse(sessionStorage.getItem(KEY) ?? 'null'); return s && s.ids === ids.join(',') ? (s.ask as Ask) : null; } catch { return null; } })();
  const [ask, setAsk] = useState<Ask | null>(saved), [step, setStep] = useState<'budget' | 'fit' | 'review' | 'sent'>(saved ? 'review' : 'budget');
  const [res, setRes] = useState<Result[] | null>(null), [pick, setPick] = useState<string[]>([]), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [sent, setSent] = useState(0);
  const label = categoryLabel(category), names = biz.data?.businesses.map((b) => b.name) ?? [];
  useScreen(`quote-${step}`, ready && (!ids.length || Boolean(biz.data || biz.error)) && (step !== 'fit' || Boolean(res || err)));
  const body = (a: Ask) => ({ category, date: a.date, guests: Number(a.guests), zip: a.zip, budgetCents: dollarsOf(a.budget), businessIds: ids });
  useEffect(() => { if (step !== 'fit' || !ask) return; let live = true; setRes(null); setErr('');
    api<{ results: Result[] }>('/requests/check', { body: body(ask) }).then((r) => { if (!live) return; setRes(r.results); setPick(r.results.filter((x) => x.ok).map((x) => x.businessId)); }, (e) => live && setErr(e.message));
    return () => { live = false; }; }, [step, ask]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ids.length) return <><BackBar to="/find" /><Title k="Ask for quotes" t="Pick who to ask first." d="Choose up to four businesses of the same kind." /><Actions><Btn to="/find">Find vendors</Btn></Actions></>;
  if (step === 'sent') return <><Title k={`${label} · Sent`} t={sent === 1 ? 'Your request is on its way.' : `Sent to ${sent} businesses.`} d="You’ll get an email as each one answers. Quotes and messages wait in your inbox. Contact details stay private until you accept a quote." /><Actions><Btn to="/inbox">Open my inbox</Btn><Btn kind="link" to="/plan">Back to my plan</Btn></Actions></>;

  if (step === 'budget' || !ask) {
    const ev = events.data?.events.find((e) => e.id === (ask?.eventId ?? p.event)) ?? (events.data?.events.length === 1 ? events.data.events[0] : undefined);
    const start: Ask = ask ?? { eventId: ev?.id ?? '', date: one(p.date) || ev?.date || '', guests: one(p.guests) || (ev ? String(ev.guests) : ''), zip: one(p.zip) || ev?.zip || LAUNCH_ZIP, budget: '', details: '' };
    const next = (v: Record<string, string>) => {
      const e = events.data?.events.find((x) => x.id === v.eventId);
      const a: Ask = { eventId: v.eventId ?? '', date: v.date || e?.date || '', guests: v.guests || String(e?.guests ?? ''), zip: v.zip || e?.zip || '', budget: v.budget, details: v.details.trim() };
      if (!a.date || !(Number(a.guests) > 0) || !/^\d{5}$/.test(a.zip)) return setErr('Add the date, guest count and ZIP.');
      if (a.details.length < 10) return setErr('Say a little more about what you need, at least a sentence.');
      setErr(''); setAsk(a); setStep('fit');
    };
    return <>
      <BackBar to={`/find?category=${category}`} num="01 / 03" />
      <Title k={`${label} · ${names.join(', ') || '…'}`} t="What’s your budget?" d="We check the date, service area, guest count and budget before a request goes out." />
      <Form key={ev?.id ?? 'none'} onSubmit={next} action="Check the fit" error={err}>
        {events.data?.events.length ? <Select t="Which event is this for?" name="eventId" value={start.eventId} options={[['', 'Not one of my events'], ...events.data.events.map((e) => [e.id, `${e.title} · ${fmt(e.date)}`] as [string, string])]} /> : null}
        <Field t="Date" name="date" type="date" value={start.date} min={addDays(todayCentral(), 1)} />
        <Field t="Guests" name="guests" value={start.guests} inputMode="numeric" pattern="\d+" />
        <Field t="Event ZIP" name="zip" value={start.zip} inputMode="numeric" pattern="\d{5}" maxLength={5} />
        <Field t={`Most you’ll spend on ${label.toLowerCase()} ($)`} name="budget" value={start.budget} inputMode="decimal" pattern="[\d,.]+" />
        <label className="full">What do you need?<textarea name="details" defaultValue={start.details} maxLength={2000} rows={4} required minLength={10} placeholder="Times, style, anything they should know" /></label>
      </Form>
    </>;
  }

  if (step === 'fit') {
    const good = res?.filter((r) => r.ok) ?? [];
    return <>
      <BackBar onBack={() => setStep('budget')} num="02 / 03" />
      <Title k={`${label} · ${fmt(ask.date, true)}`} t={!res ? 'Checking the fit…' : good.length ? `${good.length} ${good.length === 1 ? 'business fits.' : 'businesses fit.'}` : 'No fit this time.'} d={!res ? '' : good.length ? 'Choose who gets the request. No one gets your phone or email until you accept a quote.' : 'No request was sent. Change the date, budget or guest count, or pick others.'} />
      {err ? <Note>{err}</Note> : null}
      {res ? <Stack>{res.map((r) => r.ok
        ? <Item key={r.businessId} icon={pick.includes(r.businessId) ? 'check' : 'circle'} className={pick.includes(r.businessId) ? 'pick' : ''} pressed={pick.includes(r.businessId)} onClick={() => setPick((l) => (l.includes(r.businessId) ? l.filter((x) => x !== r.businessId) : [...l, r.businessId]))} t={r.name} d={r.checks.map((c) => c.text).join(' · ')} />
        : <Detail key={r.businessId} icon="circle" t={`${r.name} · Not a fit`} d={r.checks.filter((c) => !c.ok).map((c) => c.text).join(' · ')} />)}</Stack> : null}
      <Actions>{good.length ? <Btn disabled={!pick.length} onClick={() => setStep('review')}>{`Review request (${pick.length})`}</Btn> : <Btn onClick={() => setStep('budget')}>Change the details</Btn>}<Btn kind="link" to={`/find?category=${category}`}>Pick others</Btn></Actions>
    </>;
  }

  const who = res ? res.filter((r) => pick.includes(r.businessId)).map((r) => r.name) : names;
  const send = async () => {
    if (!user) { sessionStorage.setItem(KEY, JSON.stringify({ ids: ids.join(','), ask })); goTo(`/sign-in?next=${encodeURIComponent(`/quote?category=${category}&ids=${ids.join(',')}`)}`); return; }
    setBusy(true); setErr('');
    try { const r = await api<{ sent: number }>('/requests', { body: { ...body(ask), businessIds: res ? pick : ids, eventId: ask.eventId || null, details: ask.details } }); sessionStorage.removeItem(KEY); cart.clearCompare(); setSent(r.sent); setStep('sent'); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return <>
    <BackBar onBack={() => setStep(res ? 'fit' : 'budget')} num="03 / 03" />
    <Title k={`${label} · Review`} t="Ready to ask?" d={`${who.join(', ')} · ${fmt(ask.date, true)}`} />
    <Facts rows={[['Businesses', String(who.length)], ['Guests', ask.guests], ['Budget', money(dollarsOf(ask.budget))], ['Contact details', 'Private until you accept']]} />
    <Note>{ask.details}</Note>
    {err ? <p className="error" role="alert">{err}</p> : null}
    <Actions><Btn busy={busy} onClick={send}>{user ? (who.length > 1 ? `Send to ${who.length} businesses` : 'Send request') : 'Sign in to send'}</Btn><Btn kind="link" onClick={() => setStep('budget')}>Edit</Btn></Actions>
    {!user ? <Note>We’ll email you a sign-in code. Your request waits here until you’re back.</Note> : null}
  </>;
}

/* ---------- Print shop ---------- */
type Product = { id: string; slug: string; name: string; section: string; description: string; options: { id: string; label: string; priceCents: number }[] };
export function PrintList() {
  const { data, error } = useApi<{ products: Product[] }>('/print'), { meta } = useSession();
  useScreen('print', Boolean(data || error));
  const list = data?.products ?? [], low = (p: Product) => Math.min(...p.options.map((o) => o.priceCents));
  return <>
    <BackBar to="/plan" num="Print" />
    <Title k="Print shop" t={data && !list.length ? 'Opening soon.' : 'Print it once, right.'} d={data && !list.length ? 'We’re setting final prices with our printer. Everything else on Venue 44 is open.' : `Upload your own design, or have Wild Monkey make one for ${money(DESIGN_FEE)}. Nothing prints until you approve the proof.`} />
    {error ? <Note>{error.message}</Note> : !data ? <Note>Looking…</Note> : list.length ? <Stack>{list.map((p) => <Item key={p.id} to={`/print/${p.slug}`} icon="mail" t={`${p.name} · From ${money(low(p))}`} d={p.description} />)}</Stack> : <Actions><Btn to="/find">Find vendors</Btn></Actions>}
    {meta.merchOn ? <Note>Want shirts, hats or mugs? <a href="/merch" onClick={(e) => { e.preventDefault(); goTo('/merch'); }}>Design event merch</a>.</Note> : null}
  </>;
}
export function PrintProduct() {
  const { slug } = useLocalSearchParams<{ slug: string }>(), { user, meta } = useSession(), cart = useCart();
  const { data, error } = useApi<{ products: Product[] }>('/print'), p = data?.products.find((x) => x.slug === slug);
  const [opt, setOpt] = useState(''), [design, setDesign] = useState<'upload' | 'wild'>('upload'), [art, setArt] = useState<{ id: string; name: string } | null>(null), [err, setErr] = useState('');
  useScreen(`print-${slug}`, Boolean(data || error));
  if (error && !data) return <><BackBar to="/print" /><Title k="Print" t="Something went wrong." d={error.message} /></>;
  if (!data) return <div className="loading"><Title k="Print" t="One moment" /></div>;
  if (!p) return <><BackBar to="/print" /><Title k="Print" t="We don’t print that right now." /><Actions><Btn to="/print">See what we print</Btn></Actions></>;
  const o = p.options.find((x) => x.id === opt) ?? p.options[0], total = o.priceCents + (design === 'wild' ? DESIGN_FEE : 0);
  const submit = (v: Record<string, string>) => {
    const brief = (v.brief ?? '').trim();
    if (design === 'upload' && !art) return setErr('Upload your design first.');
    if (design === 'wild' && brief.length < 10) return setErr('Tell the designer a little more: names, date, colors.');
    if (!meta.paymentsOn) { goTo(`/start?note=${encodeURIComponent(`Print: ${p.name}, ${o.label}${design === 'wild' ? `, Wild Monkey design. ${brief}` : `, my own design (${art?.name ?? 'uploaded'})`}`)}`); return; }
    cart.addPrint({ slug: p.slug, name: p.name, optionId: o.id, optionLabel: o.label, design, artworkId: art?.id ?? null, artworkName: art?.name ?? '', brief });
    goTo('/cart');
  };
  return <>
    <BackBar to="/print" num={p.section} />
    <Title k={`Print · ${p.name}`} t="Start with a design." d={p.description} />
    <Stack>
      <Item icon={design === 'upload' ? 'check' : 'circle'} className={design === 'upload' ? 'pick' : ''} pressed={design === 'upload'} onClick={() => { setDesign('upload'); setErr(''); }} t="Use a finished file" d="PDF, JPG, PNG or WebP up to 15 MB. We check every file before it prints." />
      <Item icon={design === 'wild' ? 'check' : 'circle'} className={design === 'wild' ? 'pick' : ''} pressed={design === 'wild'} onClick={() => { setDesign('wild'); setErr(''); }} t={`Ask Wild Monkey · ${money(DESIGN_FEE)}`} d="A designer sends a proof. Nothing prints until you approve it." />
    </Stack>
    <Form key={design} onSubmit={submit} action={meta.paymentsOn ? `Add to cart · ${money(total)}` : 'Ask for a proof and price'} error={err}>
      <label className="full">Size or quantity<select name="option" defaultValue={o.id} onChange={(e) => setOpt(e.target.value)}>{p.options.map((x) => <option key={x.id} value={x.id}>{`${x.label} · ${money(x.priceCents)}`}</option>)}</select></label>
      {design === 'upload' ? (user ? <div className="full"><Paper label={art ? 'Choose another file' : 'Upload your design'} done={art ? art.name : ''} pdf isPrivate onDone={(f) => { setArt(f); setErr(''); }} /></div>
        : <div className="full"><Btn kind="secondary" to={`/sign-in?next=/print/${p.slug}`}>Sign in to upload</Btn></div>)
        : <label className="full">What should it look like?<textarea name="brief" maxLength={2000} rows={4} placeholder="Names, date, colors, the feeling you want" /></label>}
    </Form>
    {!meta.paymentsOn ? <Note>Online checkout isn’t open yet. We’ll email you a proof and a price; nothing is charged.</Note> : null}
  </>;
}

/* ---------- Account ---------- */
type OrderRow = { id: string; number: string; createdAt: string; totalCents: number; bookings: { business: string }[]; prints: { name: string }[] };
export function Account() {
  const { user, ready, favorites, business, driver, signOut, refresh } = useSession(), { part = '' } = useLocalSearchParams<{ part?: '' | 'details' | 'delete' }>();
  const orders = useApi<{ orders: OrderRow[] }>(user ? '/orders' : null), saved = useApi<{ businesses: Biz[] }>(user && favorites.length ? `/businesses?ids=${favorites.join(',')}` : null);
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [ok, setOk] = useState(false);
  useScreen(`account-${part}`, ready && (!user || Boolean(orders.data || orders.error)));
  if (ready && !user) return <><Title k="Account" t="Your account." d="Sign in to see your orders, events and saved businesses." /><Actions><Btn to="/sign-in?next=/account">Sign in</Btn></Actions></>;
  if (!user) return <div className="loading"><Title k="Account" t="One moment" /></div>;
  const run = async (fn: () => Promise<unknown>) => { setBusy(true); setErr(''); try { await fn(); return true; } catch (e) { setErr((e as Error).message); return false; } finally { setBusy(false); } };
  if (part === 'details') return <>
    <BackBar to="/account" />
    <Title k="Account · Your details" t="Who we’re talking to." d={`Signed in as ${user.email}. Businesses see your name and phone only once you accept a quote or book.`} />
    <Form onSubmit={(v) => void run(() => api('/me', { method: 'PATCH', body: { name: v.name.trim(), phone: v.phone.trim() } })).then((r) => { if (r) { setOk(true); void refresh(); } })} action={ok ? 'Saved' : 'Save my details'} busy={busy} error={err} back="/account">
      <Field t="Name" name="name" value={user.name} autoComplete="name" full />
      <Field t="Phone" name="phone" value={user.phone} inputMode="text" autoComplete="tel" required={false} full />
    </Form>
  </>;
  if (part === 'delete') return <>
    <BackBar to="/account" />
    <Title k="Account · Delete" t="Delete your account?" d={`This removes your profile, events, checklists, messages and files${business ? `, and takes ${business.name} off Venue 44` : ''}. Order records stay without your name, address or phone, because tax law requires them. This can’t be undone.`} />
    {err ? <p className="error" role="alert">{err}</p> : null}
    <Actions><Btn kind="secondary" busy={busy} icon={false} onClick={() => void run(async () => { await api('/me', { method: 'DELETE' }); await setToken(null); await refresh(); goTo('/', 'replace'); })}>Delete my account</Btn><Btn kind="link" to="/account">Keep my account</Btn></Actions>
  </>;
  const list = orders.data?.orders ?? [];
  return <>
    <Title k="Account" t={user.name ? `Hi, ${user.name.split(' ')[0]}.` : 'Your account.'} d={user.email} />
    <Stack>
      <Item to="/account?part=details" icon="edit" t="Your details" d={[user.name, user.phone].filter(Boolean).join(' · ') || 'Name and phone'} />
      <Item to="/plan" icon="Host" t="My events" d="Plans, checklists and budgets" />
      <Item to="/inbox" icon="quote" t="Inbox" d="Quotes and messages from businesses" />
      <Item to={business ? '/business/dashboard' : '/business'} icon="Vendor" t={business ? business.name : 'List your business'} d={business ? 'Your desk' : 'Get requests that fit'} />
      {driver ? <Item to="/driver" icon="Driver" t="Driving" d="Your runs and pay" /> : null}
      {user.admin ? <Item to="/admin" icon="check" t="Staff page" d="Checks, requests and payouts" /> : null}
    </Stack>
    <div className="eyebrow" style={{ marginTop: 30 }}>Orders</div>
    {!orders.data ? <Note>Looking…</Note> : list.length ? <Stack>{list.map((o) => <Item key={o.id} to={`/orders/${o.id}`} icon="mail" t={`${[...o.bookings.map((b) => b.business), ...o.prints.map((p) => p.name)].join(', ')} · ${money(o.totalCents)}`} d={`Order ${o.number} · ${fmt(o.createdAt.slice(0, 10), true)}`} />)}</Stack> : <Note>No orders yet.</Note>}
    <div className="eyebrow" style={{ marginTop: 30 }}>Saved businesses</div>
    {favorites.length && saved.data ? <Stack>{saved.data.businesses.map((b) => <Item key={b.id} to={`/b/${b.slug}`} icon="Vendor" t={b.name} d={[categoryLabel(b.category), about(b)].filter(Boolean).join(' · ')} />)}</Stack> : <Note>Tap “Save” on a business to keep it here.</Note>}
    <Actions><Btn kind="secondary" icon={false} onClick={() => void signOut().then(() => goTo('/', 'replace'))}>Sign out</Btn><Btn kind="link" to="/account?part=delete">Delete my account</Btn></Actions>
  </>;
}

/* ---------- A business's own page ---------- */
type Full = Biz & { about: string; photos: string[]; facts: Record<string, string>; radiusMiles: number; minGuests: number | null; website: string; live: boolean; mine: boolean; offersDelivery: boolean; offersPickup: boolean; deliveryFeeCents: number; items: { id: string; name: string; priceCents: number; unit: string; photo: string; quantity: number }[]; said: { id: string; rating: number; body: string; author: string; createdAt: string }[] };
export function BusinessPage() {
  const { slug } = useLocalSearchParams<{ slug: string }>(), { user, favorites, toggleFavorite } = useSession();
  const { data: b, error } = useApi<Full>(slug ? `/businesses/${slug}?zip=${LAUNCH_ZIP}` : null);
  useScreen(`biz-${slug}`, Boolean(b || error));
  if (error && !b) return <><BackBar to="/find" /><Title k="Business" t="We can’t find that page." d={error.message} /><Actions><Btn to="/find">Find vendors</Btn></Actions></>;
  if (!b) return <div className="loading"><Title k="Business" t="One moment" /></div>;
  const facts = (PROFILE_FACTS[b.category as CategoryId] ?? []).filter((k) => b.facts[k]).map((k) => [k, b.facts[k]] as [string, string]), saved = favorites.includes(b.id);
  const size = b.minGuests || b.maxGuests ? `${b.minGuests ? `${b.minGuests} to ` : 'Up to '}${b.maxGuests ?? 'any number of'} guests` : 'Any size';
  const badges = [b.insured && 'Insurance on file', b.featured && 'Featured', b.isSample && 'Sample listing'].filter(Boolean).join(' · ');
  return <>
    <BackBar to={`/find?category=${b.category}`} num={categoryLabel(b.category)} />
    <Title k={`${categoryLabel(b.category)} in ${b.city}`} t={b.name} d={b.tagline} />
    {!b.live ? <Note>Only you can see this page. It goes live once every check has passed.</Note> : null}
    {b.photo ? <img src={b.photo} alt={`Photo from ${b.name}`} style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: 19, marginTop: 20, display: 'block' }} /> : null}
    <Facts rows={[['Price', fromPrice(b)], ['Party size', size], ...(b.category === 'spaces' ? [] : [['Travels', `Up to ${b.radiusMiles} miles from ${b.city}`] as [string, string]]), ...(b.rating ? [['Reviews', `${b.rating.toFixed(1)} out of 5 from ${b.reviews}`] as [string, string]] : []), ...(badges ? [['On file', badges] as [string, string]] : [])]} />
    <Actions>
      <Btn to={`/quote?category=${b.category}&ids=${b.id}`}>Ask for a quote</Btn>
      {user ? <Btn kind="secondary" icon={false} onClick={() => toggleFavorite(b.id)}>{saved ? 'Saved' : 'Save for later'}</Btn> : null}
      {b.website ? <a className="btn link" href={b.website} target="_blank" rel="noopener noreferrer">Their website</a> : null}
    </Actions>
    {b.about ? <p style={{ marginTop: 24 }}>{b.about}</p> : null}
    {facts.length ? <><div className="eyebrow" style={{ marginTop: 30 }}>Good to know</div><Facts rows={facts} /></> : null}
    {b.photos.length > 1 ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(120px,1fr))', gap: 8, marginTop: 20 }}>{b.photos.map((p, i) => <img key={p} src={p} alt={`Photo ${i + 1} from ${b.name}`} loading="lazy" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 14, display: 'block' }} />)}</div> : null}
    {b.items.length ? <><div className="eyebrow" style={{ marginTop: 30 }}>Rent from {b.name}</div>
      <Stack>{b.items.map((i) => <Item key={i.id} to={`/rentals/${i.id}`} icon="chair" t={`${i.name} · ${money(i.priceCents)} ${i.unit}`} d={`${i.quantity} in stock`} />)}</Stack>
      <Note>{b.offersDelivery ? `Delivery ${b.deliveryFeeCents ? money(b.deliveryFeeCents) : 'is free'}` : 'Pickup only'}{b.offersDelivery && b.offersPickup ? ', or pick it up yourself.' : '.'}</Note></> : null}
    <div className="eyebrow" style={{ marginTop: 30 }}>What customers said</div>
    {b.said.length ? <Stack>{b.said.map((r) => <Detail key={r.id} icon="quote" t={`${r.author} · ${r.rating} out of 5`} d={r.body} />)}</Stack> : <Note>No reviews yet. Only customers who booked here can leave one.</Note>}
    <div style={{ marginTop: 20 }}><Report kind="business" id={b.id} label="Report this business" /></div>
  </>;
}

/* ---------- Rentals ---------- */
type RentItem = { id: string; businessId: string; name: string; category: string; description: string; priceCents: number; unit: string; quantity: number; photo: string; businessName: string; businessSlug: string; bookable: boolean; isSample?: boolean };
export function Rentals() {
  const p = useLocalSearchParams<{ category?: string; q?: string; guests?: string; date?: string; type?: string; zip?: string; page?: string }>(), page = Number(p.page) || 0;
  const query = new URLSearchParams({ page: String(page), ...(p.category ? { category: String(p.category) } : {}), ...(p.q ? { q: String(p.q) } : {}) });
  const { data, error, loading } = useApi<{ items: RentItem[]; more: boolean }>(`/items?${query}`);
  useScreen(`rentals-${p.category ?? ''}`, Boolean(data || error));
  const list = data?.items ?? [];
  return <>
    <BackBar to="/plan" num={p.category ? String(p.category) : 'Everything'} />
    <Title k="Rentals" t={p.category ? `${p.category}.` : 'Rent what you need.'} d="Chairs, tables, tents and more from shops near you, delivered and picked up." />
    <Form key={String(query)} id="search" onSubmit={(v) => router.setParams({ category: v.category, q: v.q.trim(), page: '' })} action="Search">
      <Select t="What you need" name="category" value={p.category ?? ''} options={[['', 'Everything'], ...ITEM_CATEGORIES.map((x) => [x, x] as [string, string])]} />
      <Field t="Search rentals" name="q" value={p.q ?? ''} required={false} placeholder="Chairs, tents, photo booth" full />
    </Form>
    {error ? <Note>{error.message}</Note> : !data ? <Note>Looking…</Note> : list.length ? <div style={{ opacity: loading ? 0.5 : 1 }}>
      <Stack>{list.map((i) => <Item key={i.id} to={`/rentals/${i.id}${p.guests ? `?guests=${p.guests}` : ''}`} icon="chair" t={`${i.name} · ${money(i.priceCents)} ${i.unit}`} d={[i.businessName, `${i.quantity} in stock`, i.isSample ? 'Sample' : ''].filter(Boolean).join(' · ')} />)}</Stack>
      <Actions>{page > 0 ? <Btn kind="secondary" onClick={() => router.setParams({ page: String(page - 1) })}>Previous</Btn> : null}{data.more ? <Btn kind="secondary" onClick={() => router.setParams({ page: String(page + 1) })}>More</Btn> : null}</Actions>
    </div> : <>
      <Note>No shop near you has listed this for online booking yet. Tell us what you need and we’ll find it, or ask rental shops for a quote.</Note>
      <Actions><Btn to={`/start?${tellUs({ need: 'rentals', type: p.type, date: p.date, guests: p.guests, zip: p.zip })}`}>Tell us what you need</Btn><Btn kind="link" to="/find?category=rentals">See rental shops</Btn></Actions>
    </>}
  </>;
}
export function Rental() {
  const { id, guests } = useLocalSearchParams<{ id: string; guests?: string }>(), cart = useCart(), w = cart.window;
  const { data: i, error } = useApi<RentItem & { city: string; insured: boolean; offersDelivery: boolean; offersPickup: boolean; deliveryFeeCents: number; left: number | null }>(id ? `/items/${id}${w?.date ? `?${new URLSearchParams(w)}` : ''}` : null);
  const [added, setAdded] = useState(0), [err, setErr] = useState('');
  useScreen(`rental-${id}`, Boolean(i || error));
  if (error && !i) return <><BackBar to="/rentals" /><Title k="Rentals" t="We can’t find that item." d={error.message} /></>;
  if (!i) return <div className="loading"><Title k="Rentals" t="One moment" /></div>;
  const party = Number(guests) || 0, need = i.category !== 'Tables and chairs' || !party ? 1 : /chair/i.test(i.name) ? party : /table/i.test(i.name) ? Math.ceil(party / 8) : 1;
  const inCart = cart.rentals.find((r) => r.itemId === i.id)?.quantity ?? 0, left = i.left == null ? i.quantity : i.left;
  const add = (v: Record<string, string>) => { const q = Number(v.q) || 0; if (q < 1) return setErr('Pick how many.'); if (q + inCart > left) return setErr(`${i.businessName} has ${Math.max(0, left - inCart)}${inCart ? ' more' : ''} for your dates.`); setErr(''); cart.setQuantity(i.id, q, true); setAdded(q); };
  return <>
    <BackBar to={`/b/${i.businessSlug}`} num={i.category} />
    <Title k={`${i.businessName} · ${i.city}`} t={i.name} d={i.description} />
    {i.photo ? <img src={i.photo} alt={i.name} style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'contain', background: '#fff', borderRadius: 19, marginTop: 20, display: 'block' }} /> : null}
    <Facts rows={[['Price', `${money(i.priceCents)} ${i.unit}`], ['Stock', i.left == null ? `${i.quantity} in stock` : left > 0 ? `${left} free for your dates` : 'All booked for your dates'], ['Getting it', i.offersDelivery ? `Delivery ${i.deliveryFeeCents ? money(i.deliveryFeeCents) : 'free'}${i.offersPickup ? ' or pickup' : ''}` : 'Pickup only'], ...(i.insured || i.isSample ? [['On file', [i.insured && 'Insurance on file', i.isSample && 'Sample listing'].filter(Boolean).join(' · ')] as [string, string]] : [])]} />
    {i.bookable ? <>
      <Form onSubmit={add} action={added ? `Added ${added}. Add more` : 'Add to cart'} error={err} back={inCart || added ? '/cart' : undefined} backText="View cart">
        <Field t="How many" name="q" type="number" value={Math.max(1, Math.min(need, left))} min={1} max={i.quantity} full />
      </Form>
      <Note>You pay now, and the shop has 24 hours to accept. If it says no or doesn’t answer in time, you get your money back.</Note>
    </> : <>
      <Note>This can’t be booked online yet. Ask {i.businessName} for a quote instead.</Note>
      <Actions><Btn to={`/quote?category=rentals&ids=${i.businessId}${party ? `&guests=${party}` : ''}`}>Ask for a quote</Btn><Btn kind="link" to={`/b/${i.businessSlug}`}>See the shop</Btn></Actions>
    </>}
    <div style={{ marginTop: 20 }}><Report kind="item" id={i.id} label="Report this listing" /></div>
  </>;
}
