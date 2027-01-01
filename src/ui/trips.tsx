import { useState } from 'react';
import { Linking, View } from 'react-native';
import { c } from '../brand/theme';
import { api, useAction } from '../lib/api';
import { counted, suggestPay, VEHICLES, type Leg, type Vehicle } from '../shared/driving';
import { miles, money, prettyWhen } from '../shared/rules';
import { dayName, hm } from './day';
import { LivePanel, useLive } from './live';
import { Btn, cents, Chips, dollars, Field, Notice, Pair, Photo, Row, Sheet, Stepper, T } from './kit';

export type Trip = { id: string; leg: Leg; status: string; payCents: number; vehicle: string; crew: number; miles: number; note: string; arriveAt: string; etaAt: string; loadAt: string; backAt: string; doneAt: string | null; photo: string | null; driver: { name: string; company: string; vehicle: string; phone: string } | null };
export type Booking = { id: string; number: number; isTest: boolean; customer: string; status: string; how: string; startAt: string; endAt: string; confirmBy: string | null; city: string | null; zip: string; address: string; phone: string; grossCents: number; feeCents: number; feeRate: number; cardCostCents: number; payoutCents: number; driverCents: number; runs: Trip[]; lines: { name: string; quantity: number }[] };
/** What the shop keeps once its drivers are paid, including trips still to come. */
export const promised = (b: Booking) => b.runs.filter((r) => r.status !== 'missed').reduce((n, r) => n + r.payCents, 0);
const going = ['open', 'taken', 'loaded', 'arrived'];
/** The shop watches its driver for the whole trip. */
function Watch({ r, onClose }: { r: Trip; onClose: () => void }) {
  const { data } = useLive(r.id);
  return <Sheet open onClose={onClose} title={`${r.leg === 'out' ? 'Delivery' : 'Pickup'}, ${hm(r.etaAt)}`}>{data ? <LivePanel live={data} who={r.driver?.name ?? 'Your driver'} height={340} /> : <T>Loading the map…</T>}</Sheet>;
}
const say = (r: Trip) => { const who = r.driver?.company || r.driver?.name; return r.status === 'open' ? 'Waiting for a driver to take it' : r.status === 'taken' ? `${who} is on it` : r.status === 'loaded' ? (r.leg === 'out' ? `${who} is on the way` : `${who} is bringing it back`) : r.status === 'arrived' ? `${who} is there now` : r.status === 'done' ? `Done by ${who}` : 'Not finished in time'; };

/** Where each trip of a booking stands, and the way to ask for a driver. */
export function Trips({ b, shopZip, reload }: { b: Booking; shopZip: string; reload: () => void }) {
  const a = useAction(), [open, setOpen] = useState(false), [watch, setWatch] = useState<Trip | null>(null), far = miles(shopZip, b.zip) ?? 10;
  const has = (leg: Leg) => b.runs.some((r) => r.leg === leg && (going.includes(r.status) || r.status === 'done'));
  const free = (['out', 'back'] as Leg[]).filter((leg) => !has(leg) && Date.parse(leg === 'out' ? b.startAt : b.endAt) > Date.now() && (leg === 'out' ? b.status === 'accepted' : ['accepted', 'out'].includes(b.status)));
  const pieces = b.lines.reduce((n, l) => n + l.quantity, 0), first: Vehicle = pieces > 120 ? 'truck' : pieces > 12 ? 'van' : 'car';
  const [legs, setLegs] = useState<'both' | Leg>('both'), [vehicle, setVehicle] = useState<Vehicle>(first), [crew, setCrew] = useState(1), [own, setOwn] = useState<string | null>(null), [note, setNote] = useState('');
  const want = free.length === 2 ? (legs === 'both' ? free : [legs]) : free, tip = suggestPay(far, vehicle, crew), pay = own == null ? tip : cents(own), left = b.payoutCents - promised(b) - pay * want.length;
  return <View style={{ gap: 16 }}>
    {b.runs.map((r) => <View key={r.id} style={{ flexDirection: 'row', gap: 20, alignItems: 'flex-start', borderLeftWidth: 4, borderLeftColor: r.status === 'open' ? c.tan : c.ink, paddingLeft: 18 }}><T v="h2" level={3} style={{ width: 84 }}>{hm(r.etaAt)}</T><View style={{ flex: 1, gap: 4 }}><T v="strong">{r.leg === 'out' ? 'Delivery' : 'Pickup'}, {dayName(r.etaAt)}</T><T>{say(r)}. You pay {money(r.payCents)}.</T>{r.etaAt !== r.arriveAt && r.status !== 'done' ? <T color={c.bad}>Planned for {hm(r.arriveAt)}</T> : null}
      <Row>{['taken', 'loaded', 'arrived'].includes(r.status) && r.driver ? <Btn small kind="tan" onPress={() => setWatch(r)}>Watch on the map</Btn> : null}{r.driver?.phone ? <Btn small kind="line" onPress={() => Linking.openURL(`tel:${r.driver!.phone.replace(/[^\d+]/g, '')}`)}>{`Call ${r.driver.name}`}</Btn> : null}{['open', 'taken'].includes(r.status) && <Btn small kind="quiet" busy={a.busy} onPress={() => a.run(() => api(`/business/runs/${r.id}`, { method: 'DELETE' })).then((x) => x && reload())}>{r.status === 'open' ? 'Take it back' : 'Call it off'}</Btn>}</Row>
      {r.photo && <Photo src={r.photo} label="The setup, photographed by your driver" style={{ width: 240, height: 180 }} />}</View></View>)}
    {watch ? <Watch r={watch} onClose={() => setWatch(null)} /> : null}
    {a.error && !open ? <Notice tone="bad">{a.error}</Notice> : null}
    {b.how === 'delivery' && free.length > 0 && <Btn small kind="line" onPress={() => { a.setError(''); setOpen(true); }}>{b.runs.length ? `Get a driver for the ${free[0] === 'out' ? 'delivery' : 'pickup'}` : 'Get a driver'}</Btn>}
    <Sheet open={open} onClose={() => setOpen(false)} title="Get a driver">
      <T>{b.lines.map(counted).join(', ')}, {Math.max(1, Math.round(far))} miles to {b.city}. Drivers nearby see the pay, the load and the times. The first one to take it is yours.</T>
      {free.length === 2 ? <Chips value={legs} onChange={(x) => setLegs(x as 'both')} options={[{ id: 'both', label: 'Delivery and pickup' }, { id: 'out', label: 'Delivery only' }, { id: 'back', label: 'Pickup only' }]} /> : <T v="strong">{free[0] === 'out' ? `Delivery, ${prettyWhen(b.startAt)}` : `Pickup, ${prettyWhen(b.endAt)}`}</T>}
      <View style={{ gap: 10 }}><T v="strong">What fits it?</T><Chips value={vehicle} onChange={(x) => setVehicle(x as Vehicle)} options={VEHICLES.map((v) => ({ id: v.id, label: v.label }))} /></View>
      <Row style={{ justifyContent: 'space-between' }}><T v="strong">People needed</T><Stepper label="people" value={crew} max={10} onChange={(n) => setCrew(Math.max(1, n))} /></Row>
      <Field label="Pay for each trip" prefix="$" inputMode="decimal" value={own ?? dollars(tip)} onChangeText={setOwn} hint={`We suggest ${money(tip)} for this distance and vehicle`} />
      <Field label="Notes for the driver" multiline value={note} onChangeText={setNote} hint="Gate code, floor plan, who to ask for. Only your driver sees this." />
      <View style={{ gap: 8 }}><Pair label="You get for this booking" value={money(b.payoutCents)} /><Pair label={want.length === 2 ? 'Both trips' : 'The trip'} value={`-${money(pay * want.length)}`} /><Pair strong label="You keep" value={money(left)} /></View>
      {left < 0 && <Notice tone="bad">This costs more than the booking brings in.</Notice>}{a.error ? <Notice tone="bad">{a.error}</Notice> : null}
      <Btn busy={a.busy} disabled={left < 0 || !want.length} onPress={() => a.run(() => api(`/business/bookings/${b.id}/runs`, { body: { legs: want, payCents: pay, vehicle, crew, note } })).then((x) => { if (x) { setOpen(false); reload(); } })}>Post it to drivers</Btn>
    </Sheet>
  </View>;
}
