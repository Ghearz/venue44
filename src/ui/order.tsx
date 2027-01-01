import { useState } from 'react';
import { View } from 'react-native';
import { c } from '../brand/theme';
import { api, useAction } from '../lib/api';
import { go } from '../lib/nav';
import { money, prettyWhen } from '../shared/rules';
import { Btn, Chips, Field, Go, Line, Notice, Pair, Panel, Photo, Row, Sheet, T, Tag } from './kit';

export type Order = { id: string; number: number; status: string; isTest: boolean; totalCents: number; taxCents: number; deliveryCents: number; itemsCents: number; printCents: number; address: string; zip: string; createdAt: string; bookings: { id: string; business: string; slug: string; city: string; how: string; startAt: string; endAt: string; status: string; confirmBy: string | null; pickupAddress: string; phone: string; canReview: boolean; arrival: { status: string; etaAt: string } | null; lines: { name: string; quantity: number; unitCents: number }[] }[]; prints: { id: string; name: string; optionLabel: string; priceCents: number; designCents: number; design: string; status: string; proof: string | null; tracking: string }[] };
export const BOOKING: Record<string, [string, 'plain' | 'tan' | 'good' | 'bad']> = { requested: ['Waiting for the shop', 'tan'], accepted: ['Accepted', 'good'], out: ['With you', 'good'], returned: ['Returned', 'plain'], paid_out: ['Finished', 'plain'], declined: ['Declined and refunded', 'bad'], cancelled: ['Cancelled and refunded', 'bad'], unpaid: ['Not paid', 'bad'] };
const PRINT: Record<string, string> = { file_check: 'Checking your file', designing: 'Being designed', proof: 'Proof ready for you', printing: 'Printing', shipped: 'Shipped', unpaid: 'Not paid', cancelled: 'Cancelled' };

export function Review({ leadId, bookingId, name, done }: { leadId?: string; bookingId?: string; name: string; done: () => void }) {
  const [open, setOpen] = useState(false), [rating, setRating] = useState('5'), [body, setBody] = useState(''), a = useAction();
  return <><Btn small kind="line" onPress={() => setOpen(true)}>Write a review</Btn><Sheet open={open} onClose={() => setOpen(false)} title={`How was ${name}?`}><Chips value={rating} onChange={setRating} options={['1', '2', '3', '4', '5'].map((x) => ({ id: x, label: x }))} /><T v="small" color={c.soft}>5 is the best.</T><Field label="What should others know?" multiline value={body} onChangeText={setBody} error={a.error} /><Btn busy={a.busy} onPress={() => a.run(() => api('/reviews', { body: { leadId, bookingId, rating: Number(rating), body } })).then((r) => { if (r) { setOpen(false); done(); } })}>Post review</Btn></Sheet></>;
}
function Proof({ job, done }: { job: Order['prints'][number]; done: () => void }) {
  const [note, setNote] = useState(''), a = useAction();
  const send = (approve: boolean) => a.run(() => api(`/prints/${job.id}/proof`, { body: { approve, note } })).then((r) => r && done());
  return <Panel><T v="strong">Look over your proof</T>{job.proof && <><Photo src={job.proof} label={`Proof for ${job.name}`} style={{ height: 280 }} /></>}<T>Check spelling, dates and the address. Nothing prints until you approve.</T><Field label="Changes, if any" multiline value={note} onChangeText={setNote} error={a.error} /><Row><Btn small busy={a.busy} onPress={() => send(true)}>Approve and print</Btn><Btn small kind="line" busy={a.busy} onPress={() => send(false)}>Ask for changes</Btn></Row></Panel>;
}
export function OrderView({ o, reload }: { o: Order; reload: () => void }) {
  const a = useAction(), [sure, setSure] = useState('');
  return (
    <View style={{ gap: 28 }}>
      {a.error ? <Notice tone="bad">{a.error}</Notice> : null}
      {o.bookings.map((b) => <View key={b.id} style={{ gap: 12 }}><Line />
        <Row style={{ justifyContent: 'space-between' }}><Go to={`/b/${b.slug}`}><T v="h3">{b.business}</T></Go><Tag tone={BOOKING[b.status][1]}>{BOOKING[b.status][0]}</Tag></Row>
        <T>{prettyWhen(b.startAt)} to {prettyWhen(b.endAt)}, {b.how === 'delivery' ? 'delivered to you' : `pick up in ${b.city}`}</T>
        {b.lines.map((l, i) => <Pair key={i} label={`${l.quantity} × ${l.name}`} value={money(l.quantity * l.unitCents)} />)}
        {b.status === 'requested' && b.confirmBy && <T color={c.soft}>The shop has until {prettyWhen(b.confirmBy)} to accept. If it doesn’t, you’re refunded.</T>}
        {b.pickupAddress && b.how === 'pickup' ? <T>Pick up at {b.pickupAddress}</T> : null}{b.phone ? <T>Call the shop: {b.phone}</T> : null}
        <Row>{b.how === 'delivery' && ['requested', 'accepted', 'out'].includes(b.status) && <Btn small kind="navy" to={`/arrival/${b.id}`}>{b.status === 'out' ? 'See your pickup time' : 'See your arrival time'}</Btn>}{b.status === 'requested' && <Btn small kind="danger" onPress={() => setSure(b.id)}>Cancel for a full refund</Btn>}{b.canReview && <Review bookingId={b.id} name={b.business} done={reload} />}</Row>
      </View>)}
      {o.prints.map((j) => <View key={j.id} style={{ gap: 12 }}><Line /><Row style={{ justifyContent: 'space-between' }}><T v="h3">{j.name}, {j.optionLabel}</T><Tag tone={j.status === 'proof' ? 'tan' : j.status === 'shipped' ? 'good' : 'plain'}>{PRINT[j.status] ?? j.status}</Tag></Row>{j.tracking ? <T>Tracking: {j.tracking}</T> : null}{j.status === 'proof' && <Proof job={j} done={reload} />}</View>)}
      <Sheet open={Boolean(sure)} onClose={() => setSure('')} title="Cancel this booking?"><T>You’ll get the full amount back on your card, including tax and delivery. The dates go back to the shop.</T><Row><Btn kind="danger" busy={a.busy} onPress={() => a.run(() => api(`/bookings/${sure}/cancel`, { method: 'POST' })).then(() => { setSure(''); reload(); })}>Cancel the booking</Btn><Btn kind="quiet" onPress={() => setSure('')}>Keep it</Btn></Row></Sheet>
    </View>
  );
}
export const toOrders = () => go('/account');
