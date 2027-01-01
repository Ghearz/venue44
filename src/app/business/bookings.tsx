import { useState } from 'react';
import { View } from 'react-native';
import { c } from '../../brand/theme';
import { api, useAction, useApi } from '../../lib/api';
import { money, prettyWhen } from '../../shared/rules';
import { WithBusiness } from '../../ui/business';
import { Btn, Chips, Empty, Head, Line, Loading, Notice, Page, Pair, Problem, Row, Sheet, T, Tag, Wrap } from '../../ui/kit';
import { BOOKING } from '../../ui/order';

type B = { id: string; number: number; isTest: boolean; customer: string; status: string; how: string; startAt: string; endAt: string; confirmBy: string | null; city: string; address: string; phone: string; grossCents: number; feeCents: number; feeRate: number; cardCostCents: number; payoutCents: number; lines: { name: string; quantity: number }[] };
function List() {
  const { data, error, reload } = useApi<{ bookings: B[] }>('/business/bookings'), a = useAction(), [no, setNo] = useState(''), [show, setShow] = useState('open');
  if (error && !data) return <Problem error={error} retry={reload} />;
  if (!data) return <Loading tall />;
  const live = (b: B) => ['requested', 'accepted', 'out'].includes(b.status), list = data.bookings.filter((b) => (show === 'open' ? live(b) : !live(b)));
  const act = (id: string, action: string) => a.run(() => api(`/business/bookings/${id}`, { body: { action } })).then(() => { setNo(''); void reload(); });
  return <Wrap narrow style={{ gap: 28 }}><Chips value={show} onChange={setShow} options={[{ id: 'open', label: 'Open' }, { id: 'past', label: 'Past' }]} />{a.error ? <Notice tone="bad">{a.error}</Notice> : null}
    {list.length ? list.map((b) => <View key={b.id} style={{ gap: 12 }}><Line /><Row style={{ justifyContent: 'space-between' }}><T v="h3">{prettyWhen(b.startAt)} to {prettyWhen(b.endAt)}</T><Tag tone={b.status === 'requested' ? 'tan' : BOOKING[b.status][1]}>{b.status === 'requested' ? 'Needs your yes' : b.status === 'out' ? 'With the customer' : b.status === 'paid_out' ? 'Paid out' : BOOKING[b.status][0]}</Tag></Row>
      <T>{b.lines.map((l) => `${l.quantity} × ${l.name}`).join(', ')}</T><T color={c.soft}>{b.customer}, order {b.number}{b.isTest ? ' (test)' : ''}. {b.how === 'delivery' ? (b.address ? `Deliver to ${b.address}.` : `Delivery in ${b.city ?? 'North Texas'}.`) : 'Customer picks up.'}{b.phone ? ` Call ${b.phone}.` : ''}</T>
      <Pair label="Customer paid, before tax" value={money(b.grossCents)} />{b.feeCents > 0 && <Pair label={`Venue 44 fee, ${Math.round(b.feeRate * 100)}%`} value={`-${money(b.feeCents)}`} />}{b.cardCostCents > 0 && <Pair label="Card costs" value={`-${money(b.cardCostCents)}`} />}<Pair strong label="You get" value={money(b.payoutCents)} />
      {b.status === 'requested' && <>{b.confirmBy && <T color={c.soft}>Answer by {prettyWhen(b.confirmBy)}, or the customer is refunded.</T>}<Row><Btn small busy={a.busy} onPress={() => act(b.id, 'accept')}>Accept booking</Btn><Btn small kind="danger" onPress={() => setNo(b.id)}>Decline</Btn></Row></>}
      {b.status === 'accepted' && <Btn small kind="navy" busy={a.busy} onPress={() => act(b.id, 'handed_over')}>{b.how === 'delivery' ? 'Mark as delivered' : 'Mark as picked up'}</Btn>}{b.status === 'out' && <Btn small kind="navy" busy={a.busy} onPress={() => act(b.id, 'returned')}>Mark as returned</Btn>}{b.status === 'returned' && <T color={c.soft}>Your payout goes out a day after the return.</T>}
    </View>) : <Empty title={show === 'open' ? 'No open bookings' : 'No past bookings'} text={show === 'open' ? 'When a customer pays for your items, it shows here and in your email.' : undefined}>{show === 'open' ? <Btn kind="line" to="/business/items">Check my items</Btn> : null}</Empty>}
    <Sheet open={Boolean(no)} onClose={() => setNo('')} title="Decline this booking?"><T>The customer gets a full refund and we’ll point them to other shops.</T><Row><Btn kind="danger" busy={a.busy} onPress={() => act(no, 'decline')}>Decline and refund</Btn><Btn kind="quiet" onPress={() => setNo('')}>Go back</Btn></Row></Sheet></Wrap>;
}
export default function Bookings() { return <WithBusiness>{() => <Page footer={false}><Head title="Bookings" text="Accept within 24 hours. You’re paid a day after everything comes back." /><List /></Page>}</WithBusiness>; }
