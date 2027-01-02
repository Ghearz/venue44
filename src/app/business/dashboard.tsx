import { web as onWeb } from '../../brand/theme';
import { Desk as KitDesk } from '../../exp/vendor';
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { c, font, web } from '../../brand/theme';
import { api, useAction, useApi } from '../../lib/api';
import { useSession } from '../../lib/session';
import { categoryLabel, TIERS } from '../../shared/catalog';
import { counted } from '../../shared/driving';
import { addDays, centralToUtc, money, prettyDate, todayCentral } from '../../shared/rules';
import { WithBusiness, type Mine } from '../../ui/business';
import { dayOf, hm } from '../../ui/day';
import { Btn, Calendar, Check, Go, Loading, Notice, Page, Pair, Panel, Sheet, Stage, T, useEdge, useWide } from '../../ui/kit';
import { promised, type Booking } from '../../ui/trips';

const open = (url: string) => (web ? location.assign(url) : void Linking.openURL(url));
type Lead = { id: string; status: string; quoteCents: number | null; customer: string; category: string; details: string; date: string; guests: number; city: string; budgetCents: number };
const FROM = 6, TO = 24, HOURS = ['6 AM', '9 AM', 'Noon', '3 PM', '6 PM', '9 PM'];
const name = (b: Booking) => { const l = b.lines[0]; return b.lines.length > 1 ? `${l.name} and ${b.lines.length - 1} more` : l.quantity > 1 ? counted(l) : l.name; };
/** One booking across the day: out, in use, back. */
function lane(b: Booking, day: string) {
  const zero = centralToUtc(day, '00:00').getTime(), at = (iso: string) => (Date.parse(iso) - zero) / 3_600_000, pct = (h: number) => Math.min(100, Math.max(0, ((h - FROM) / (TO - FROM)) * 100));
  const out = b.runs.find((r) => r.leg === 'out' && r.status !== 'missed'), back = b.runs.find((r) => r.leg === 'back' && r.status !== 'missed'), start = at(out?.etaAt ?? b.startAt), end = at(back?.etaAt ?? b.endAt), deliver = b.how === 'delivery';
  const who = (r?: typeof out) => (r ? r.driver?.name ?? 'Driver wanted' : deliver ? 'You drive' : 'Customer');
  const bars = [{ a: out ? at(out.loadAt) : start - 1.5, b: start, t: deliver ? 'Out' : 'Ready', s: who(out), bg: out?.driver || !deliver ? c.ink : c.blue, ink: c.white }, { a: start, b: end, t: `${b.customer}, ${b.city ?? 'pickup'}`, s: end > TO ? 'Stays overnight' : `Until ${hm(back?.etaAt ?? b.endAt)}`, bg: c.cream, ink: c.ink }, { a: end, b: back ? at(back.backAt) : end + 1.5, t: 'Back', s: who(back), bg: back?.driver || !deliver ? c.ink : c.blue, ink: c.white }];
  // Short trips are drawn wide enough to read, over the edge of the long bar.
  const MIN = 9.5, [o, use, k] = bars.map((x) => ({ ...x, left: pct(x.a), width: pct(x.b) - pct(x.a) }));
  const go = { ...o, left: Math.max(0, Math.min(o.left, o.left + o.width - MIN)), width: Math.max(MIN, o.width) }, home = { ...k, left: Math.min(k.left, 100 - MIN), width: Math.max(MIN, k.width) };
  return [use, ...(o.width > 0 ? [go] : []), ...(k.width > 0 ? [home] : [])].filter((x) => x.width > 0.8);
}
function Board({ b }: { b: Mine }) {
  const a = useAction(), { meta } = useSession(), wide = useWide(), pad = useEdge(), t = TIERS[b.tier], s = b.stats, flags = b.checks.filter((x) => x.result === 'flag');
  const book = useApi<{ bookings: Booking[] }>('/business/bookings'), asks = useApi<{ leads: Lead[] }>('/business/leads'), [pick, setPick] = useState(''), [cal, setCal] = useState(false);
  const other = b.tier === 'premium' ? null : b.tier === 'listed' ? TIERS.pro : TIERS.premium;
  // What the same month would have cost on the next plan up, so nobody upgrades at a loss.
  const nextCost = other ? other.monthly + (other.id === 'premium' ? Math.round(s.grossCents * 1.0825 * 0.029) : Math.round(s.grossCents * other.feeRate)) : 0, save = other ? s.feeCents + t.monthly - nextCost : 0;
  if (!book.data || !asks.data) return <Page footer={false}><Loading tall /></Page>;
  const today = todayCentral(), jobs = book.data.bookings.filter((x) => ['accepted', 'out', 'returned', 'paid_out'].includes(x.status)), won = asks.data.leads.filter((l) => l.status === 'won');
  const on = (d: string) => ({ jobs: jobs.filter((x) => dayOf(x.startAt) <= d && dayOf(x.endAt) >= d), won: won.filter((l) => l.date === d) });
  const busy = [...new Set([...jobs.flatMap((x) => [dayOf(x.startAt), dayOf(x.endAt)]), ...won.map((l) => l.date)])].filter((d) => d >= today).sort(), day = pick || busy[0] || today, now = on(day), total = now.jobs.length + now.won.length;
  const earn = now.jobs.filter((x) => dayOf(x.startAt) === day).reduce((n, x) => n + x.payoutCents - promised(x), 0) + now.won.reduce((n, l) => n + (l.quoteCents ?? 0), 0);
  const waiting = book.data.bookings.filter((x) => x.status === 'requested'), fresh = asks.data.leads.filter((l) => l.status === 'new'), n = waiting.length + fresh.length;
  const Step = ({ d, label }: { d: number; label: string }) => <Pressable role="button" accessibilityLabel={label} onPress={() => setPick(addDays(day, d))} style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: c.rule, marginLeft: d > 0 ? -2 : 0 }}><Svg width={20} height={20} viewBox="0 0 24 24"><Path d={d < 0 ? 'M15 4l-8 8 8 8' : 'M9 4l8 8-8 8'} stroke={c.ink} strokeWidth={2.4} fill="none" /></Svg></Pressable>;
  const ask = (key: string, to: string, title: string, sub: string, price: string) => <Go key={key} to={to} label={`${title}, ${price}`} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 20, paddingVertical: 18, borderTopWidth: 1, borderTopColor: c.night }}><View style={{ flex: 1, gap: 2 }}><T v="strong" color={c.white} style={{ fontSize: 18 }} numberOfLines={2}>{title}</T><T color={c.white}>{sub}</T></View><T v="h2" level={3} color={c.cream}>{price}</T></Go>;
  const first = waiting[0] ? '/business/bookings' : fresh[0] ? `/business/leads/${fresh[0].id}` : '';
  // On a phone, people waiting for an answer come before the calendar.
  const lead = !wide && n > 0, rail = (
      <Stage style={{ width: wide ? 440 : undefined, paddingHorizontal: wide ? 44 : pad, paddingTop: wide ? 56 : 32, paddingBottom: wide ? 64 : 32, gap: 28 }}>
        <View style={{ gap: 12 }}><T v="h1" level={2} color={c.cream} style={{ fontSize: 48, lineHeight: 57 }}>{n === 0 ? 'Nothing waiting on you' : n === 1 ? 'One answer needed' : `${n} answers needed`}</T><T color={c.white}>{n ? 'They all fit your dates, distance and price.' : 'New requests show up here and in your email.'}</T></View>
        {n > 0 && <View>{waiting.slice(0, 3).map((x) => ask(x.id, '/business/bookings', `${name(x)}, paid`, `${x.customer}, ${x.city ?? 'pickup'}, ${prettyDate(dayOf(x.startAt), { month: 'short', day: 'numeric' })}`, money(x.payoutCents)))}{fresh.slice(0, 4).map((l) => ask(l.id, `/business/leads/${l.id}`, `${categoryLabel(l.category)} for ${l.guests}`, `${l.customer}, ${l.city}, ${prettyDate(l.date, { month: 'short', day: 'numeric' })}`, money(l.budgetCents)))}</View>}
        {first ? <Btn to={first} style={{ alignSelf: 'stretch' }}>Answer the first one</Btn> : null}
        {web && other && (s.limited > 0 || save > 0) && <View style={{ gap: 12, borderTopWidth: 1, borderTopColor: c.night, paddingTop: 24 }}><T v="h3" color={c.cream}>{s.limited ? `${s.limited} more ${s.limited === 1 ? 'request' : 'requests'} matched you this month` : `${other.name} would have kept you ${money(save)} more`}</T><T color={c.white}>{s.limited ? 'Listed includes three a month. Pro gets every match.' : 'Based on this month’s bookings, after the plan price.'}</T><Btn small kind="cream" to="/business/membership">Compare plans</Btn></View>}
      </Stage>
  );
  return (
    <Page footer={false}><View style={{ flexDirection: wide ? 'row' : 'column', alignItems: 'stretch', marginBottom: -48, flexGrow: 1 }}>
      {lead && rail}
      <View style={{ flex: wide ? 1 : undefined, minWidth: 0, paddingHorizontal: pad, paddingTop: wide ? 56 : 36, paddingBottom: 72, gap: 40 }}>
        {b.status !== 'live' && <View style={{ gap: 14, backgroundColor: c.card, padding: 28 }}><T v="h2">{b.status === 'waitlist' ? 'You’re on the waiting list' : b.status === 'suspended' ? 'Your page is off Venue 44' : 'Before you go live'}</T>{b.status === 'suspended' ? <T>Contact us if you think this is a mistake.</T> : flags.map((x) => <Check key={x.kind} ok={false}>{x.detail}</Check>)}<Btn small kind="navy" to="/business/profile">Fix in my profile</Btn></View>}
        <View style={{ gap: wide ? 12 : 8 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}><T>{b.name}</T><View style={{ flexDirection: 'row' }}><Step d={-1} label="Day before" /><Step d={1} label="Day after" /></View></View>
          <T v="hero" level={1} style={wide ? { fontSize: 132, lineHeight: 148 } : { fontSize: 76, lineHeight: 86 }}>{day === today ? 'Today' : prettyDate(day, { weekday: 'long' })}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 20 }}><T color={c.soft} style={{ fontSize: 19, lineHeight: 29 }}>{prettyDate(day, { month: 'long', day: 'numeric' })}. {total ? `${total === 1 ? 'One job' : `${total} jobs`}${earn ? `, ${money(earn)} to you` : ''}.` : 'Nothing booked.'}</T><Btn small kind="quiet" onPress={() => setCal(true)}>Pick a day</Btn></View>
        </View>
        {now.jobs.length > 0 && (wide ? <View>
          <View aria-hidden style={{ flexDirection: 'row', paddingLeft: 168, paddingBottom: 8 }}>{HOURS.map((h) => <T key={h} v="small" color={c.soft} style={{ flex: 1 }}>{h}</T>)}</View>
          {now.jobs.map((x) => <Go key={x.id} to="/business/bookings" label={`${name(x)} for ${x.customer}`} style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: c.line, minHeight: 96 }}><View style={{ width: 168, justifyContent: 'center', paddingRight: 16 }}><T v="strong">{name(x)}</T></View><View style={{ flex: 1, flexDirection: 'row' }}>{HOURS.map((h) => <View key={h} style={{ flex: 1, borderLeftWidth: 1, borderLeftColor: c.card }} />)}
            {lane(x, day).map((k, i) => <View key={i} style={{ position: 'absolute', top: 10, bottom: 10, left: `${k.left}%`, width: `${k.width}%`, backgroundColor: k.bg, paddingHorizontal: 12, paddingVertical: 10, overflow: 'hidden' }}><T v="strong" numberOfLines={1} color={k.ink}>{k.t}</T>{k.width > 13 && <T v="small" numberOfLines={1} color={k.ink}>{k.s}</T>}</View>)}</View></Go>)}<View style={{ height: 1, backgroundColor: c.line }} />
        </View> : <View>{now.jobs.flatMap((x) => { const out = x.runs.find((r) => r.leg === 'out' && r.status !== 'missed'), back = x.runs.find((r) => r.leg === 'back' && r.status !== 'missed'); return [dayOf(x.startAt) === day && { at: out?.etaAt ?? x.startAt, t: `${name(x)}, out`, s: `${x.customer}, ${x.city ?? ''}. ${x.how !== 'delivery' ? 'Customer picks up' : out ? out.driver?.name ?? 'Waiting for a driver' : 'You drive'}`, id: x.id + 'o' }, dayOf(x.endAt) === day && { at: back?.etaAt ?? x.endAt, t: `${name(x)}, back`, s: `${x.customer}, ${x.city ?? ''}. ${x.how !== 'delivery' ? 'Customer brings it' : back ? back.driver?.name ?? 'Waiting for a driver' : 'You drive'}`, id: x.id + 'b' }].filter(Boolean) as { at: string; t: string; s: string; id: string }[]; }).sort((p, q) => p.at.localeCompare(q.at)).map((e) => <Go key={e.id} to="/business/bookings" style={{ flexDirection: 'row', gap: 18, paddingVertical: 16, borderTopWidth: 1, borderTopColor: c.line }}><T v="h2" level={3} style={{ width: 84 }}>{hm(e.at)}</T><View style={{ flex: 1 }}><T v="strong">{e.t}</T><T color={c.soft}>{e.s}</T></View></Go>)}</View>)}
        {now.won.map((l) => <Go key={l.id} to={`/business/leads/${l.id}`} style={{ borderLeftWidth: 4, borderLeftColor: c.tan, paddingLeft: 20, paddingVertical: 4, gap: 2 }}><T v="h2" level={3}>{l.guests} guests in {l.city}</T><T color={c.soft}>{l.customer}. {l.details}</T></Go>)}
        {!total && <T color={c.soft} style={{ maxWidth: 480 }}>{busy.length ? `Your next job is ${prettyDate(busy.find((d) => d > day) ?? busy[0], { weekday: 'long', month: 'long', day: 'numeric' })}.` : 'Paid bookings and jobs you win land here, hour by hour.'}</T>}
        {a.error ? <Notice tone="bad">{a.error}</Notice> : null}
        <View style={{ flexDirection: wide ? 'row' : 'column', gap: wide ? 64 : 40, marginTop: wide ? 40 : 8 }}>
          <Panel style={{ flex: wide ? 1 : undefined }}><T v="h2">This month</T><Pair label="Requests" value={t.leads === Infinity ? String(s.month) : `${s.month} of ${t.leads + b.leadCredits}`} /><Pair label="Quotes won" value={money(s.wonCents)} /><Pair label="Rental bookings" value={money(s.grossCents)} /><Pair label="Venue 44 fee" value={s.feeCents ? `-${money(s.feeCents)}` : '$0'} /><Pair strong label="You earn" value={money(s.monthCents)} /></Panel>
          <Panel style={{ flex: wide ? 1 : undefined }}><T v="h2">Getting paid</T>{b.payoutsReady ? <Check ok>Your bank account is connected</Check> : <><T>{meta.testPayments ? 'Test mode is on, so bookings work without a bank account.' : !meta.payoutsOn ? 'Online payments aren’t switched on yet. Quote jobs are paid directly to you.' : 'Connect a bank account so customers can book and pay for your rentals. Stripe checks your details and sends the money.'}</T>{!meta.testPayments && meta.payoutsOn && <Btn small kind="navy" busy={a.busy} onPress={() => a.run(() => api<{ url: string }>('/business/payouts', { method: 'POST' })).then((r) => r && open(r.url))}>{b.connected ? 'Finish bank setup' : 'Connect my bank'}</Btn>}</>}{!b.photos.length && <T>Your page has no photos yet, and customers choose with their eyes.</T>}<Btn small kind="line" to={b.photos.length ? `/b/${b.slug}` : '/business/profile'}>{b.photos.length ? 'See my page' : 'Add photos'}</Btn></Panel>
        </View>
      </View>
      {!lead && rail}
      <Sheet open={cal} onClose={() => setCal(false)} title="Pick a day"><Calendar value={day} marked={busy} onPick={(d) => { setPick(d); setCal(false); }} /><T v="small" style={{ fontFamily: font.medium }}>Marked days have something booked.</T></Sheet>
    </View></Page>
  );
}
function Dashboard() { return <WithBusiness>{(b) => <Board b={b} />}</WithBusiness>; }

export default onWeb ? KitDesk : Dashboard;
