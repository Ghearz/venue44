import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { c } from '../../brand/theme';
import { api, useAction, useApi } from '../../lib/api';
import { go } from '../../lib/nav';
import { lookFor } from '../../brand/look';
import { counted } from '../../shared/driving';
import { addDays, money, prettyDate, todayCentral } from '../../shared/rules';
import { Btn, cents, DateField, dollars, Field, Loading, Notice, Page, Pair, Panel, Photo, Problem, Row, Sheet, Split, T, useEdge, useWide, Wrap } from '../../ui/kit';
import { Big } from '../../ui/day';
import { Room } from '../../ui/room';
import { web as onWeb } from '../../brand/theme';
import { Plan as KitPlan } from '../../exp/host';

type Step = { id: string; key: string; label: string; kind: 'quote' | 'rent' | 'print' | 'task'; target: string; weeks: number; status: 'open' | 'started' | 'done' | 'skipped' };
type Ev = { id: string; type: string; title: string; date: string; guests: number; zip: string; budgetCents: number; spentCents: number; checklist: Step[]; asked: { category: string; status: string; n: number }[]; rented: { category: string | null; name: string; quantity: number; status: string }[]; printed: { slug: string; status: string }[] };
function EventPlan() {
  const { id } = useLocalSearchParams<{ id: string }>(), wide = useWide(), edge = useEdge(), a = useAction();
  const { data: e, error, reload } = useApi<Ev>(id ? `/events/${id}` : null);
  const [local, setLocal] = useState<Record<string, Step['status']>>({}), [own, setOwn] = useState(''), [edit, setEdit] = useState<null | { title: string; date: string; guests: string; zip: string; budget: string }>(null), [gone, setGone] = useState(false), [hidden, setHidden] = useState(false);
  if (error && !e) return <Page><Problem error={error} retry={reload} /></Page>;
  if (!e) return <Page footer={false}><Loading tall /></Page>;
  const steps = e.checklist.map((s) => ({ ...s, status: local[s.id] ?? s.status })), list = steps.filter((s) => s.status !== 'skipped'), done = list.filter((s) => s.status === 'done').length, skipped = steps.length - list.length;
  const mark = (s: Step, status: 'open' | 'done' | 'skipped') => { setLocal((l) => ({ ...l, [s.id]: status })); void a.run(() => api(`/checklist/${s.id}`, { method: 'PATCH', body: { status } })).then((r) => { if (!r) setLocal((l) => ({ ...l, [s.id]: s.status })); }); };
  const note = (s: Step) => {
    if (s.kind === 'quote') { const q = e.asked.filter((x) => x.category === s.target); if (q.some((x) => x.status === 'won')) return 'Booked'; const r = q.find((x) => x.status === 'quoted'); if (r) return r.n === 1 ? '1 quote to compare' : `${r.n} quotes to compare`; if (q.some((x) => x.status === 'new')) return 'Waiting on quotes'; }
    if (s.kind === 'rent') { const r = e.rented.filter((x) => x.category === s.target && (x.category !== 'Tables and chairs' || /table/i.test(x.name) === /table/i.test(s.label))); if (r.length) return r.map((x) => counted(x)).join(', '); }
    if (s.kind === 'print') { const r = e.printed.find((x) => x.slug === s.target); if (r) return r.status === 'proof' ? 'Proof waiting for you' : r.status === 'shipped' ? 'Shipped' : 'In the works'; }
    return '';
  };
  const link = (s: Step): [string, string] | null => s.kind === 'quote' ? (note(s) ? ['See answers', '/inbox'] : ['Find someone', `/find?${new URLSearchParams({ category: s.target, guests: ['spaces', 'food'].includes(s.target) ? String(e.guests) : '', zip: e.zip })}`]) : s.kind === 'rent' ? ['Rent it', `/rentals?category=${encodeURIComponent(s.target)}&guests=${e.guests}`] : s.kind === 'print' ? ['Print it', `/print/${s.target}`] : s.target === 'insurance' ? ['Read more', '/insurance'] : null;
  const today = todayCentral(), days = Math.round((Date.parse(e.date) - Date.parse(today)) / 86_400_000);
  const groups = [{ t: 'Do now', f: (d: string) => d <= today }, { t: 'This month', f: (d: string) => d > today && d <= addDays(today, 30) }, { t: 'Later', f: (d: string) => d > addDays(today, 30) }].map((g) => ({ t: g.t, list: list.filter((s) => s.status !== 'done' && g.f(addDays(e.date, -7 * s.weeks))) }));
  const left = e.budgetCents - e.spentCents;
  const row = (s: Step) => { const on = s.status === 'done', l = link(s), n = note(s), acts = on ? null : <Row gap={8} style={wide ? undefined : { marginTop: 8 }}>{l && <Btn small kind="line" to={l[1]} label={`${l[0]}: ${s.label}`}>{l[0]}</Btn>}<Btn small kind="quiet" label={`Skip ${s.label}`} onPress={() => mark(s, 'skipped')}>Skip</Btn></Row>; return (
    <View key={s.id} style={{ flexDirection: 'row', gap: 14, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: c.line, paddingVertical: 12 }}>
      <Pressable role="checkbox" aria-checked={on} accessibilityState={{ checked: on }} accessibilityLabel={s.label} onPress={() => mark(s, on ? 'open' : 'done')} style={{ width: 44, height: 48, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 28, height: 34, borderTopLeftRadius: 14, borderTopRightRadius: 14, borderWidth: 2, borderColor: on ? c.tan : c.blue, backgroundColor: on ? c.tan : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{on && <Svg width={16} height={16} viewBox="0 0 24 24"><Path d="M4 13l5 5L20 6" stroke={c.onTan} strokeWidth={3.5} fill="none" /></Svg>}</View></Pressable>
      <View style={{ flex: 1, gap: 2 }}><T v="strong" color={on ? c.soft : c.ink}>{s.label}</T>{n ? <T v="small" color={c.good}>{n}</T> : <T v="small" color={c.soft}>{on ? 'Done' : `By ${prettyDate(addDays(e.date, -7 * s.weeks), { month: 'short', day: 'numeric' })}`}</T>}{!wide && acts}</View>
      {wide && acts}
    </View>); };
  return (
    <Page>
      <View style={{ backgroundColor: c.card, flexDirection: 'row', marginBottom: wide ? 72 : 40, minHeight: wide ? 520 : 400 }}>
        <View style={{ flex: 1, paddingHorizontal: edge, paddingTop: 40, paddingBottom: wide ? 48 : 28, justifyContent: 'flex-end', gap: wide ? 12 : 6 }}>
          <Big size={wide ? 300 : Math.min(160, 620 / Math.max(3, String(days).length * 1.9))} color={c.ink} style={{ marginLeft: -4 }}>{days > 0 ? String(days) : days === 0 ? 'Today' : 'Done'}</Big>
          <T v="h2" level={1} style={wide ? { fontSize: 44, lineHeight: 54 } : undefined}>{days > 1 ? 'days to ' : days === 1 ? 'day to ' : ''}{e.title}</T><T>{prettyDate(e.date, { weekday: 'long', month: 'long', day: 'numeric' })}, {e.guests} guests</T>
          <Btn small kind="quiet" onPress={() => setEdit({ title: e.title, date: e.date, guests: String(e.guests), zip: e.zip, budget: dollars(e.budgetCents) })}>Edit details</Btn>
        </View>
        <Photo look={lookFor(e.type)} position="50% 25%" style={{ width: wide ? '44%' : '40%' }} />
      </View>
      <Wrap style={{ gap: 64 }}>
        <Split side={<Panel><T v="h2">Budget</T>{e.budgetCents ? <><Pair label="Total" value={money(e.budgetCents)} /><Pair label="Booked so far" value={money(e.spentCents)} /><Pair strong label={left < 0 ? 'Over by' : 'Left'} value={money(Math.abs(left))} /></> : <T color={c.soft}>Add a budget under “Edit details” to keep track of what’s left.</T>}<T v="small" color={c.soft}>Counts accepted quotes and everything you paid for here.</T></Panel>}>
          <View style={{ gap: 4 }}><T v="h1" level={2}>{done ? `${done} done, ${list.length - done} to go` : `${list.length} steps to go`}</T></View>
          {a.error ? <Notice tone="bad">{a.error}</Notice> : null}
          {groups.map((g) => g.list.length ? <View key={g.t}><T v="h2">{g.t}</T>{g.list.map(row)}</View> : null)}
          {done > 0 && <View><T v="h2">Done</T>{list.filter((s) => s.status === 'done').map(row)}</View>}
          <View style={{ gap: 12 }}><Field label="Add your own step" value={own} onChangeText={setOwn} placeholder="Call Grandma about the cake recipe" />
            <Row><Btn small kind="navy" disabled={!own.trim()} busy={a.busy} onPress={() => a.run(() => api(`/events/${e.id}/checklist`, { body: { label: own } })).then((r) => { if (r) { setOwn(''); void reload(); } })}>Add step</Btn>{skipped > 0 && <Btn small kind="quiet" onPress={() => setHidden(!hidden)}>{hidden ? 'Hide skipped steps' : `Show ${skipped} skipped`}</Btn>}</Row>
            {hidden && steps.filter((s) => s.status === 'skipped').map((s) => <Row key={s.id} style={{ justifyContent: 'space-between' }}><T color={c.soft}>{s.label}</T><Btn small kind="quiet" onPress={() => mark(s, 'open')}>Put it back</Btn></Row>)}</View>
        </Split>
        <Room guests={e.guests} />
      </Wrap>
      <Sheet open={Boolean(edit)} onClose={() => setEdit(null)} title="Event details">{edit && <>
        <Field label="Name" value={edit.title} onChangeText={(title) => setEdit({ ...edit, title })} /><DateField label="Date" value={edit.date} min={addDays(today, 1)} onChange={(date) => setEdit({ ...edit, date })} /><Field label="Guests" inputMode="numeric" value={edit.guests} onChangeText={(guests) => setEdit({ ...edit, guests })} /><Field label="ZIP" inputMode="numeric" maxLength={5} value={edit.zip} onChangeText={(zip) => setEdit({ ...edit, zip })} /><Field label="Budget" prefix="$" inputMode="decimal" value={edit.budget} onChangeText={(budget) => setEdit({ ...edit, budget })} />
        {a.error ? <Notice tone="bad">{a.error}</Notice> : null}
        <Btn busy={a.busy} onPress={() => a.run(() => api(`/events/${e.id}`, { method: 'PATCH', body: { title: edit.title, date: edit.date, guests: Number(edit.guests), zip: edit.zip, budgetCents: cents(edit.budget) } })).then((r) => { if (r) { setEdit(null); void reload(); } })}>Save details</Btn>
        {gone ? <Notice tone="bad"><T>Delete this event and its checklist? Your orders and quotes stay in your account.</T><Row><Btn small kind="danger" onPress={() => a.run(() => api(`/events/${e.id}`, { method: 'DELETE' })).then((r) => r && go('/plan', 'replace'))}>Delete event</Btn><Btn small kind="quiet" onPress={() => setGone(false)}>Keep it</Btn></Row></Notice> : <Btn small kind="quiet" onPress={() => setGone(true)}>Delete this event</Btn>}</>}
      </Sheet>
    </Page>
  );
}

export default onWeb ? KitPlan : EventPlan;
