import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { c } from '../../../brand/theme';
import { api, useAction, useApi } from '../../../lib/api';
import { go } from '../../../lib/nav';
import { MERCH_LEAD_DAYS, MERCH_MAX_LINE, MERCH_STATUS } from '../../../shared/merch';
import { addDays, money, prettyDate, todayCentral } from '../../../shared/rules';
import { Btn, Choose, DateField, Empty, Field, Line, Loading, Notice, Page, Pair, Problem, Row, Stepper, T, Toggle, useWide, Wrap } from '../../../ui/kit';
import { Designer, type DesignStatus } from '../../../ui/designer';

type Data = { design: { id: string; status: string; saved: boolean; lines: { variantId: number; label: string; quantity: number }[]; unitCents: number; quotedCents: number; needBy: string | null; product: { slug: string; name: string; priceCents: number } }; variants: { id: number; label: string }[]; designer: boolean };
const colorOf = (label: string) => (label.includes(',') ? label.slice(0, label.lastIndexOf(',')) : label);
const sizeOf = (label: string) => (label.includes(',') ? label.slice(label.lastIndexOf(',') + 1).trim() : label);

export default function MerchDesign() {
  const { id } = useLocalSearchParams<{ id: string }>(), wide = useWide(), a = useAction();
  const { data, error, reload } = useApi<Data>(`/merch/designs/${id}`);
  const [status, setStatus] = useState<DesignStatus>({ valid: false, variantIds: [] }), [saved, setSaved] = useState(false);
  const [qty, setQty] = useState<Record<number, number>>({}), [color, setColor] = useState('');
  const [address, setAddress] = useState(''), [zip, setZip] = useState(''), [needBy, setNeedBy] = useState(''), [note, setNote] = useState(''), [rights, setRights] = useState(false), [done, setDone] = useState<number | null>(null);
  const colors = useMemo(() => [...new Set((data?.variants ?? []).map((v) => colorOf(v.label)))], [data]);
  if (error && !data) return <Page><Problem error={error} retry={reload} /></Page>;
  if (!data) return <Page footer={false}><Loading tall /></Page>;
  const d = data.design, p = d.product, isSaved = saved || d.saved;
  if (d.status === 'cancelled') return <Page><Wrap><Empty title="You cancelled this design"><Btn to={`/merch/${p.slug}`}>Start a new one</Btn></Empty></Wrap></Page>;
  if (d.status !== 'designing' || done !== null) {
    const lines = d.status === 'designing' ? [] : d.lines;
    return <Page><Wrap narrow style={{ paddingTop: 40, gap: 20 }}><T v="h1">{`Your ${p.name.toLowerCase()}`}</T>
      <Notice tone="good"><T>{done !== null ? `Thanks, we have it. At ${money(p.priceCents)} each that’s ${money(done)} before shipping and tax. We’ll check the design and email you a mockup and a final price. Nothing is made until you say yes.` : MERCH_STATUS[d.status]}</T></Notice>
      {lines.map((l) => <Pair key={l.variantId} label={l.label} value={String(l.quantity)} />)}
      {d.needBy ? <T color={c.soft}>Needed by {prettyDate(d.needBy)}.</T> : null}
      <Row><Btn kind="line" to="/merch">Back to event merch</Btn></Row>
    </Wrap></Page>;
  }
  const picked = new Set(status.variantIds), pool = picked.size ? data.variants.filter((v) => picked.has(v.id)) : data.variants.filter((v) => colorOf(v.label) === (color || colors[0]));
  const lines = Object.entries(qty).filter(([, n]) => n > 0).map(([k, n]) => ({ variantId: Number(k), quantity: n }));
  const pieces = lines.reduce((x, l) => x + l.quantity, 0);
  const send = () => void a.run(() => api<{ quotedCents: number }>(`/merch/designs/${d.id}/request`, { body: { lines, address, zip, needBy: needBy || null, note, rights } })).then((r) => { if (r) setDone(r.quotedCents); });
  const drop = () => void a.run(() => api(`/merch/designs/${d.id}`, { method: 'DELETE' })).then((r) => { if (r) go('/merch', 'replace'); });
  return (
    <Page footer={false}><Wrap style={{ paddingTop: 32, gap: 28 }}>
      <View style={{ gap: 6 }}><T v="h1">{`Design your ${p.name.toLowerCase()}`}</T><T color={c.soft}>Upload your art or add words, pick colors and sizes, then press Save. You can come back and change it until you ask for a quote.</T></View>
      {data.designer ? <Designer designId={d.id} onSaved={() => setSaved(true)} onStatus={setStatus} />
        : <Notice><T>The online designer isn’t switched on yet. Tell us what you want and we’ll design it with you.</T><Btn small to={`/start?note=${encodeURIComponent(`Event merch: ${p.name}`)}`}>Ask for a quote</Btn></Notice>}
      {isSaved ? <View style={{ gap: 18, maxWidth: 760 }}><Line /><T v="h2">How many of each</T>
        {!picked.size && colors.length > 1 ? <Choose label="Color" value={color || colors[0]} onChange={setColor} options={colors.map((x) => ({ id: x, label: x }))} /> : null}
        <View style={{ flexDirection: wide ? 'row' : 'column', flexWrap: 'wrap', gap: 14 }}>{pool.slice(0, 40).map((v) => <View key={v.id} style={{ gap: 2, minWidth: 220 }}><T>{picked.size ? v.label : sizeOf(v.label)}</T><Stepper label={v.label} max={MERCH_MAX_LINE} value={qty[v.id] ?? 0} onChange={(n) => setQty({ ...qty, [v.id]: n })} /></View>)}</View>
        <Pair strong label={`${pieces} pieces at ${money(p.priceCents)}`} value={money(pieces * p.priceCents)} />
        <T v="small" color={c.soft}>Before shipping and tax. We confirm the final price by email before anything is made.</T>
        <Field label="Ship to (street address)" value={address} onChangeText={setAddress} autoComplete="street-address" />
        <Field label="ZIP" value={zip} onChangeText={setZip} inputMode="numeric" maxLength={5} style={{ width: 160 }} />
        <DateField label="Need it by (optional)" value={needBy} onChange={setNeedBy} min={addDays(todayCentral(), MERCH_LEAD_DAYS)} />
        <Field label="Anything we should know?" multiline value={note} onChangeText={setNote} placeholder="Names to check, colors to match, who it’s for" />
        <Toggle on={rights} onChange={setRights} label="I made everything in this design, or I have permission to use it. No one else’s logos, characters or photos without their okay." />
        {a.error ? <Notice tone="bad">{a.error}</Notice> : null}
        <Row><Btn busy={a.busy} disabled={!pieces || !rights} onPress={send}>Ask for my quote</Btn><Btn kind="line" onPress={drop}>Delete this design</Btn></Row>
      </View> : <Row><Btn small kind="line" onPress={drop}>Delete this design</Btn></Row>}
    </Wrap></Page>
  );
}
