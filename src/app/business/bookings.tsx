import { web as onWeb } from '../../brand/theme';
import { Bookings as KitBookings } from '../../exp/vendor';
import { useState } from 'react';
import { View } from 'react-native';
import { c } from '../../brand/theme';
import { api, useAction, useApi } from '../../lib/api';
import { counted } from '../../shared/driving';
import { money, prettyWhen } from '../../shared/rules';
import { WithBusiness } from '../../ui/business';
import { dayName, dayOf, hmFull } from '../../ui/day';
import { Btn, Chips, Empty, Head, Loading, Notice, Page, Pair, Problem, Row, Sheet, T, Tag, useWide, Wrap } from '../../ui/kit';
import { BOOKING } from '../../ui/order';
import { promised, Trips, type Booking } from '../../ui/trips';

function List() {
  const { data, error, reload } = useApi<{ shopZip: string; bookings: Booking[] }>('/business/bookings'), a = useAction(), wide = useWide(), [no, setNo] = useState(''), [show, setShow] = useState('open');
  if (error && !data) return <Problem error={error} retry={reload} />;
  if (!data) return <Loading tall />;
  const live = (b: Booking) => ['requested', 'accepted', 'out'].includes(b.status), list = data.bookings.filter((b) => (show === 'open' ? live(b) : !live(b)));
  const act = (id: string, action: string) => a.run(() => api(`/business/bookings/${id}`, { body: { action } })).then(() => { setNo(''); void reload(); });
  // While a driver is on a trip, finishing it is up to them.
  const driven = (b: Booking, leg: string) => b.runs.some((r) => r.leg === leg && ['taken', 'loaded', 'arrived'].includes(r.status));
  return <Wrap style={{ gap: 40 }}><Chips value={show} onChange={setShow} options={[{ id: 'open', label: 'Open' }, { id: 'past', label: 'Past' }]} />{a.error ? <Notice tone="bad">{a.error}</Notice> : null}
    {list.length ? list.map((b) => { const drivers = promised(b), cost = drivers > 0; return <View key={b.id} style={{ borderTopWidth: 2, borderTopColor: c.rule, paddingTop: 26, flexDirection: wide ? 'row' : 'column', gap: wide ? 64 : 24 }}>
      <View style={{ flex: wide ? 1 : undefined, gap: 14 }}>
        <T v="h1" level={2} style={wide ? { fontSize: 46, lineHeight: 54 } : { fontSize: 36, lineHeight: 44 }}>{b.lines.map(counted).join(', ')}</T>
        <Row><Tag tone={b.status === 'requested' ? 'tan' : BOOKING[b.status][1]}>{b.status === 'requested' ? 'Needs your yes' : b.status === 'out' ? 'With the customer' : b.status === 'paid_out' ? 'Paid out' : BOOKING[b.status][0]}</Tag><T>{dayName(b.startAt)}, {hmFull(b.startAt)} to {dayOf(b.endAt) === dayOf(b.startAt) ? '' : `${dayName(b.endAt)}, `}{hmFull(b.endAt)}</T></Row>
        <T color={c.soft}>{b.customer}, order {b.number}{b.isTest ? ' (test)' : ''}. {b.how === 'delivery' ? (b.address ? `Deliver to ${b.address}.` : `Delivery in ${b.city ?? 'North Texas'}.`) : 'Customer picks up.'}{b.phone ? ` Call ${b.phone}.` : ''}</T>
        {b.status === 'requested' && <>{b.confirmBy && <T color={c.soft}>Answer by {prettyWhen(b.confirmBy)}, or the customer is refunded.</T>}<Row><Btn kind="navy" busy={a.busy} onPress={() => act(b.id, 'accept')}>Accept booking</Btn><Btn kind="danger" onPress={() => setNo(b.id)}>Decline</Btn></Row></>}
        {['accepted', 'out', 'returned', 'paid_out'].includes(b.status) && <Trips b={b} shopZip={data.shopZip} reload={reload} />}
        {b.status === 'accepted' && !driven(b, 'out') && <Btn small kind="navy" busy={a.busy} onPress={() => act(b.id, 'handed_over')}>{b.how === 'delivery' ? 'Mark as delivered' : 'Mark as picked up'}</Btn>}{b.status === 'out' && !driven(b, 'back') && <Btn small kind="navy" busy={a.busy} onPress={() => act(b.id, 'returned')}>Mark as returned</Btn>}{b.status === 'returned' && <T color={c.soft}>Your payout goes out a day after the return.</T>}
      </View>
      <View style={{ width: wide ? 360 : undefined, gap: 10 }}><View><T color={c.soft}>{cost ? 'You keep' : 'You get'}</T><T v="h1" level={3} style={{ fontVariant: ['tabular-nums'] }}>{money(b.payoutCents - drivers)}</T></View>
        <Pair label="Customer paid, before tax" value={money(b.grossCents)} />{b.feeCents > 0 && <Pair label={`Venue 44 fee, ${Math.round(b.feeRate * 100)}%`} value={`-${money(b.feeCents)}`} />}{b.cardCostCents > 0 && <Pair label="Card costs" value={`-${money(b.cardCostCents)}`} />}{cost && <Pair label="Drivers" value={`-${money(drivers)}`} />}</View>
    </View>; }) : <Empty title={show === 'open' ? 'No open bookings' : 'No past bookings'} text={show === 'open' ? 'When a customer pays for your items, it shows here and in your email.' : undefined}>{show === 'open' ? <Btn kind="line" to="/business/items">Check my items</Btn> : null}</Empty>}
    <Sheet open={Boolean(no)} onClose={() => setNo('')} title="Decline this booking?"><T>The customer gets a full refund and we’ll point them to other shops.</T><Row><Btn kind="danger" busy={a.busy} onPress={() => act(no, 'decline')}>Decline and refund</Btn><Btn kind="quiet" onPress={() => setNo('')}>Go back</Btn></Row></Sheet></Wrap>;
}
function Bookings() { return <WithBusiness>{() => <Page footer={false}><Head title="Bookings" text="Accept within 24 hours. Deliver it yourself, or post it to a driver." /><List /></Page>}</WithBusiness>; }

export default onWeb ? KitBookings : Bookings;
