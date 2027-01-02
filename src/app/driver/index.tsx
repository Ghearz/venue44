import { useEffect } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { c } from '../../brand/theme';
import { useApi } from '../../lib/api';
import { useSession } from '../../lib/session';
import { money } from '../../shared/rules';
import { vehicleLabel } from '../../shared/driving';
import { Big, dayName, hm, hmFull, partOfDay } from '../../ui/day';
import { Checks, loadText, pay, target, WithDriver, type Me, type Run } from '../../ui/driver';
import { Btn, Go, Loading, Page, Problem, Row, Stage, T, useWide, Wrap } from '../../ui/kit';
import { web as onWeb } from '../../brand/theme';
import { Runs as KitRuns } from '../../exp/driver';

function Landing() {
  const wide = useWide(), w = useWindowDimensions().width, { user } = useSession();
  return <Page>
    <Stage><Wrap style={{ paddingTop: wide ? 80 : 44, paddingBottom: wide ? 88 : 48, flexDirection: wide ? 'row' : 'column', gap: wide ? 64 : 36, alignItems: wide ? 'flex-end' : 'stretch', justifyContent: 'space-between' }}>
      <View style={{ gap: 28, maxWidth: wide ? 560 : undefined }}><T v="hero" color={c.cream}>See the pay, miles and time before you take a run</T><T color={c.white} style={{ fontSize: 18, lineHeight: 29 }}>Move chairs, tents and tables between event shops and parties around Frisco. Drive on your own, or send a crew from your company.</T><Row gap={20}><Btn to={user ? '/driver/join' : '/sign-in?next=/driver/join'}>Sign up to drive</Btn><Btn kind="glow" to="/sign-in?next=/driver">I already drive</Btn></Row></View>
      <View><T color={c.white} style={{ fontSize: 18 }}>An example run, Saturday morning</T><Big size={Math.min(330, wide ? w * 0.23 : w * 0.5)}>$148</Big><T color={c.white} style={{ fontSize: 18 }}>34 miles, about 3 hours, cargo van. Each shop sets its own pay.</T></View>
    </Wrap></Stage>
    <Wrap style={{ paddingTop: wide ? 112 : 64, gap: wide ? 88 : 56 }}>
      {([['You see the pay first', 'Every run shows what it pays, the distance, the load and the times. Pass on any of them. Nobody keeps score.'], ['One clock for everyone', 'The host, the shop and you all look at the same arrival time. Running late? Tap once and both of them know.'], ['Photo in, money out', 'Finish a delivery with one photo of the setup. The pay goes to your bank a day later.']] as const).map(([t, x]) => <View key={t} style={{ flexDirection: wide ? 'row' : 'column', gap: wide ? 64 : 12, borderTopWidth: 2, borderTopColor: c.rule, paddingTop: 28 }}><T v="h1" level={2} style={wide ? { width: '50%' } : undefined}>{t}</T><T style={{ fontSize: 19, lineHeight: 30, maxWidth: 480, flexShrink: 1 }}>{x}</T></View>)}
      <View style={{ gap: 14, alignItems: 'flex-start' }}><T v="h2">What you need</T><T style={{ maxWidth: 560 }}>A driver’s license, current vehicle insurance, and a car, van, pickup or box truck. A person checks your papers before your first run.</T></View>
      <View style={{ gap: 14, alignItems: 'flex-start' }}><T v="h2">What a run includes</T><T style={{ maxWidth: 560 }}>You load at the shop, drive, set the items where the host wants them, and take one photo. Pickups go the other way. If your plans change, give the run back before you load, so another driver can take it.</T></View>
    </Wrap>
  </Page>;
}
/** One run in a list. The pay is the headline. */
export function RunRow({ r, next }: { r: Run; next?: boolean }) {
  const wide = useWide(), t = target(r);
  return <Go to={`/driver/run/${r.id}`} label={next ? `${hm(t.time)}, ${t.place.name || t.place.city}` : `$${pay(r.payCents)}, ${partOfDay(r.arriveAt)}, ${r.shop.city} to ${r.host.city}`} style={{ flexDirection: 'row', alignItems: 'center', gap: wide ? 40 : 20, paddingVertical: wide ? 22 : 18, borderTopWidth: 1, borderTopColor: next ? c.tan : c.night }}>
    <Big size={wide ? 84 : 56} color={next ? c.tan : c.cream} style={{ width: wide ? 210 : 122 }}>{next ? hm(t.time) : `$${pay(r.payCents)}`}</Big>
    <View style={{ flex: 1, gap: 3 }}><T v="strong" color={c.white} style={{ fontSize: 18, lineHeight: 26 }}>{next ? (t.atShop ? r.shop.name : r.host.address || r.host.city) : `${dayName(r.arriveAt)}, ${hmFull(r.leg === 'out' ? r.loadAt : r.etaAt)}`}</T><T color={c.onNavy}>{next ? `${partOfDay(r.arriveAt)}. ${r.leg === 'out' ? 'Delivery' : 'Pickup'}, $${pay(r.payCents)}` : `${r.leg === 'out' ? `${r.shop.city} to ${r.host.city}` : `${r.host.city} back to ${r.shop.city}`}, ${Math.max(1, Math.round(r.miles))} miles`}</T><T color={c.onNavy}>{loadText(r)}{r.isSample && !next ? '. Sample' : ''}</T></View>
  </Go>;
}
function Board({ d }: { d: Me }) {
  const { data, error, reload } = useApi<{ active: Run[]; open: Run[]; past: Run[] }>('/driver/runs'), wide = useWide();
  useEffect(() => { const t = setInterval(reload, 45_000); return () => clearInterval(t); }, [reload]);
  if (error && !data) return <Page><Problem error={error} retry={reload} /></Page>;
  if (!data) return <Page footer={false} dark><Loading tall /></Page>;
  const n = data.open.length, first = d.name.split(' ')[0];
  return <Page footer={false} dark>
    <Stage><Wrap style={{ paddingTop: wide ? 72 : 36, paddingBottom: wide ? 48 : 28, gap: 14 }}><T v="hero" level={1} color={c.cream}>{d.status !== 'live' ? `Almost there, ${first}` : data.active.length ? `You’re on, ${first}` : n ? `${n === 1 ? 'One run' : `${n} runs`} near you` : 'No runs right now'}</T><T color={c.white}>{d.status === 'live' ? `${vehicleLabel(d.vehicle)}, up to ${d.radiusMiles} miles from ${d.city}.${d.stats.weekCents ? ` ${money(d.stats.weekCents)} earned in the last seven days.` : ''}` : d.status === 'suspended' ? 'Your runs are on hold. Contact us if you think this is a mistake.' : 'You can take runs as soon as the list below is clear.'}</T></Wrap></Stage>
    <Wrap style={{ gap: 48, paddingTop: 20 }}>
      {d.status !== 'live' && <View style={{ backgroundColor: c.paper, padding: 28, gap: 22 }}><Checks list={d.checks} /><Btn small kind="navy" to="/driver/profile">Fix in my profile</Btn></View>}
      {data.active.length > 0 && <View style={{ gap: 14 }}><T v="h2" color={c.white}>{data.active.length === 1 ? 'Your run' : 'Your runs'}</T><View>{data.active.map((r) => <RunRow key={r.id} r={r} next />)}</View></View>}
      {d.status === 'live' && <View style={{ gap: 14 }}>{data.active.length > 0 && <T v="h2" color={c.white}>{n ? 'Open to take' : 'Nothing else is open'}</T>}{n ? <View>{data.open.map((r) => <RunRow key={r.id} r={r} />)}</View> : <View style={{ gap: 16, alignItems: 'flex-start' }}><T color={c.onNavy} style={{ maxWidth: 480 }}>Shops post most runs early in the week for Friday to Sunday. A wider distance or a bigger vehicle shows you more.</T><Btn small kind="cream" to="/driver/profile">Change my distance</Btn></View>}</View>}
    </Wrap>
  </Page>;
}
function Driver() {
  const { ready, driver } = useSession();
  if (!ready) return <Page footer={false} dark><Loading tall /></Page>;
  return driver ? <WithDriver>{(d) => <Board d={d} />}</WithDriver> : <Landing />;
}

export default onWeb ? KitRuns : Driver;
