import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { c } from '../brand/theme';
import { CATEGORIES, PROFILE_FACTS, TIERS, type CategoryId, type TierId } from '../shared/catalog';
import { todayCentral } from '../shared/rules';
import { Btn, Calendar, cents, Chip, Chips, Choose, DateField, dollars, Field, Photo, Row, T, Toggle } from './kit';
import { Upload } from './upload';

export type Draft = { name: string; category: CategoryId; moreCategories: string[]; tagline: string; about: string; phone: string; website: string; zip: string; address: string; radiusMiles: number; minGuests: number | null; maxGuests: number | null; priceFromCents: number | null; priceUnit: string; facts: Record<string, string>; photos: string[]; blockedDates: string[]; deliveryFeeCents: number; offersDelivery: boolean; offersPickup: boolean; permitNo: string; insuranceDocId: string | null; insuranceExpires: string | null };
export const blank: Draft = { name: '', category: 'spaces', moreCategories: [], tagline: '', about: '', phone: '', website: '', zip: '', address: '', radiusMiles: 25, minGuests: null, maxGuests: null, priceFromCents: null, priceUnit: 'event', facts: {}, photos: [], blockedDates: [], deliveryFeeCents: 0, offersDelivery: true, offersPickup: true, permitNo: '', insuranceDocId: null, insuranceExpires: null };
type Props = { d: Draft; set: (x: Partial<Draft>) => void };
const num = (t: string) => Number(t.replace(/\D/g, '')) || null;
const cell = { flexGrow: 1, flexBasis: 150 } as const;
const Cells = ({ children }: { children: React.ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{children}</View>;

export const Basics = ({ d, set }: Props) => <>
  <Field label="Business name" value={d.name} onChangeText={(name) => set({ name })} />
  <View style={{ gap: 8 }}><T v="small">What do you do?</T><Chips value={d.category} onChange={(x) => set({ category: x as CategoryId })} options={CATEGORIES.map((x) => ({ id: x.id, label: x.label }))} /></View>
  <Field label="One line about you" value={d.tagline} maxLength={120} onChangeText={(tagline) => set({ tagline })} placeholder="Brick, big windows and an open floor" />
  <Field label="More about you" multiline value={d.about} onChangeText={(about) => set({ about })} hint="At least two sentences. What you do, and what comes with it." />
  <Cells><Field label="Phone" inputMode="tel" autoComplete="tel" value={d.phone} onChangeText={(phone) => set({ phone })} hint="Shared only after a booking" style={cell} /><Field label="Business ZIP" inputMode="numeric" maxLength={5} value={d.zip} onChangeText={(zip) => set({ zip })} style={cell} /></Cells>
</>;
export const Fit = ({ d, set }: Props) => <>
  <Cells><Field label="Travel up to (miles)" inputMode="numeric" value={String(d.radiusMiles || '')} onChangeText={(t) => set({ radiusMiles: num(t) ?? 0 })} style={cell} /><Field label="Smallest party" inputMode="numeric" value={String(d.minGuests ?? '')} onChangeText={(t) => set({ minGuests: num(t) })} style={cell} /><Field label="Biggest party" inputMode="numeric" value={String(d.maxGuests ?? '')} onChangeText={(t) => set({ maxGuests: num(t) })} style={cell} /></Cells>
  <Cells><Field label="Prices start at" prefix="$" inputMode="decimal" defaultValue={dollars(d.priceFromCents)} onChangeText={(t) => set({ priceFromCents: cents(t) || null })} style={cell} /><Choose label="Per" value={d.priceUnit} onChange={(priceUnit) => set({ priceUnit })} options={['event', 'hour', 'day', 'guest', 'item'].map((x) => ({ id: x, label: x }))} style={cell} /></Cells>
  <T v="small" color={c.soft}>We only send you requests that fit these numbers.</T>
</>;
export const Papers = ({ d, set }: Props) => <>
  <Field label="Texas taxpayer number" inputMode="numeric" maxLength={11} value={d.permitNo} onChangeText={(t) => set({ permitNo: t.replace(/\D/g, '') })} hint="The 11-digit number on your sales tax permit. Leave it blank if you don’t have one." />
  <View style={{ gap: 8 }}><T v="small">Liability insurance certificate{d.category === 'food' ? '' : ' (optional)'}</T><Upload isPrivate pdf label={d.insuranceDocId ? 'Replace certificate' : 'Upload certificate'} onDone={(f) => set({ insuranceDocId: f.id })} /><T v="small" color={c.soft}>{d.insuranceDocId ? 'Certificate received. ' : ''}Only Venue 44 staff can open it.</T></View>
  {d.insuranceDocId && <DateField label="It expires on" value={d.insuranceExpires ?? ''} min={todayCentral()} onChange={(insuranceExpires) => set({ insuranceExpires })} />}
</>;
export const Photos = ({ d, set, tier }: Props & { tier: TierId }) => <>
  <Row gap={12}>{d.photos.map((p, i) => <View key={p} style={{ gap: 4 }}><Photo src={p} shape={i ? 'plain' : 'arch'} label={`Photo ${i + 1}`} style={{ width: 120, height: 130 }} /><Pressable role="button" onPress={() => set({ photos: d.photos.filter((x) => x !== p) })} style={{ minHeight: 44, justifyContent: 'center' }}><T v="small" color={c.blue} style={{ textDecorationLine: 'underline' }}>Remove</T></Pressable></View>)}</Row>
  {d.photos.length < TIERS[tier].photos ? <Upload label="Add a photo" onDone={(f) => set({ photos: [...d.photos, f.url] })} /> : null}<T v="small" color={c.soft}>{d.photos.length} of {TIERS[tier].photos}. The first one is your cover. Use only photos you have the right to share.</T>
</>;
export const More = ({ d, set, tier }: Props & { tier: TierId }) => {
  const [open, setOpen] = useState(false), extra = TIERS[tier].categories - 1;
  return <>
    {extra > 0 && <View style={{ gap: 8 }}><T v="h3">Also show me in</T><Row gap={8}>{CATEGORIES.filter((x) => x.id !== d.category).map((x) => { const on = d.moreCategories.includes(x.id); return <Chip key={x.id} on={on} onPress={() => set({ moreCategories: on ? d.moreCategories.filter((m) => m !== x.id) : d.moreCategories.length < extra ? [...d.moreCategories, x.id] : d.moreCategories })}>{x.label}</Chip>; })}</Row></View>}
    <View style={{ gap: 12 }}><T v="h3">Good to know</T><Cells>{PROFILE_FACTS[d.category].map((k) => <Field key={k} label={k} value={d.facts[k] ?? ''} maxLength={160} onChangeText={(t) => set({ facts: { ...d.facts, [k]: t } })} style={{ flexGrow: 1, flexBasis: 240 }} />)}</Cells></View>
    <Field label={tier === 'listed' ? 'Website (shown on Pro and Premium)' : 'Website'} inputMode="url" autoCapitalize="none" placeholder="https://" value={d.website} onChangeText={(website) => set({ website })} />
    {d.category === 'rentals' || d.moreCategories.includes('rentals') ? <View style={{ gap: 8 }}><T v="h3">Pickup and delivery</T><Toggle label="We deliver" on={d.offersDelivery} onChange={(offersDelivery) => set({ offersDelivery })} />{d.offersDelivery && <Field label="Delivery price" prefix="$" inputMode="decimal" defaultValue={dollars(d.deliveryFeeCents)} onChangeText={(t) => set({ deliveryFeeCents: cents(t) })} style={{ maxWidth: 240 }} />}<Toggle label="Customers can pick up" on={d.offersPickup} onChange={(offersPickup) => set({ offersPickup })} />{d.offersPickup && <Field label="Pickup address" value={d.address} onChangeText={(address) => set({ address })} hint="Shown only once you accept a booking" />}</View> : null}
    <View style={{ gap: 8 }}><T v="h3">Days you’re not free</T><T color={c.soft}>{d.blockedDates.length ? `${d.blockedDates.length} blocked. Requests for those days won’t reach you.` : 'Tap the days you can’t work.'}</T>{open ? <View style={{ maxWidth: 420 }}><Calendar value="" min={todayCentral()} marked={d.blockedDates} onPick={(x) => set({ blockedDates: d.blockedDates.includes(x) ? d.blockedDates.filter((y) => y !== x) : [...d.blockedDates, x] })} /></View> : <Btn small kind="line" onPress={() => setOpen(true)}>Open calendar</Btn>}</View>
  </>;
};
