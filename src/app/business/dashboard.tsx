import { Linking, View } from 'react-native';
import { c, web } from '../../brand/theme';
import { api, useAction } from '../../lib/api';
import { useSession } from '../../lib/session';
import { TIERS } from '../../shared/catalog';
import { money } from '../../shared/rules';
import { WithBusiness, type Mine } from '../../ui/business';
import { Btn, Check, Go, Head, Line, Notice, Page, Pair, Panel, Row, Split, T, Wrap } from '../../ui/kit';

const open = (url: string) => (web ? location.assign(url) : void Linking.openURL(url));
function Board({ b }: { b: Mine }) {
  const a = useAction(), { meta } = useSession(), t = TIERS[b.tier], s = b.stats, flags = b.checks.filter((x) => x.result === 'flag');
  const todo = [s.fresh && { t: s.fresh === 1 ? '1 new request needs a quote' : `${s.fresh} new requests need a quote`, to: '/business/leads', go: 'Answer' }, s.waiting && { t: s.waiting === 1 ? '1 paid booking is waiting for your yes' : `${s.waiting} paid bookings are waiting for your yes`, to: '/business/bookings', go: 'Review' }, !b.photos.length && { t: 'Add photos so customers can see your work', to: '/business/profile', go: 'Add photos' }].filter(Boolean) as { t: string; to: string; go: string }[];
  const other = b.tier === 'premium' ? null : b.tier === 'listed' ? TIERS.pro : TIERS.premium;
  // What the same month would have cost on the next plan up, so nobody upgrades at a loss.
  const nextCost = other ? other.monthly + (other.id === 'premium' ? Math.round(s.grossCents * 1.0825 * 0.029) : Math.round(s.grossCents * other.feeRate)) : 0, save = other ? s.feeCents + t.monthly - nextCost : 0;
  return (
    <Page><Head title={b.name} text={b.status === 'live' ? `Live in ${b.city} on the ${t.name} plan.` : b.status === 'waitlist' ? 'On the waiting list until we open in your area.' : b.status === 'suspended' ? 'Taken off Venue 44. Contact us if you think this is a mistake.' : 'Not live yet.'}><Row><Btn small kind="cream" to={`/b/${b.slug}`}>See my page</Btn></Row></Head>
      <Wrap><Split side={<View style={{ gap: 20 }}>
        <Panel><T v="h2">This month</T><Pair label="Requests" value={t.leads === Infinity ? String(s.month) : `${s.month} of ${t.leads + b.leadCredits}`} /><Pair label="Quotes won" value={money(s.wonCents)} /><Pair label="Rental bookings" value={money(s.grossCents)} /><Pair label="Venue 44 fee" value={s.feeCents ? `-${money(s.feeCents)}` : '$0'} /><Line /><Pair strong label="You earn" value={money(s.monthCents)} /></Panel>
        {web && other && (s.limited > 0 || save > 0) && <Panel dark><T v="h3" color={c.cream}>{s.limited ? `${s.limited} more ${s.limited === 1 ? 'request' : 'requests'} matched you this month` : `${other.name} would have kept you ${money(save)} more`}</T><T color={c.white}>{s.limited ? 'Listed includes three a month. Pro gets every match.' : 'Based on this month’s bookings, after the plan price.'}</T><Btn small to="/business/membership">Compare plans</Btn></Panel>}
      </View>}>
        {a.error ? <Notice tone="bad">{a.error}</Notice> : null}
        <View style={{ gap: 4 }}><T v="h2">To do</T>{todo.length ? todo.map((x) => <View key={x.t} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: c.line }}><T style={{ flex: 1 }}>{x.t}</T><Btn small to={x.to}>{x.go}</Btn></View>) : <T color={c.soft}>Nothing waiting on you.</T>}</View>
        {b.status !== 'live' && flags.length > 0 && <View style={{ gap: 12 }}><T v="h2">Before you go live</T>{flags.map((x) => <Check key={x.kind} ok={false}>{x.detail}</Check>)}<Btn small kind="line" to="/business/profile">Fix in my profile</Btn></View>}
        <View style={{ gap: 12 }}><T v="h2">Getting paid</T>{b.payoutsReady ? <Check ok>Your bank account is connected</Check> : <><T>{meta.testPayments ? 'Test mode is on, so bookings work without a bank account.' : 'Connect a bank account so customers can book and pay for your rentals. Stripe checks your details and sends the money.'}</T>{!meta.testPayments && <Btn small kind="navy" busy={a.busy} onPress={() => a.run(() => api<{ url: string }>('/business/payouts', { method: 'POST' })).then((r) => r && open(r.url))}>{b.connected ? 'Finish bank setup' : 'Connect my bank'}</Btn>}</>}</View>
        {b.category === 'rentals' && <View style={{ gap: 12 }}><T v="h2">Items</T><T>List what you rent, how many you have, and the price. Customers book open dates on their own.</T><Go to="/business/items"><T color={c.blue} style={{ textDecorationLine: 'underline' }}>Manage my items</T></Go></View>}
      </Split></Wrap>
    </Page>
  );
}
export default function Dashboard() { return <WithBusiness>{(b) => <Board b={b} />}</WithBusiness>; }
