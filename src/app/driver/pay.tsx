import { Linking, useWindowDimensions, View } from 'react-native';
import { c, web } from '../../brand/theme';
import { api, useAction, useApi } from '../../lib/api';
import { useSession } from '../../lib/session';
import { money } from '../../shared/rules';
import { Big, dayName } from '../../ui/day';
import { loadText, pay, WithDriver, type Me, type Run } from '../../ui/driver';
import { Btn, Check, Go, Loading, Notice, Page, Pair, Panel, Split, Stage, T, useWide, Wrap } from '../../ui/kit';

const open = (url: string) => (web ? location.assign(url) : void Linking.openURL(url));
function Money({ d }: { d: Me }) {
  const wide = useWide(), w = useWindowDimensions().width, a = useAction(), { meta } = useSession(), runs = useApi<{ past: Run[] }>('/driver/runs');
  return <Page footer={false}>
    <Stage style={{ marginBottom: wide ? 64 : 40 }}><Wrap style={{ paddingTop: wide ? 72 : 40, paddingBottom: wide ? 56 : 32 }}><T v="h3" level={1} color={c.white} style={{ fontSize: 20 }}>Earned in the last seven days</T><Big size={Math.min(300, w * (wide ? 0.2 : 0.38))}>{`$${Number(pay(d.stats.weekCents)).toLocaleString('en-US')}`}</Big><T color={c.white} style={{ fontSize: 18 }}>{d.stats.dueCents ? `${money(d.stats.dueCents)} is on its way to you.` : 'Nothing waiting to be paid.'}</T></Wrap></Stage>
    <Wrap><Split side={<View style={{ gap: 40 }}><Panel><Pair label="Runs finished" value={String(d.stats.done)} /><Pair strong label="Earned so far" value={money(d.stats.cents)} /></Panel><Panel><T v="h2">Your bank</T>{d.payoutsReady ? <Check ok>Your bank account is connected</Check> : <><T>{meta.testPayments ? 'Test mode is on, so runs work without a bank account.' : !meta.payoutsOn ? 'Online payments aren’t switched on yet. Once they are, connect a bank account here and Stripe sends your pay.' : 'Connect a bank account so we can pay you. Stripe checks your details and sends the money.'}</T>{!meta.testPayments && meta.payoutsOn && <Btn small kind="navy" busy={a.busy} onPress={() => a.run(() => api<{ url: string }>('/driver/payouts', { method: 'POST' })).then((r) => r && open(r.url))}>{d.connected ? 'Finish bank setup' : 'Connect my bank'}</Btn>}{a.error ? <Notice tone="bad">{a.error}</Notice> : null}</>}</Panel></View>}>
      <View style={{ gap: 12 }}><T v="h2">Finished runs</T>{!runs.data ? <Loading /> : runs.data.past.length ? runs.data.past.map((r) => <Go key={r.id} to={`/driver/run/${r.id}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 20, paddingVertical: 16, borderTopWidth: 1, borderTopColor: c.line }}><View style={{ flex: 1, gap: 2 }}><T v="strong">{r.leg === 'out' ? `${r.shop.city} to ${r.host.city}` : `${r.host.city} back to ${r.shop.city}`}</T><T v="small" color={c.soft}>{dayName(r.arriveAt)}. {loadText(r)}</T></View><View style={{ alignItems: 'flex-end' }}><T v="h2">{r.status === 'missed' ? '$0' : `$${pay(r.payCents)}`}</T><T v="small" color={c.soft}>{r.status === 'missed' ? 'Not finished' : r.paid ? 'Paid' : 'Paid a day after'}</T></View></Go>) : <T color={c.soft}>Your finished runs show up here with what each one paid.</T>}</View>
    </Split></Wrap>
  </Page>;
}
export default function DriverPay() { return <WithDriver>{(d) => <Money d={d} />}</WithDriver>; }
