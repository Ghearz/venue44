import { useState, type ReactNode } from 'react';
import { Linking, View } from 'react-native';
import { c } from '../brand/theme';
import { api, BASE, useAction, useApi } from '../lib/api';
import { categoryLabel, eventType } from '../shared/catalog';
import { vehicleLabel } from '../shared/driving';
import { money, prettyDate, zipCity } from '../shared/rules';
import { Btn, cents, Check, Chips, dollars, Field, Go, Line, Loading, Notice, Page, Pair, Problem, Row, T, Tag, Toggle, Wrap } from '../ui/kit';
import { MerchAdmin } from '../ui/merch-admin';
import { Upload } from '../ui/upload';

type Biz = { id: string; slug: string; name: string; category: string; city: string; phone: string; email: string | null; status: string; permitNo: string; insuranceDoc: string | null; insuranceExpires: string | null; insuranceVerified: boolean; needsRides: boolean; flags: string[] };
type Job = { id: string; number: number; name: string; optionLabel: string; design: string; brief: string; status: string; artwork: string | null; address: string; email: string | null };
type Prod = { id: string; name: string; section: string; active: boolean; options: { id: string; label: string; priceCents: number; sku?: string }[] };
type Data = { counts: { live: number; waitlist: number; paid: number; orders: number; cents: number }; businesses: Biz[]; reports: { id: string; kind: string; targetId: string; reason: string }[]; prints: Job[]; catalog: Prod[] };
type Dr = { id: string; kind: string; name: string; company: string; phone: string; email: string | null; city: string; vehicle: string; crew: number; status: string; docsVerified: boolean; insuranceExpires: string | null; license: string | null; insurance: string | null };
const file = (p: string) => void Linking.openURL(BASE + p);
type Inq = { id: string; name: string; email: string; phone: string; eventType: string; date: string | null; guests: number | null; zip: string; budgetCents: number | null; needs: string[]; details: string; status: string; staffNote: string; createdAt: string };
type Joined = { id: string; name: string; company?: string; slug?: string; category?: string; city: string; status: string; phone: string; email: string | null; createdAt: string };
type Intake = { events: Inq[]; businesses: Joined[]; drivers: Joined[] };
const STAGE: Record<string, string> = { new: 'New', contacted: 'Contacted', matched: 'Matched', closed: 'Closed' };
const when = (iso: string) => new Date(iso).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
function Request({ r, run }: { r: Inq; run: (p: string, b: object) => void }) {
  const [note, setNote] = useState(r.staffNote);
  const subject = encodeURIComponent(`Your ${eventType(r.eventType).label.toLowerCase()} with Venue 44`);
  return <View style={{ gap: 10 }}><Line /><Row style={{ justifyContent: 'space-between' }}><T v="h3">{r.name}, {eventType(r.eventType).label.toLowerCase()}</T><Tag tone={r.status === 'new' ? 'tan' : r.status === 'closed' ? 'plain' : 'good'}>{STAGE[r.status] ?? r.status}</Tag></Row>
    <T>{[r.date ? prettyDate(r.date) : 'No date yet', r.guests ? `${r.guests} guests` : null, zipCity(r.zip) ?? r.zip, r.budgetCents ? `budget ${money(r.budgetCents)}` : null].filter(Boolean).join(', ')}</T>
    <T>{r.email}{r.phone ? `, ${r.phone}` : ''}. Sent {when(r.createdAt)}.</T>
    {r.needs.length ? <T color={c.soft}>Looking for: {r.needs.map(categoryLabel).join(', ')}</T> : null}
    {r.details ? <T style={{ backgroundColor: c.card, padding: 14 }}>{r.details}</T> : null}
    <Field label="Staff note" multiline value={note} onChangeText={setNote} />
    <Row><Btn small onPress={() => void Linking.openURL(`mailto:${r.email}?subject=${subject}`)}>Email them</Btn>{Object.keys(STAGE).filter((k) => k !== r.status).map((k) => <Btn key={k} small kind="line" onPress={() => run(`intake/${r.id}`, { status: k, note })}>{`Mark ${STAGE[k].toLowerCase()}`}</Btn>)}{note !== r.staffNote && <Btn small kind="line" onPress={() => run(`intake/${r.id}`, { status: r.status, note })}>Save note</Btn>}<Btn small kind="danger" onPress={() => run(`intake/${r.id}`, { status: 'delete' })}>Delete, they asked</Btn></Row></View>;
}
function PrintJob({ j, run }: { j: Job; run: (p: string, b: object) => void }) {
  const [track, setTrack] = useState('');
  return <View style={{ gap: 10 }}><Line /><Row style={{ justifyContent: 'space-between' }}><T v="h3">{j.name}, {j.optionLabel}</T><Tag>{{ file_check: 'Check the file', designing: 'Needs a design', proof: 'With the customer', printing: 'Order and ship' }[j.status] ?? j.status}</Tag></Row><T>Order {j.number}. Ship to {j.address}. {j.email}</T>{j.brief ? <T style={{ backgroundColor: c.card, padding: 14 }}>{j.brief}</T> : null}
    <Row>{j.artwork && <Btn small kind="line" onPress={() => file(j.artwork!)}>Open their file</Btn>}{['designing', 'file_check'].includes(j.status) && <Upload isPrivate label="Send a proof" kind="tan" onDone={(f) => run(`prints/${j.id}`, { status: 'proof', proofId: f.id })} />}{j.status === 'file_check' && <Btn small onPress={() => run(`prints/${j.id}`, { status: 'printing' })}>File is good, print it</Btn>}</Row>
    {j.status === 'printing' && <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-end' }}><Field label="Tracking number" value={track} onChangeText={setTrack} style={{ flex: 1 }} /><Btn small onPress={() => run(`prints/${j.id}`, { status: 'shipped', tracking: track })}>Mark as shipped</Btn></View>}</View>;
}
function Product({ p, save }: { p: Prod; save: (b: object) => void }) {
  const [d, setD] = useState(p);
  return <View style={{ gap: 12 }}><Line /><T v="h3">{p.name}</T><Row style={{ alignItems: 'flex-end' }}>{d.options.map((o, i) => <Field key={o.id} label={o.label} prefix="$" inputMode="decimal" defaultValue={dollars(o.priceCents)} onChangeText={(t) => setD({ ...d, options: d.options.map((x, k) => (k === i ? { ...x, priceCents: cents(t) } : x)) })} style={{ width: 150 }} />)}</Row><Row><Toggle label="On sale" on={d.active} onChange={(active) => setD({ ...d, active })} /><Btn small kind="line" onPress={() => save({ active: d.active, options: d.options })}>Save</Btn></Row></View>;
}
export default function Admin() {
  const { data: d, error, reload } = useApi<Data>('/admin'), drivers = useApi<{ drivers: Dr[] }>('/admin/drivers'), intake = useApi<Intake>('/admin/intake'), a = useAction(), [tab, setTab] = useState('events');
  if (error && !d) return <Page><Problem error={error} retry={reload} /></Page>;
  if (!d) return <Page footer={false}><Loading tall /></Page>;
  const run = (path: string, body: object, method = 'POST') => void a.run(() => api(`/admin/${path}`, { method, body })).then((r) => { if (r) { void reload(); void drivers.reload(); void intake.reload(); } });
  const list = (items: ReactNode[], none: string) => (items.length ? items : <T color={c.soft}>{none}</T>);
  return <Page footer={false}><Wrap narrow style={{ paddingTop: 40, gap: 24 }}><T v="h1">Venue 44 staff</T>
    <View style={{ gap: 8 }}><Pair label="Live businesses" value={String(d.counts.live)} /><Pair label="On a paid plan" value={String(d.counts.paid)} /><Pair label="On the waiting list" value={String(d.counts.waitlist)} /><Pair label="Paid orders" value={`${d.counts.orders}, ${money(d.counts.cents)}`} /></View>
    <Chips value={tab} onChange={setTab} options={[{ id: 'events', label: `Event requests (${intake.data?.events.filter((e) => e.status === 'new').length ?? 0} new)` }, { id: 'joined', label: `New sign-ups (${(intake.data?.businesses.length ?? 0) + (intake.data?.drivers.length ?? 0)})` }, { id: 'businesses', label: `Businesses (${d.businesses.length})` }, { id: 'drivers', label: `Drivers (${drivers.data?.drivers.length ?? 0})` }, { id: 'reports', label: `Reports (${d.reports.length})` }, { id: 'prints', label: `Print jobs (${d.prints.length})` }, { id: 'catalog', label: 'Print prices' }, { id: 'merch', label: 'Merch' }]} />{a.error ? <Notice tone="bad">{a.error}</Notice> : null}
    {tab === 'events' && list((intake.data?.events ?? []).map((r) => <Request key={r.id + r.status + r.staffNote} r={r} run={run} />), intake.error ? intake.error.message : 'No event requests yet.')}
    {tab === 'joined' && <><T color={c.soft}>Everyone who signed up in the last 60 days. Anything that needs a check is also under Businesses or Drivers.</T>{list([...(intake.data?.businesses ?? []).map((b) => ({ ...b, kind: 'Business' })), ...(intake.data?.drivers ?? []).map((x) => ({ ...x, kind: 'Driver' }))].sort((x, y) => y.createdAt.localeCompare(x.createdAt)).map((x) => <View key={x.id} style={{ gap: 6 }}><Line /><Row style={{ justifyContent: 'space-between' }}><T v="h3">{x.company || x.name}</T><Tag tone={x.status === 'live' ? 'good' : x.status === 'suspended' ? 'bad' : 'tan'}>{`${x.kind}, ${{ live: 'live', review: 'waiting for a check', waitlist: 'waiting list', suspended: 'stopped', draft: 'not finished' }[x.status] ?? x.status}`}</Tag></Row><T>{x.category ? `${categoryLabel(x.category)}, ` : ''}{x.city}. {x.email} {x.phone}. Joined {when(x.createdAt)}.</T></View>), 'Nobody new yet.')}</>}
    {tab === 'businesses' && list(d.businesses.map((b) => <View key={b.id} style={{ gap: 10 }}><Line /><Row style={{ justifyContent: 'space-between' }}><Go to={`/b/${b.slug}`}><T v="h3">{b.name}</T></Go><Tag tone={b.status === 'live' ? 'good' : 'tan'}>{b.status === 'live' ? 'Live' : 'Waiting'}</Tag></Row><T>{categoryLabel(b.category)}, {b.city}. {b.email} {b.phone}</T>{b.permitNo ? <T>Taxpayer number {b.permitNo}</T> : null}{b.flags.map((f) => <Check key={f} ok={false}>{f}</Check>)}
      <Row>{b.status === 'review' && <Btn small busy={a.busy} onPress={() => run(`businesses/${b.id}`, { action: 'approve' })}>Approve</Btn>}{b.insuranceDoc && <Btn small kind="line" onPress={() => file(b.insuranceDoc!)}>Open certificate</Btn>}{b.insuranceDoc && !b.insuranceVerified && <Btn small kind="line" onPress={() => run(`businesses/${b.id}`, { action: 'verify_insurance' })}>{`Insurance is good until ${b.insuranceExpires ?? '?'}`}</Btn>}{b.needsRides && <Btn small kind="line" onPress={() => run(`businesses/${b.id}`, { action: 'verify_rides' })}>Ride papers are good</Btn>}<Btn small kind="danger" onPress={() => run(`businesses/${b.id}`, { action: 'suspend' })}>Take down</Btn></Row></View>), 'Nothing to check.')}
    {tab === 'drivers' && list((drivers.data?.drivers ?? []).map((x) => <View key={x.id} style={{ gap: 10 }}><Line /><Row style={{ justifyContent: 'space-between' }}><T v="h3">{x.company || x.name}</T><Tag tone={x.status === 'live' ? 'good' : x.status === 'suspended' ? 'bad' : 'tan'}>{{ live: 'Driving', review: 'Waiting for papers', waitlist: 'Waiting list', suspended: 'Stopped' }[x.status] ?? x.status}</Tag></Row><T>{x.kind === 'company' ? `${x.name}, ${x.crew} people. ` : ''}{vehicleLabel(x.vehicle)}, {x.city}. {x.email} {x.phone}</T><Row>{x.license && <Btn small kind="line" onPress={() => file(x.license!)}>Open license</Btn>}{x.insurance && <Btn small kind="line" onPress={() => file(x.insurance!)}>Open insurance</Btn>}{x.license && x.insurance && !x.docsVerified && <Btn small busy={a.busy} onPress={() => run(`drivers/${x.id}`, { action: 'approve' })}>{`Papers are good until ${x.insuranceExpires ?? '?'}`}</Btn>}{x.status === 'suspended' ? <Btn small kind="line" onPress={() => run(`drivers/${x.id}`, { action: 'restore' })}>Let them drive again</Btn> : <Btn small kind="danger" onPress={() => run(`drivers/${x.id}`, { action: 'suspend' })}>Stop this driver</Btn>}</Row></View>), 'No drivers have signed up yet.')}
    {tab === 'reports' && list(d.reports.map((r) => <View key={r.id} style={{ gap: 10 }}><Line /><T v="h3">{r.kind === 'lead' ? 'Fake lead' : `Reported ${r.kind}`}</T><T>{r.reason}</T><Row><Btn small kind="danger" onPress={() => run(`reports/${r.id}`, { action: 'remove' })}>{r.kind === 'lead' ? 'Agree, give the lead back' : `Remove the ${r.kind}`}</Btn><Btn small kind="line" onPress={() => run(`reports/${r.id}`, { action: 'close' })}>Leave it up</Btn></Row></View>), 'No open reports.')}
    {tab === 'merch' && <MerchAdmin />}
    {tab === 'prints' && list(d.prints.map((j) => <PrintJob key={j.id} j={j} run={run} />), 'No print jobs waiting.')}
    {tab === 'catalog' && <><T color={c.soft}>Set your prices from your 4over cost, then switch each product on.</T>{d.catalog.map((p) => <Product key={p.id} p={p} save={(b) => run(`catalog/${p.id}`, b, 'PUT')} />)}</>}
  </Wrap></Page>;
}
