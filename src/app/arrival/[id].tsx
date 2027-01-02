import { web as onWeb } from '../../brand/theme';
import { ArrivalPage as KitArrivalPage } from '../../exp/order';
import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { Linking, useWindowDimensions, View } from 'react-native';
import { c } from '../../brand/theme';
import { useApi } from '../../lib/api';
import { counted } from '../../shared/driving';
import { prettyWhen } from '../../shared/rules';
import { Big, dayName, hm, hmFull, partOfDay, Stops, type Stop } from '../../ui/day';
import { LivePanel, useLive } from '../../ui/live';
import { Btn, Loading, Page, Pair, Photo, Problem, Row, Split, Stage, T, useWide, Wrap } from '../../ui/kit';

type Trip = { id: string; leg: 'out' | 'back'; status: string; arriveAt: string; etaAt: string; loadAt: string; backAt: string; loadedAt: string | null; arrivedAt: string | null; doneAt: string | null; photo: string | null; driver: { name: string; company: string; vehicle: string; phone: string } | null };
type Arrival = { id: string; orderId: string; status: string; startAt: string; endAt: string; shop: { name: string; slug: string; city: string; phone: string }; address: string; lines: { name: string; quantity: number }[]; runs: Trip[] };
/** The live map, once the driver is on the way to the host. */
function Watch({ id, who }: { id: string; who: string }) {
  const { data } = useLive(id), wide = useWide();
  return data ? <LivePanel live={data} who={who} height={wide ? 380 : 300} /> : null;
}
/** The host's side of the shared clock. */
function ArrivalPage() {
  const { id } = useLocalSearchParams<{ id: string }>(), wide = useWide(), w = useWindowDimensions().width;
  const { data: a, error, reload } = useApi<Arrival>(id ? `/arrivals/${id}` : null);
  useEffect(() => { const t = setInterval(reload, 30_000); return () => clearInterval(t); }, [reload]);
  if (error && !a) return <Page><Problem error={error} retry={reload} /></Page>;
  if (!a) return <Page footer={false}><Loading tall /></Page>;
  const out = a.runs.find((r) => r.leg === 'out'), back = a.runs.find((r) => r.leg === 'back');
  const moving = [out, back].find((r) => r && ['taken', 'loaded', 'arrived'].includes(r.status));
  const delivered = Boolean(out?.doneAt) || ['out', 'returned', 'paid_out'].includes(a.status), finished = ['returned', 'paid_out'].includes(a.status);
  const time = finished ? back?.doneAt ?? a.endAt : delivered ? back?.etaAt ?? a.endAt : out?.etaAt ?? a.startAt;
  const late = out && !delivered ? Math.round((Date.parse(out.etaAt) - Date.parse(out.arriveAt)) / 60_000) : 0;
  const first = a.lines[0], what = a.lines.length > 1 ? 'Your rentals' : first ? `Your ${first.name.toLowerCase()}${first.quantity > 1 && !/s$/.test(first.name) ? 's' : ''}` : 'Your rentals', many = a.lines.length > 1 || (first?.quantity ?? 1) > 1;
  const who = (r?: Trip) => r?.driver?.name ?? a.shop.name, live = [out, back].find((r) => r?.driver?.phone), call = live?.driver?.phone || a.shop.phone, callName = live?.driver?.name ?? a.shop.name;
  const say = finished ? 'All finished. Everything is back at the shop.' : delivered ? 'Leave everything where it is. It gets collected for you.' : out?.status === 'arrived' ? `${who(out)} is there now, setting up.` : out?.status === 'loaded' ? 'On the road now. Nothing you need to do.' : a.status === 'requested' ? `Waiting for ${a.shop.name} to confirm.` : 'Nothing you need to do.';
  const stops: Stop[] = [
    { time: hm(out?.loadedAt ?? out?.loadAt ?? a.startAt), title: `Loaded in ${a.shop.city}`, text: a.lines.map(counted).join(', '), done: Boolean(out?.loadedAt) || delivered },
    { time: hm(out?.arrivedAt ?? out?.etaAt ?? a.startAt), title: a.address || 'At your event', text: out?.driver ? `${who(out)} sets it in place` : `Delivered by ${a.shop.name}`, done: Boolean(out?.arrivedAt) || delivered },
    ...(out ? [{ time: out.doneAt ? hm(out.doneAt) : '', title: out.photo ? 'In place' : 'A photo, sent to you', text: out.photo ? 'The photo is below' : 'So you don’t have to wait by the door', done: Boolean(out.doneAt) }] : []),
    { time: hm(back?.etaAt ?? a.endAt), title: 'Picked up', text: `${dayName(back?.etaAt ?? a.endAt)}, by ${who(back)}`, done: finished },
  ].filter((s, i) => out || i > 0);
  return (
    <Page>
      <Stage style={{ marginBottom: wide ? 72 : 40 }}><Wrap style={{ paddingTop: wide ? 88 : 56, paddingBottom: wide ? 72 : 36, gap: 8 }}>
        <View aria-live="polite" style={{ gap: 8 }}><T v="h3" level={1} color={c.white} style={{ fontSize: wide ? 24 : 19, lineHeight: wide ? 34 : 28 }}>{finished ? 'Picked up' : delivered ? `${partOfDay(time)}, we collect ${many ? 'them' : 'it'} at` : `${partOfDay(time)}, ${what.charAt(0).toLowerCase() + what.slice(1)} ${many ? 'arrive' : 'arrives'} at`}</T>
        <Big size={Math.min(360, w * (wide ? 0.27 : 0.42))}>{hm(time)}</Big>
        {late !== 0 && <T v="strong" color={c.tan} style={{ fontSize: 18, lineHeight: 28 }}>{Math.abs(late)} minutes {late > 0 ? 'later' : 'earlier'} than planned. It was {hm(out!.arriveAt)}.</T>}
        <T color={c.white} style={{ fontSize: 18, lineHeight: 28 }}>{say}</T></View>
      </Wrap></Stage>
      <Wrap><Split side={<View style={{ gap: 16 }}>{a.lines.map((l, i) => <Pair key={i} label={l.name} value={String(l.quantity)} />)}<Pair label="From" value={a.shop.name} /><Pair label="Yours until" value={prettyWhen(a.endAt)} /><Row style={{ marginTop: 12 }}>{call ? <Btn kind="navy" onPress={() => Linking.openURL(`tel:${call.replace(/[^\d+]/g, '')}`)}>{`Call ${callName}`}</Btn> : null}{live?.driver?.phone ? <Btn kind="line" onPress={() => Linking.openURL(`sms:${live.driver!.phone.replace(/[^\d+]/g, '')}`)}>{`Text ${callName}`}</Btn> : null}<Btn kind="line" to={`/orders/${a.orderId}`}>See the order</Btn></Row></View>}>
        {moving ? <Watch id={moving.id} who={moving.driver?.name ?? 'Your driver'} /> : null}
        <Stops stops={stops} />
        {out?.photo && <View style={{ gap: 14 }}><Photo src={out.photo} label="Everything in place at your event" style={{ aspectRatio: wide ? 1.4 : 0.9 }} /><T color={c.soft}>Taken by {who(out)} at {hmFull(out.doneAt!)}</T></View>}
      </Split></Wrap>
    </Page>
  );
}

export default onWeb ? KitArrivalPage : ArrivalPage;
