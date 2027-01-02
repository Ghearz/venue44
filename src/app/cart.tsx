import { web as onWeb } from '../brand/theme';
import { Cart as KitCart } from '../exp/order';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { c, web } from '../brand/theme';
import { api, useAction, useApi } from '../lib/api';
import { useCart } from '../lib/cart';
import { go } from '../lib/nav';
import { useSession } from '../lib/session';
import { money } from '../shared/rules';
import { Btn, Chips, Choose, Empty, Field, Line, Loading, Notice, Page, Pair, Panel, Photo, Row, Split, Stepper, T, Wrap } from '../ui/kit';
import { WhenFields } from '../ui/when';

type Price = { groups: { businessId: string; name: string; slug: string; city: string; how: 'pickup' | 'delivery'; offersDelivery: boolean; offersPickup: boolean; deliveryFeeCents: number; lines: { itemId: string; name: string; quantity: number; unitCents: number; photo: string; unit: string }[]; deliveryCents: number }[]; prints: { name: string; optionLabel: string; priceCents: number; designCents: number }[]; problems: string[]; itemsCents: number; deliveryCents: number; printCents: number; shippingCents: number; taxCents: number; totalCents: number };
// What goes into the event form when checkout is off, so staff see exactly what was in the cart.
const quoteNote = (p: Price) => ['From my cart:', ...p.groups.flatMap((g) => g.lines.map((l) => `${l.quantity} x ${l.name} (${g.name}, ${g.how})`)), ...p.prints.map((x) => `Print: ${x.name}, ${x.optionLabel}${x.designCents ? ', Wild Monkey design' : ''}`)].join('\n');

function Cart() {
  const cart = useCart(), { user, meta, refresh } = useSession(), a = useAction();
  const [p, setP] = useState<Price | null>(null), [err, setErr] = useState(''), [address, setAddress] = useState(''), [zip, setZip] = useState(''), [phone, setPhone] = useState(''), [eventId, setEvent] = useState<string | null>(null);
  const events = useApi<{ events: { id: string; title: string; zip: string }[] }>(user ? '/events' : null);
  useEffect(() => { const first = events.data?.events[0]; if (first) setEvent((x) => x ?? first.id); }, [events.data]);
  const key = JSON.stringify(cart.body());
  useEffect(() => { let live = true; if (!cart.count) { setP(null); return; } api<Price>('/cart/price', { body: JSON.parse(key) }).then((x) => { if (live) { setP(x); setErr(''); } }, (e) => live && setErr(e.message)); return () => { live = false; }; }, [key, cart.count]);
  useEffect(() => { if (user?.phone) setPhone((x) => x || user.phone); }, [user]);
  if (!cart.count) return <Page><Wrap><Empty title="Your cart is empty" text="Rentals and printing go in one cart, and you pay once."><Row><Btn to="/rentals">See rentals</Btn><Btn kind="line" to="/print">Print shop</Btn></Row></Empty></Wrap></Page>;
  if (!p) return <Page>{err ? <Wrap style={{ paddingTop: 40 }}><Notice tone="bad">{err}</Notice></Wrap> : <Loading tall />}</Page>;
  const ship = p.prints.length > 0 || p.groups.some((g) => g.how === 'delivery');
  const pay = () => a.run(async () => {
    const r = await api<{ orderId: string; url: string | null }>('/orders', { body: { cart: cart.body(), address, zip, phone, eventId: eventId || null } });
    if (!r.url) { cart.clear(); void refresh(); return go(`/orders/${r.orderId}`, 'replace'); }
    // The cart is emptied on the order page once the payment has gone through, so backing out keeps it.
    if (web) { location.assign(r.url); return; }
    await WebBrowser.openBrowserAsync(r.url);
    go(`/orders/${r.orderId}`);
  });
  return (
    <Page><Wrap style={{ paddingTop: 40, gap: 32 }}><T v="h1">Your cart</T>
      <Split side={<Panel>
        <T v="h2">Total</T>
        {p.itemsCents > 0 && <Pair label="Rentals" value={money(p.itemsCents)} />}{p.deliveryCents > 0 && <Pair label="Delivery" value={money(p.deliveryCents)} />}{p.printCents > 0 && <Pair label="Printing" value={money(p.printCents)} />}{p.shippingCents > 0 && <Pair label="Print shipping" value={money(p.shippingCents)} />}<Pair label="Sales tax" value={money(p.taxCents)} /><Line /><Pair strong label="You pay" value={money(p.totalCents)} />
        {p.problems.map((x) => <Notice key={x} tone="bad">{x}</Notice>)}
        {!meta.paymentsOn ? <>
          <Notice>Online checkout isn’t open yet. Send us this cart and we’ll confirm prices and dates, then book it with you.</Notice>
          <Btn to={`/start?note=${encodeURIComponent(quoteNote(p))}${p.groups.length ? '&need=rentals' : ''}`} style={{ alignSelf: 'stretch' }}>Ask us for a quote</Btn>
        </> : user ? <>
          {ship && <><Field label="Street address and city" autoComplete="street-address" value={address} onChangeText={setAddress} /><Field label="ZIP" inputMode="numeric" maxLength={5} value={zip} onChangeText={setZip} /></>}
          <Field label="Phone for the day of the event" inputMode="tel" autoComplete="tel" value={phone} onChangeText={setPhone} />
          {events.data && events.data.events.length > 0 && <Choose label="Add to one of your events" value={eventId ?? ''} onChange={setEvent} options={[{ id: '', label: 'No event' }, ...events.data.events.map((e) => ({ id: e.id, label: e.title }))]} />}
          {a.error ? <Notice tone="bad">{a.error}</Notice> : null}
          <Btn busy={a.busy} disabled={p.problems.length > 0} onPress={pay} style={{ alignSelf: 'stretch' }}>{meta.testPayments ? 'Place test order' : `Pay ${money(p.totalCents)}`}</Btn>
          <T v="small" color={c.soft}>{meta.testPayments ? 'This is a test. No card is charged.' : 'You pay on Stripe’s secure page. Each rental shop has 24 hours to accept, or you get that part back.'}</T>
        </> : <Btn to="/sign-in?next=/cart" style={{ alignSelf: 'stretch' }}>Sign in to check out</Btn>}
      </Panel>}>
        {p.groups.length > 0 && <View style={{ gap: 16 }}><T v="h2">When do you need it?</T><WhenFields value={cart.window} onChange={cart.setWindow} /></View>}
        {p.groups.map((g) => <View key={g.businessId} style={{ gap: 16 }}><Line /><T v="h3">From {g.name}, {g.city}</T>
          {g.lines.map((l) => <View key={l.itemId} style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}><Photo src={l.photo} style={{ width: 84, height: 84 }} /><View style={{ flex: 1, gap: 6 }}><T v="strong">{l.name}</T><Row><Stepper value={l.quantity} label={l.name} onChange={(n) => cart.setQuantity(l.itemId, n)} /><Btn small kind="quiet" label={`Remove ${l.name}`} onPress={() => cart.setQuantity(l.itemId, 0)}>Remove</Btn></Row></View><T v="strong">{money(l.quantity * l.unitCents)}</T></View>)}
          {g.offersDelivery && g.offersPickup ? <Chips value={g.how} onChange={(x) => cart.setHow(g.businessId, x as 'pickup')} options={[{ id: 'delivery', label: g.deliveryFeeCents ? `Delivery, ${money(g.deliveryFeeCents)}` : 'Free delivery' }, { id: 'pickup', label: `Pick up in ${g.city}` }]} /> : <T color={c.soft}>{g.offersDelivery ? `Delivery only, ${money(g.deliveryFeeCents)}` : `Pick up in ${g.city}`}</T>}
        </View>)}
        {cart.prints.length > 0 && <View style={{ gap: 16 }}><Line /><T v="h3">Printing</T>{cart.prints.map((x, i) => <View key={x.key} style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}><View style={{ flex: 1 }}><T v="strong">{x.name}, {x.optionLabel}</T><T color={c.soft}>{x.design === 'wild' ? 'Designed by Wild Monkey' : x.artworkName}</T></View><T v="strong">{p.prints[i] ? money(p.prints[i].priceCents + p.prints[i].designCents) : ''}</T><Btn small kind="quiet" label={`Remove ${x.name}`} onPress={() => cart.removePrint(x.key)}>Remove</Btn></View>)}</View>}
      </Split>
    </Wrap></Page>
  );
}

export default onWeb ? KitCart : Cart;
