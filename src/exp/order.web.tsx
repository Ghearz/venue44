/* Cart, checkout, orders and the arrival clock in the design kit's look (the kit's rental, checkout, cancel, arrival and review screens).
   Same API as the old screens. While online payments are off, the cart turns into a quote request and nothing is charged. */
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { api, useApi } from '../lib/api';
import { useCart } from '../lib/cart';
import { useSession } from '../lib/session';
import { counted } from '../shared/driving';
import { addDays, prettyWhen, todayCentral } from '../shared/rules';
import { dayName, hm, partOfDay } from '../ui/day';
import { LivePanel, useLive } from '../ui/live';
import { BOOKING, type Order as OrderT } from '../ui/order';
import type { When } from '../lib/cart';
import { useScreen } from './frame.web';
import { Actions, BackBar, Btn, Detail, Facts, Field, fmt, Form, goTo, Icon, Item, money, Note, Select, Stack, Title } from './ui.web';

type Price = { groups: { businessId: string; name: string; slug: string; city: string; how: 'pickup' | 'delivery'; offersDelivery: boolean; offersPickup: boolean; deliveryFeeCents: number; lines: { itemId: string; name: string; quantity: number; unitCents: number; photo: string; unit: string }[]; deliveryCents: number }[]; prints: { name: string; optionLabel: string; priceCents: number; designCents: number }[]; problems: string[]; itemsCents: number; deliveryCents: number; printCents: number; shippingCents: number; taxCents: number; totalCents: number };
const quoteNote = (p: Price) => ['From my cart:', ...p.groups.flatMap((g) => g.lines.map((l) => `${l.quantity} x ${l.name} (${g.name}, ${g.how})`)), ...p.prints.map((x) => `Print: ${x.name}, ${x.optionLabel}${x.designCents ? ', Wild Monkey design' : ''}`)].join('\n');
const Opening = ({ k }: { k: string }) => <div className="loading"><Title k={k} t="One moment" /></div>;

/** The rental window, set once for the whole cart. */
function WhenRow({ value, onChange }: { value: When | null; onChange: (w: When) => void }) {
  const w = value ?? { date: '', time: '10:00', endDate: '', endTime: '20:00' }, min = addDays(todayCentral(), 1);
  const set = (x: Partial<When>) => { const n = { ...w, ...x }; if (!n.date) n.date = n.endDate; if (!n.endDate || n.endDate < n.date) n.endDate = n.date; onChange(n); };
  return <div className="fields">
    <label>From<input type="date" min={min} value={w.date} onChange={(e) => set({ date: e.target.value })} /></label>
    <label>At<input type="time" value={w.time} onChange={(e) => set({ time: e.target.value })} /></label>
    <label>Until<input type="date" min={w.date || min} value={w.endDate} onChange={(e) => set({ endDate: e.target.value })} /></label>
    <label>At<input type="time" value={w.endTime} onChange={(e) => set({ endTime: e.target.value })} /></label>
  </div>;
}

/* ---------- Cart and checkout ---------- */
export function Cart() {
  const cart = useCart(), { ready, user, meta, refresh } = useSession(), { step = '' } = useLocalSearchParams<{ step?: '' | 'checkout' }>();
  const [p, setP] = useState<Price | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const events = useApi<{ events: { id: string; title: string; date: string }[] }>(user ? '/events' : null);
  const key = JSON.stringify(cart.body());
  useEffect(() => { let live = true; if (!cart.count) { setP(null); return; } api<Price>('/cart/price', { body: JSON.parse(key) }).then((x) => { if (live) { setP(x); setErr(''); } }, (e) => live && setErr(e.message)); return () => { live = false; }; }, [key, cart.count]);
  useScreen(`cart-${step}`, ready && (!cart.count || Boolean(p || err)));
  if (!cart.count) return <><BackBar to="/plan" /><Title k="Cart" t="Your cart is empty." d="Rentals and printing go in one cart, and you pay once." /><Actions><Btn to="/rentals">See rentals</Btn><Btn kind="link" to="/print">Print shop</Btn></Actions></>;
  if (!p) return err ? <><BackBar to="/plan" /><Title k="Cart" t="Something went wrong." d={err} /></> : <Opening k="Cart" />;
  const ship = p.prints.length > 0 || p.groups.some((g) => g.how === 'delivery');
  const totals: [string, string][] = [...(p.itemsCents ? [['Rentals', money(p.itemsCents)] as [string, string]] : []), ...(p.deliveryCents ? [['Delivery', money(p.deliveryCents)] as [string, string]] : []), ...(p.printCents ? [['Printing', money(p.printCents)] as [string, string]] : []), ...(p.shippingCents ? [['Print shipping', money(p.shippingCents)] as [string, string]] : []), ['Sales tax', money(p.taxCents)], ['You pay', money(p.totalCents)]];

  if (step === 'checkout' && meta.paymentsOn) {
    if (ready && !user) return <><BackBar to="/cart" /><Title k="Checkout" t="First, sign in." d="Your order belongs to your account, so you can follow it and cancel before the shop accepts." /><Actions><Btn to="/sign-in?next=/cart?step=checkout">Sign in</Btn></Actions></>;
    const pay = async (v: Record<string, string>) => {
      setBusy(true); setErr('');
      try {
        const r = await api<{ orderId: string; url: string | null }>('/orders', { body: { cart: cart.body(), address: (v.address ?? '').trim(), zip: (v.zip ?? '').trim(), phone: v.phone.trim(), eventId: v.eventId || null } });
        if (!r.url) { cart.clear(); void refresh(); goTo(`/orders/${r.orderId}`, 'replace'); return; }
        location.assign(r.url); // The cart is emptied on the order page once the payment has gone through, so backing out keeps it.
      } catch (e) { setErr((e as Error).message); setBusy(false); }
    };
    return <>
      <BackBar to="/cart" num="02 / 02" />
      <Title k={meta.testPayments ? 'Checkout · Test' : 'Checkout'} t="Review your order." d={cart.window?.date ? `${fmt(cart.window.date, true)}${cart.window.endDate && cart.window.endDate !== cart.window.date ? ` to ${fmt(cart.window.endDate, true)}` : ''}` : undefined} />
      <Facts rows={[...totals, ['Shop response', p.groups.length ? 'Within 24 hours' : 'Not needed']]} />
      <Form onSubmit={pay} action={meta.testPayments ? 'Place test order' : `Pay ${money(p.totalCents)}`} busy={busy} error={err || p.problems[0]} back="/cart" backText="Back to cart">
        {ship ? <><Field t="Street address and city" name="address" autoComplete="street-address" full /><Field t="ZIP" name="zip" inputMode="numeric" pattern="\d{5}" maxLength={5} /></> : null}
        <Field t="Phone for the day" name="phone" value={user?.phone ?? ''} autoComplete="tel" />
        {events.data?.events.length ? <Select t="Add to one of your events" name="eventId" value={events.data.events[0].id} options={[['', 'No event'], ...events.data.events.map((e) => [e.id, `${e.title} · ${fmt(e.date)}`] as [string, string])]} /> : null}
      </Form>
      <Note>{meta.testPayments ? 'This is a test. No card is charged.' : 'You pay on Stripe’s secure page.'} An order waits for each shop. Cancel before it accepts for a full refund; no reply in 24 hours also means a full refund. After it accepts, contact the shop for changes.</Note>
    </>;
  }

  return <>
    <BackBar to="/rentals" num={meta.paymentsOn ? '01 / 02' : 'Cart'} />
    <Title k="Cart" t={p.groups.length ? 'When do you need it?' : 'Your cart.'} d="Set your dates once. They carry through to everything you add." />
    {p.groups.length ? <WhenRow value={cart.window} onChange={cart.setWindow} /> : null}
    {p.groups.map((g) => <div key={g.businessId}>
      <div className="eyebrow" style={{ marginTop: 26 }}>From {g.name} · {g.city}</div>
      <Stack>{g.lines.map((l) => <div key={l.itemId} className="detail">
        {l.photo ? <img src={l.photo} alt="" /> : <Icon k="chair" size={22} />}
        <span style={{ flex: 1 }}><strong>{l.name}</strong><small>{money(l.unitCents)} {l.unit} · {money(l.quantity * l.unitCents)} · <button type="button" className="link" style={{ minHeight: 0 }} onClick={() => cart.setQuantity(l.itemId, 0)} aria-label={`Remove ${l.name}`}>Remove</button></small></span>
        <input type="number" min={0} value={l.quantity} aria-label={`How many ${l.name}`} onChange={(e) => cart.setQuantity(l.itemId, Math.max(0, Number(e.target.value) || 0))} style={{ width: 76, flex: 'none' }} />
      </div>)}
      {g.offersDelivery && g.offersPickup ? <>
        <Item icon={g.how === 'delivery' ? 'check' : 'circle'} className={g.how === 'delivery' ? 'pick' : ''} pressed={g.how === 'delivery'} onClick={() => cart.setHow(g.businessId, 'delivery')} t={g.deliveryFeeCents ? `Delivery · ${money(g.deliveryFeeCents)}` : 'Free delivery'} d="Set up and picked up for you" />
        <Item icon={g.how === 'pickup' ? 'check' : 'circle'} className={g.how === 'pickup' ? 'pick' : ''} pressed={g.how === 'pickup'} onClick={() => cart.setHow(g.businessId, 'pickup')} t={`Pick up in ${g.city}`} d="You collect and return it" />
      </> : <Detail icon="Driver" t={g.offersDelivery ? `Delivery only · ${money(g.deliveryFeeCents)}` : `Pick up in ${g.city}`} d={g.offersDelivery ? 'Set up and picked up for you' : 'You collect and return it'} />}
      </Stack>
    </div>)}
    {cart.prints.length ? <><div className="eyebrow" style={{ marginTop: 26 }}>Printing</div><Stack>{cart.prints.map((x, i) => <div key={x.key} className="detail"><Icon k="mail" size={22} /><span style={{ flex: 1 }}><strong>{x.name}, {x.optionLabel}</strong><small>{x.design === 'wild' ? 'Designed by Wild Monkey' : x.artworkName}{p.prints[i] ? ` · ${money(p.prints[i].priceCents + p.prints[i].designCents)}` : ''} · <button type="button" className="link" style={{ minHeight: 0 }} onClick={() => cart.removePrint(x.key)} aria-label={`Remove ${x.name}`}>Remove</button></small></span></div>)}</Stack></> : null}
    <Facts rows={totals} />
    {p.problems.map((x) => <p key={x} className="error" role="alert">{x}</p>)}
    {meta.paymentsOn
      ? <Actions><Btn to="/cart?step=checkout" disabled={p.problems.length > 0}>{`Review ${money(p.totalCents)}`}</Btn><Btn kind="link" to="/rentals">Keep shopping</Btn></Actions>
      : <><Note>Online checkout isn’t open yet. Send us this cart and we’ll confirm prices and dates, then book it with you. Nothing is charged.</Note><Actions><Btn to={`/start?note=${encodeURIComponent(quoteNote(p))}${p.groups.length ? '&need=rentals' : ''}`}>Ask us for a quote</Btn><Btn kind="link" to="/rentals">Keep shopping</Btn></Actions></>}
  </>;
}

/** Stripe comes back here. Signed in, it goes straight to the order; otherwise it just says it went through. */
export function Paid() {
  const { order } = useLocalSearchParams<{ order?: string }>(), { user, ready } = useSession(), cart = useCart();
  useEffect(() => { if (ready && user && order) { cart.clear(); goTo(`/orders/${order}`, 'replace'); } }, [ready, user, order]); // eslint-disable-line react-hooks/exhaustive-deps
  useScreen('paid', ready);
  return <><Title k="Payment" t="Payment received." d="You can close this page and go back to the app. Your order is under Account." /><Actions><Btn to="/account">My account</Btn></Actions></>;
}

/* ---------- One order ---------- */
const PRINT: Record<string, string> = { file_check: 'Checking your file', designing: 'Being designed', proof: 'Proof ready for you', printing: 'Printing', shipped: 'Shipped', unpaid: 'Not paid', cancelled: 'Cancelled' };
export function Order() {
  const { id, view = '', b: bid = '' } = useLocalSearchParams<{ id: string; view?: '' | 'cancel' | 'review' | 'proof'; b?: string }>(), { meta } = useSession();
  const { data: o, error, reload } = useApi<OrderT>(id ? `/orders/${id}` : null);
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  useEffect(() => { if (o?.status !== 'pending') return; const t = setInterval(reload, 3000), end = setTimeout(() => clearInterval(t), 60_000); return () => { clearInterval(t); clearTimeout(end); }; }, [o?.status, reload]);
  useScreen(`order-${view}`, Boolean(o || error));
  if (error && !o) return <><BackBar to="/account" /><Title k="Order" t="We can’t open that order." d={error.message} /></>;
  if (!o) return <Opening k="Order" />;
  const run = async (fn: () => Promise<unknown>, then: string) => { setBusy(true); setErr(''); try { await fn(); reload(); goTo(then, 'replace'); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  const here = `/orders/${o.id}`, bk = o.bookings.find((x) => x.id === bid), job = o.prints.find((x) => x.id === bid);

  if (view === 'cancel' && bk) return <>
    <BackBar to={here} />
    <Title k="Before acceptance" t="Cancel this rental?" d={`You get the full amount for ${bk.business} back on your card, including tax and delivery. The dates go back to the shop.`} />
    {err ? <p className="error" role="alert">{err}</p> : null}
    <Actions><Btn busy={busy} onClick={() => run(() => api(`/bookings/${bk.id}/cancel`, { method: 'POST' }), here)}>Confirm cancellation</Btn><Btn kind="link" to={here}>Keep the order</Btn></Actions>
  </>;
  if (view === 'review' && bk) return <>
    <BackBar to={here} />
    <Title k="Completed rental" t="How did it go?" d={bk.business} />
    <Form onSubmit={(v) => void run(() => api('/reviews', { body: { bookingId: bk.id, rating: Number(v.rating), body: v.body.trim() } }), here)} action="Post review" busy={busy} error={err} back={here}>
      <Select t="Rating" name="rating" value="5" options={[5, 4, 3, 2, 1].map((n) => [String(n), `${n} out of 5`] as [string, string])} />
      <label className="full">What would you tell another host?<textarea name="body" maxLength={2000} rows={4} required minLength={10} /></label>
    </Form>
  </>;
  if (view === 'proof' && job) return <>
    <BackBar to={here} />
    <Title k={`Print · ${job.name}`} t="Check every detail." d="Check spelling, dates and the address. Nothing prints until you approve." />
    {job.proof ? <img src={job.proof} alt={`Proof for ${job.name}`} style={{ width: '100%', borderRadius: 12, marginTop: 20, display: 'block', background: '#fff' }} /> : null}
    <Form onSubmit={(v) => void run(() => api(`/prints/${job.id}/proof`, { body: { approve: v.approve === 'yes', note: (v.note ?? '').trim() } }), here)} action="Send my answer" busy={busy} error={err} back={here}>
      <Select t="Your answer" name="approve" value="yes" options={[['yes', 'Approve and print'], ['no', 'Ask for changes']]} />
      <label className="full">Changes, if any<textarea name="note" maxLength={2000} rows={3} /></label>
    </Form>
  </>;

  return <>
    <BackBar to="/account" num={`Order ${o.number}`} />
    <Title k={o.isTest ? 'Order · Test' : 'Order'} t={o.status === 'paid' ? `Order ${o.number} is in.` : o.status === 'pending' ? 'Confirming your payment…' : 'This order was not paid.'} d={o.status === 'expired' ? 'The items went back on the shelf and you were not charged.' : o.isTest ? 'This is a test order. No card was charged.' : `Placed ${prettyWhen(o.createdAt)}`} />
    {o.bookings.map((b) => <div key={b.id}>
      <div className="eyebrow" style={{ marginTop: 26 }}>{b.business} · {BOOKING[b.status]?.[0] ?? b.status}</div>
      <Stack>
        <Detail icon={b.how === 'delivery' ? 'Driver' : 'pin'} t={`${prettyWhen(b.startAt)} to ${prettyWhen(b.endAt)}`} d={b.how === 'delivery' ? 'Delivered to you' : b.pickupAddress ? `Pick up at ${b.pickupAddress}` : `Pick up in ${b.city}`} />
        {b.lines.map((l, i) => <Detail key={i} icon="chair" t={`${l.quantity} × ${l.name}`} d={money(l.quantity * l.unitCents)} />)}
        {b.status === 'requested' && b.confirmBy ? <Detail icon="clock" t="Waiting for the shop" d={`It has until ${prettyWhen(b.confirmBy)} to accept. If it doesn’t, you’re refunded.`} /> : null}
        {b.phone ? <Item to={`tel:${b.phone.replace(/[^\d+]/g, '')}`} icon="quote" t={`Call ${b.business}`} d={b.phone} /> : null}
        {b.how === 'delivery' && ['requested', 'accepted', 'out'].includes(b.status) ? <Item to={`/arrival/${b.id}`} icon="clock" t={b.status === 'out' ? 'See your pickup time' : 'See your arrival time'} d="The same clock the shop and driver see" /> : null}
      </Stack>
      <Actions>{b.status === 'requested' ? <Btn kind="secondary" icon={false} to={`${here}?view=cancel&b=${b.id}`}>Cancel for a full refund</Btn> : null}{b.canReview ? <Btn kind="secondary" icon={false} to={`${here}?view=review&b=${b.id}`}>Leave a review</Btn> : null}</Actions>
    </div>)}
    {o.prints.length ? <><div className="eyebrow" style={{ marginTop: 26 }}>Printing</div><Stack>{o.prints.map((j) => j.status === 'proof'
      ? <Item key={j.id} to={`${here}?view=proof&b=${j.id}`} icon="mail" className="hot" t={`${j.name}, ${j.optionLabel} · Proof ready`} d="Look it over and approve it" />
      : <Detail key={j.id} icon="mail" t={`${j.name}, ${j.optionLabel} · ${PRINT[j.status] ?? j.status}`} d={j.tracking ? `Tracking: ${j.tracking}` : money(j.priceCents + j.designCents)} />)}</Stack></> : null}
    <Facts rows={[['Sales tax', money(o.taxCents)], ['Delivery and shipping', money(o.deliveryCents)], ['Total', money(o.totalCents)]]} />
    <Actions>{o.status === 'expired' ? <Btn to="/cart">Back to your cart</Btn> : <Btn to="/plan">Back to my plan</Btn>}{meta.insuranceUrl ? <Btn kind="link" to="/insurance">Event insurance</Btn> : null}</Actions>
  </>;
}

/* ---------- The arrival clock: the host's side ---------- */
type Trip = { id: string; leg: 'out' | 'back'; status: string; arriveAt: string; etaAt: string; loadAt: string; backAt: string; loadedAt: string | null; arrivedAt: string | null; doneAt: string | null; photo: string | null; driver: { name: string; company: string; vehicle: string; phone: string } | null };
type Arrival = { id: string; orderId: string; status: string; startAt: string; endAt: string; shop: { name: string; slug: string; city: string; phone: string }; address: string; lines: { name: string; quantity: number }[]; runs: Trip[] };
function Watch({ id, who }: { id: string; who: string }) { const { data } = useLive(id); return data ? <div style={{ marginTop: 20, borderRadius: 19, overflow: 'hidden' }}><LivePanel live={data} who={who} height={300} /></div> : null; }
export function ArrivalPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: a, error, reload } = useApi<Arrival>(id ? `/arrivals/${id}` : null);
  useEffect(() => { const t = setInterval(reload, 30_000); return () => clearInterval(t); }, [reload]);
  useScreen('arrival', Boolean(a || error));
  if (error && !a) return <><BackBar to="/account" /><Title k="Delivery" t="We can’t open that delivery." d={error.message} /></>;
  if (!a) return <Opening k="Delivery" />;
  const out = a.runs.find((r) => r.leg === 'out'), back = a.runs.find((r) => r.leg === 'back');
  const moving = [out, back].find((r) => r && ['taken', 'loaded', 'arrived'].includes(r.status));
  const delivered = Boolean(out?.doneAt) || ['out', 'returned', 'paid_out'].includes(a.status), finished = ['returned', 'paid_out'].includes(a.status);
  const time = finished ? back?.doneAt ?? a.endAt : delivered ? back?.etaAt ?? a.endAt : out?.etaAt ?? a.startAt;
  const late = out && !delivered ? Math.round((Date.parse(out.etaAt) - Date.parse(out.arriveAt)) / 60_000) : 0;
  const who = (r?: Trip) => r?.driver?.name ?? a.shop.name, live = [out, back].find((r) => r?.driver?.phone), call = live?.driver?.phone || a.shop.phone, callName = live?.driver?.name ?? a.shop.name;
  const say = finished ? 'All finished. Everything is back at the shop.' : delivered ? 'Leave everything where it is. It gets collected for you.' : out?.status === 'arrived' ? `${who(out)} is there now, setting up.` : out?.status === 'loaded' ? 'On the road now. Nothing you need to do.' : a.status === 'requested' ? `Waiting for ${a.shop.name} to confirm.` : 'Nothing you need to do.';
  const stops = [
    ...(out ? [{ time: hm(out.loadedAt ?? out.loadAt), t: `Loaded in ${a.shop.city}`, d: a.lines.map(counted).join(', '), done: Boolean(out.loadedAt) || delivered }] : []),
    { time: hm(out?.arrivedAt ?? out?.etaAt ?? a.startAt), t: out ? 'At your event' : `Ready from ${a.shop.name}`, d: out?.driver ? `${who(out)} sets it in place` : `Delivered by ${a.shop.name}`, done: Boolean(out?.arrivedAt) || delivered },
    ...(out ? [{ time: out.doneAt ? hm(out.doneAt) : '', t: out.photo ? 'In place' : 'A photo, sent to you', d: out.photo ? 'The photo is below' : 'So you don’t have to wait by the door', done: Boolean(out.doneAt) }] : []),
    { time: hm(back?.etaAt ?? a.endAt), t: 'Picked up', d: `${dayName(back?.etaAt ?? a.endAt)}, by ${who(back)}`, done: finished },
  ];
  return <>
    <BackBar to={`/orders/${a.orderId}`} num={fmt(a.startAt.slice(0, 10))} />
    <div aria-live="polite"><Title k={`Delivery · ${partOfDay(time)} · ${a.shop.name}`} t={finished ? 'All picked up.' : delivered ? `${hm(time)} pickup.` : `${hm(time)} arrival.`} d={`${late ? `${Math.abs(late)} minutes ${late > 0 ? 'later' : 'earlier'} than planned. It was ${hm(out!.arriveAt)}. ` : ''}${say}`} /></div>
    {moving ? <Watch id={moving.id} who={moving.driver?.name ?? 'Your driver'} /> : null}
    <Stack>{stops.map((s, i) => <div key={i} className="item" style={s.done ? undefined : { opacity: 0.72 }}><time>{s.time}</time><Icon k={s.done ? 'check' : 'circle'} size={22} /><span><strong>{s.t}</strong><small>{s.d}</small></span></div>)}</Stack>
    {out?.photo ? <img src={out.photo} alt="Everything in place at your event" style={{ width: '100%', borderRadius: 19, marginTop: 16, display: 'block' }} /> : null}
    <Facts rows={[...a.lines.map((l) => [l.name, String(l.quantity)] as [string, string]), ['From', a.shop.name], ['Yours until', prettyWhen(a.endAt)]]} />
    <Actions>{call ? <Btn to={`tel:${call.replace(/[^\d+]/g, '')}`}>{`Call ${callName}`}</Btn> : null}<Btn kind="link" to={`/orders/${a.orderId}`}>See the order</Btn></Actions>
    <Note>The host, shop and driver see the same clock. Only the assigned driver sees the full address.</Note>
  </>;
}
