import { useState } from 'react';
import { Linking, View } from 'react-native';
import { c } from '../brand/theme';
import { api, useAction, useApi } from '../lib/api';
import { money, prettyDate } from '../shared/rules';
import { Btn, cents, dollars, Field, Line, Loading, Notice, Pair, Row, T, Tag, Toggle } from './kit';

type D = { id: string; status: string; email: string; name: string; lines: { variantId: number; label: string; quantity: number }[]; unitCents: number; quotedCents: number; costCents: number | null; address: string; zip: string; needBy: string | null; note: string; templateId: number | null; printfulOrderId: string | null; rightsAt: string | null; mockups: string[]; product: { name: string } };
type P = { id: string; slug: string; name: string; priceCents: number; active: boolean; fromCents: number };
type Data = { designs: D[]; products: P[]; printful: { canDesign: boolean; canOrder: boolean } };

function Design({ d, done }: { d: D; done: () => void }) {
  const a = useAction(), [est, setEst] = useState<{ costCents: number; shippingCents: number; taxCents: number; totalCents: number; marginCents: number } | null>(null);
  const act = (action: string) => a.run(() => api(`/admin/merch/${d.id}`, { body: { action } }));
  const n = d.lines.reduce((x, l) => x + l.quantity, 0);
  return <View style={{ gap: 10 }}><Line /><Row style={{ justifyContent: 'space-between' }}><T v="h3">{`${n} × ${d.product.name}`}</T><Tag tone={d.status === 'sent' ? 'good' : 'tan'}>{d.status === 'sent' ? `Printful draft ${d.printfulOrderId ?? ''}` : 'Quote them'}</Tag></Row>
    <T>{d.name || d.email}, {d.email}. Ship to {d.address}, {d.zip}.{d.needBy ? ` Needed by ${prettyDate(d.needBy)}.` : ''}</T>
    {d.lines.map((l) => <Pair key={l.variantId} label={l.label} value={String(l.quantity)} />)}
    <Pair strong label={`Our price, ${money(d.unitCents)} each`} value={money(d.quotedCents)} />
    {est ? <><Pair label="Printful items" value={money(est.costCents)} /><Pair label="Printful shipping" value={money(est.shippingCents)} /><Pair label="Printful tax" value={money(est.taxCents)} /><Pair strong label="Our margin before shipping" value={money(est.marginCents)} /></> : d.costCents ? <Pair label="Printful total, last check" value={money(d.costCents)} /> : null}
    {d.note ? <T style={{ backgroundColor: c.mist, padding: 14 }}>{d.note}</T> : null}
    <T v="small" color={c.soft}>{d.rightsAt ? 'They confirmed they may use everything in the design.' : 'No rights confirmation.'} Printful design {d.templateId}. Designs made here don’t show on printful.com, so make mockups to see it, check for other people’s logos, and attach them to your quote email.</T>
    {d.mockups.length ? <Row>{d.mockups.map((u, i) => <Btn key={u} small kind="line" onPress={() => void Linking.openURL(u)}>{`Mockup ${i + 1}`}</Btn>)}</Row> : null}
    {a.error ? <Notice tone="bad">{a.error}</Notice> : null}
    {d.status === 'requested' ? <Row>
      <Btn small kind="line" busy={a.busy} onPress={() => void act('mockup').then((r) => r && done())}>{d.mockups.length ? 'Make mockups again' : 'Make mockups'}</Btn>
      <Btn small kind="line" busy={a.busy} onPress={() => void act('estimate').then((r: any) => r && setEst(r))}>Check Printful’s cost</Btn>
      <Btn small busy={a.busy} onPress={() => void act('send').then((r) => r && done())}>They approved, send as a Printful draft</Btn>
      <Btn small kind="line" onPress={() => void Linking.openURL(`mailto:${d.email}?subject=${encodeURIComponent(`Your ${d.product.name.toLowerCase()} from Venue 44`)}`)}>Email them</Btn>
      <Btn small kind="danger" onPress={() => void act('cancel').then((r) => r && done())}>Cancel</Btn>
    </Row> : <T color={c.soft}>Waiting on printful.com: open the draft, check it, and confirm it there to print. Confirming charges Venue 44’s Printful card.</T>}
  </View>;
}
function Price({ p, done }: { p: P; done: () => void }) {
  const a = useAction(), [price, setPrice] = useState(p.priceCents), [on, setOn] = useState(p.active);
  return <View style={{ gap: 10 }}><Line /><T v="h3">{p.name}</T>{p.fromCents ? <T v="small" color={c.soft}>Printful’s base cost starts near {money(p.fromCents)}, before back prints, larger sizes and shipping.</T> : null}
    <Row style={{ alignItems: 'flex-end' }}><Field label="Each" prefix="$" inputMode="decimal" defaultValue={dollars(p.priceCents)} onChangeText={(t) => setPrice(cents(t))} style={{ width: 150 }} /><Toggle label="On sale" on={on} onChange={setOn} /><Btn small kind="line" busy={a.busy} onPress={() => void a.run(() => api(`/admin/merch/products/${p.id}`, { method: 'PUT', body: { priceCents: price, active: on } })).then((r) => r && done())}>Save</Btn></Row>
    {a.error ? <Notice tone="bad">{a.error}</Notice> : null}</View>;
}
export function MerchAdmin() {
  const { data, error, reload } = useApi<Data>('/admin/merch');
  if (error && !data) return <Notice tone="bad">{error.message}</Notice>;
  if (!data) return <Loading />;
  return <View style={{ gap: 18 }}>
    {!data.printful.canOrder || !data.printful.canDesign ? <Notice><T>{[!data.printful.canDesign && 'Hosts can’t design yet: PRINTFUL_EDM_TOKEN is not set.', !data.printful.canOrder && 'Cost checks and drafts are off: PRINTFUL_TOKEN is not set.'].filter(Boolean).join(' ')}</T></Notice> : null}
    <T v="h2">Quote requests</T>
    {data.designs.length ? data.designs.map((d) => <Design key={d.id + d.status} d={d} done={reload} />) : <T color={c.soft}>No merch requests yet.</T>}
    <T v="h2">Merch prices</T>
    {data.products.map((p) => <Price key={p.id + p.priceCents + p.active} p={p} done={reload} />)}
  </View>;
}
