import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { c } from '../brand/theme';
import { useApi } from '../lib/api';
import { store } from '../lib/store';
import { counted, nextStep, VEHICLES, type Leg, type RunStatus, type Vehicle } from '../shared/driving';
import { todayCentral } from '../shared/rules';
import { Btn, Check, Chips, DateField, Empty, Field, Loading, Page, Problem, T, useWide, Wrap } from './kit';
import { Upload } from './upload';

export type Place = { name: string; city: string; zip: string; address: string; phone: string };
export type Run = { id: string; leg: Leg; status: RunStatus; payCents: number; vehicle: Vehicle; crew: number; miles: number; arriveAt: string; etaAt: string; loadAt: string; backAt: string; doneAt: string | null; paid: boolean; isTest: boolean; isSample: boolean; load: { name: string; quantity: number }[]; photo: string | null; shop: Place; host: Place; note: string };
export type DriverForm = { kind: 'solo' | 'company'; name: string; company: string; phone: string; zip: string; radiusMiles: number; vehicle: Vehicle; crew: number; licenseDocId: string | null; insuranceDocId: string | null; insuranceExpires: string | null };
export type Me = DriverForm & { id: string; status: 'live' | 'review' | 'waitlist' | 'suspended'; city: string; connected: boolean; payoutsReady: boolean; docsVerified: boolean; checks: { kind: string; result: string; detail: string }[]; stats: { done: number; cents: number; weekCents: number; dueCents: number } };
export const blankDriver: DriverForm = { kind: 'solo', name: '', company: '', phone: '', zip: '', radiusMiles: 25, vehicle: 'van', crew: 1, licenseDocId: null, insuranceDocId: null, insuranceExpires: null };
/** Solo is one person; a company says how many it can send. */
export const driverBody = (d: DriverForm): DriverForm => ({ kind: d.kind, name: d.name.trim(), company: d.kind === 'company' ? d.company.trim() : '', phone: d.phone, zip: d.zip, radiusMiles: d.radiusMiles, vehicle: d.vehicle, crew: d.kind === 'solo' ? 1 : Math.max(1, d.crew), licenseDocId: d.licenseDocId, insuranceDocId: d.insuranceDocId, insuranceExpires: d.insuranceExpires });

export const loadText = (r: Pick<Run, 'load'>) => r.load.map(counted).join(', ');
export const pay = (cents: number) => String(Math.round(cents / 100));
/** From the first stop to the last, in words. */
export const howLong = (r: Run) => { const end = r.leg === 'out' ? Date.parse(r.etaAt) + 30 * 60_000 : Date.parse(r.backAt), m = Math.max(15, (end - Date.parse(r.loadAt)) / 60_000), q = Math.round(m / 15), h = Math.floor(q / 4), rest = (q % 4) * 15; return [h && `${h} ${h === 1 ? 'hour' : 'hours'}`, rest && `${rest} minutes`].filter(Boolean).join(' '); };
/** Where the driver is headed now, and what the one big button does when they get there. */
export function target(r: Run) {
  const next = nextStep(r.leg, r.status), atShop = r.leg === 'out' ? r.status === 'taken' : r.status === 'loaded';
  const place = atShop ? r.shop : r.host, stop = r.status === 'taken' ? 1 : 2;
  return { next, atShop, place, stop, time: atShop ? (r.leg === 'out' ? r.loadAt : r.backAt) : r.etaAt,
    button: next === 'loaded' ? 'Loaded' : next === 'arrived' ? 'Arrived' : r.leg === 'out' ? 'Take the photo' : 'Back at the shop' };
}

/** Loads the signed-in driver, and points everyone else the right way. */
export function WithDriver({ children }: { children: (d: Me, reload: () => Promise<void>) => ReactNode }) {
  const { data, error, reload } = useApi<Me>('/driver');
  if (error && !data) return <Page>{error.status === 404 ? <Wrap><Empty title="Sign up to drive first" text="It’s free, and takes about three minutes."><Btn to="/driver/join">Get started</Btn></Empty></Wrap> : <Problem error={error} retry={reload} />}</Page>;
  return data ? <>{children(data, reload)}</> : <Page footer={false}><Loading tall /></Page>;
}

/** Bright-sun colors, kept on this phone. */
export function useSun() {
  const [sun, setSun] = useState(false);
  useEffect(() => { void store.get<boolean>('sun').then((v) => v && setSun(true)); }, []);
  return [sun, (v: boolean) => { setSun(v); void store.set('sun', v); }] as const;
}

const LINE = 'M64 300 C64 216 150 262 204 250 S286 234 326 234';
/** Not a map: the trip as one line, filled in as it goes. Directions open in the driver's own maps app. */
export function Route({ r, sun, height = 300 }: { r: Run; sun?: boolean; height?: number }) {
  const ink = sun ? c.navy : c.cream, under = sun ? '#C9CFDC' : 'rgba(241,221,181,.28)';
  const shop = { x: 64, y: 300 }, pin = (x: number, y: number, on: boolean) => <Path d={`M${x - 24} ${y}V${y - 30}a24 24 0 0 1 48 0V${y}z`} fill={on ? c.tan : sun ? '#fff' : c.navy} stroke={on ? c.tan : ink} strokeWidth={3} />;
  const fromShop = r.leg === 'out', onShop = target(r).atShop && r.status !== 'done';
  return <Svg aria-hidden width="100%" height={height} viewBox="0 84 390 246" preserveAspectRatio="xMidYMid meet">
    <Path d={LINE} stroke={under} strokeWidth={10} fill="none" />
    {(fromShop ? r.status !== 'taken' : r.status === 'loaded' || r.status === 'done') && <Path d={LINE} stroke={ink} strokeWidth={10} fill="none" />}
    {onShop ? pin(shop.x, shop.y + 6, true) : <Circle cx={shop.x} cy={shop.y} r={13} fill={sun ? '#fff' : c.navy} stroke={ink} strokeWidth={5} />}
    {pin(326, 240, !onShop)}
  </Svg>;
}

export function DriverFields({ d, set }: { d: DriverForm; set: (x: Partial<DriverForm>) => void }) {
  const wide = useWide(), company = d.kind === 'company', num = (t: string) => Number(t.replace(/\D/g, '')) || 0;
  return <>
    <View style={{ gap: 12 }}><T v="strong">Who’s driving?</T><Chips value={d.kind} onChange={(k) => set({ kind: k as 'solo' })} options={[{ id: 'solo', label: 'Just me' }, { id: 'company', label: 'A moving or delivery company' }]} /></View>
    {company && <Field label="Company name" autoComplete="organization" value={d.company} onChangeText={(x) => set({ company: x })} />}
    <View style={{ flexDirection: wide ? 'row' : 'column', gap: 24 }}><Field label={company ? 'Your name' : 'Your full name'} autoComplete="name" value={d.name} onChangeText={(name) => set({ name })} style={wide ? { flex: 1 } : undefined} /><Field label="Phone for the day of a run" inputMode="tel" autoComplete="tel" value={d.phone} onChangeText={(phone) => set({ phone })} style={wide ? { flex: 1 } : undefined} /></View>
    <View style={{ flexDirection: 'row', gap: 24 }}><Field label="ZIP you start from" inputMode="numeric" maxLength={5} value={d.zip} onChangeText={(t) => set({ zip: t.replace(/\D/g, '') })} style={{ flex: 1 }} /><Field label="Miles you’ll drive" inputMode="numeric" value={d.radiusMiles ? String(d.radiusMiles) : ''} onChangeText={(t) => set({ radiusMiles: num(t) })} style={{ flex: 1 }} />{company && <Field label="People you can send" inputMode="numeric" value={d.crew ? String(d.crew) : ''} onChangeText={(t) => set({ crew: num(t) })} style={{ flex: 1 }} />}</View>
    <View style={{ gap: 12 }}><T v="strong">{company ? 'Your biggest vehicle' : 'Your vehicle'}</T><Chips value={d.vehicle} onChange={(v) => set({ vehicle: v as Vehicle })} options={VEHICLES.map((v) => ({ id: v.id, label: v.label }))} /><T color={c.soft}>{VEHICLES.find((v) => v.id === d.vehicle)!.fits}. You see every run that fits in it.</T></View>
  </>;
}
export const DriverPapers = ({ d, set }: { d: DriverForm; set: (x: Partial<DriverForm>) => void }) => <>
  <View style={{ gap: 10 }}><T v="strong">Driver’s license</T><Upload isPrivate pdf label={d.licenseDocId ? 'Replace license' : 'Add a photo of your license'} onDone={(f) => set({ licenseDocId: f.id })} /></View>
  <View style={{ gap: 10 }}><T v="strong">Vehicle insurance</T><Upload isPrivate pdf label={d.insuranceDocId ? 'Replace insurance card' : 'Add your insurance card'} onDone={(f) => set({ insuranceDocId: f.id })} /></View>
  {d.insuranceDocId && <DateField label="Insurance ends on" value={d.insuranceExpires ?? ''} min={todayCentral()} onChange={(insuranceExpires) => set({ insuranceExpires })} />}
  <T v="small" color={c.soft}>Only Venue 44 staff can open these.</T>
</>;
export const Checks = ({ list }: { list: Me['checks'] }) => <View style={{ gap: 12 }}>{list.map((x) => <Check key={x.kind} ok={x.result !== 'flag'}>{x.detail}</Check>)}</View>;
