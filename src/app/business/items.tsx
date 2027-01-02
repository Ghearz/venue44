import { web as onWeb } from '../../brand/theme';
import { Items as KitItems } from '../../exp/vendor';
import { useState } from 'react';
import { View } from 'react-native';
import { c } from '../../brand/theme';
import { api, useAction, useApi } from '../../lib/api';
import { ITEM_CATEGORIES, RIDE_CATEGORIES } from '../../shared/catalog';
import { money } from '../../shared/rules';
import { WithBusiness } from '../../ui/business';
import { Btn, cents, Choose, dollars, Empty, Field, Head, Loading, Notice, Page, Photo, Problem, Row, Sheet, T, Tag, Toggle, Wrap } from '../../ui/kit';
import { Upload } from '../../ui/upload';

type It = { id?: string; name: string; category: string; description: string; priceCents: number; unit: string; quantity: number; bufferHours: number; photo: string; active: boolean };
const fresh: It = { name: '', category: ITEM_CATEGORIES[0], description: '', priceCents: 0, unit: 'each', quantity: 1, bufferHours: 2, photo: '', active: true };
function List() {
  const { data, error, reload } = useApi<{ items: It[]; limit: number | null; ridesVerified: boolean }>('/business/items'), [e, setE] = useState<It | null>(null), a = useAction();
  if (error && !data) return <Problem error={error} retry={reload} />;
  if (!data) return <Loading tall />;
  const set = (x: Partial<It>) => setE((o) => o && { ...o, ...x }), ride = (x: It) => RIDE_CATEGORIES.includes(x.category) && !data.ridesVerified, active = data.items.filter((i) => i.active).length;
  const save = () => a.run(() => { const { name, category, description, priceCents, unit, quantity, bufferHours, photo, active } = e!; return api(`/business/items${e!.id ? `/${e!.id}` : ''}`, { method: e!.id ? 'PUT' : 'POST', body: { name, category, description, priceCents, unit, quantity, bufferHours, photo, active } }); }).then((r) => { if (r) { setE(null); void reload(); } });
  return <Wrap style={{ gap: 20 }}><Row style={{ justifyContent: 'space-between' }}><T>{active} listed{data.limit ? ` of ${data.limit} on your plan` : ''}</T><Btn onPress={() => { a.setError(''); setE(fresh); }}>Add an item</Btn></Row>
    {data.items.length ? data.items.map((i) => <View key={i.id} style={{ flexDirection: 'row', gap: 16, alignItems: 'center', borderTopWidth: 1, borderTopColor: c.line, paddingTop: 16 }}><Photo src={i.photo} style={{ width: 76, height: 76 }} /><View style={{ flex: 1, gap: 4 }}><T v="h3">{i.name}</T><T>{money(i.priceCents)} {i.unit}, {i.quantity} in stock</T>{!i.active ? <Tag>Hidden</Tag> : ride(i) ? <Tag tone="tan">Waiting for our safety check</Tag> : null}</View><Btn small kind="line" label={`Edit ${i.name}`} onPress={() => { a.setError(''); setE(i); }}>Edit</Btn></View>) : <Empty title="Nothing listed yet" text="Add your first item with a photo, a price and how many you have." />}
    <Sheet open={Boolean(e)} onClose={() => setE(null)} title={e?.id ? 'Edit item' : 'Add an item'}>{e && <>
      <Field label="Name" value={e.name} onChangeText={(name) => set({ name })} /><Choose label="Kind" value={e.category} options={ITEM_CATEGORIES.map((x) => ({ id: x, label: x }))} onChange={(category) => set({ category })} />
      {ride(e) && <Notice>Bounce houses need a state sticker, a current inspection and insurance. We’ll email you to check them, and customers can book once that’s done.</Notice>}
      <View style={{ flexDirection: 'row', gap: 12 }}><Field label="Price" prefix="$" inputMode="decimal" defaultValue={dollars(e.priceCents)} onChangeText={(t) => set({ priceCents: cents(t) })} style={{ flex: 1 }} /><Choose label="Charged" value={e.unit} options={[{ id: 'each', label: 'each' }, { id: 'per event', label: 'per event' }]} onChange={(unit) => set({ unit })} style={{ flex: 1 }} /></View>
      <View style={{ flexDirection: 'row', gap: 12 }}><Field label="How many you have" inputMode="numeric" value={String(e.quantity || '')} onChangeText={(t) => set({ quantity: Number(t.replace(/\D/g, '')) || 0 })} style={{ flex: 1 }} /><Field label="Hours between rentals" inputMode="numeric" value={String(e.bufferHours)} onChangeText={(t) => set({ bufferHours: Number(t.replace(/\D/g, '')) || 0 })} style={{ flex: 1 }} /></View>
      <Field label="Description" multiline value={e.description} onChangeText={(description) => set({ description })} />{e.photo ? <Photo src={e.photo} style={{ height: 180 }} /> : null}<Upload label={e.photo ? 'Change photo' : 'Add a photo'} onDone={(f) => set({ photo: f.url })} />
      {e.id && <Toggle label="Show this to customers" on={e.active} onChange={(active) => set({ active })} />}{a.error ? <Notice tone="bad">{a.error}</Notice> : null}<Btn busy={a.busy} onPress={save}>Save item</Btn></>}</Sheet></Wrap>;
}
function Items() { return <WithBusiness>{() => <Page footer={false}><Head title="Items" text="What customers can book from you, and how many are on the shelf." /><List /></Page>}</WithBusiness>; }

export default onWeb ? KitItems : Items;
