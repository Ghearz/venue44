import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { c, font, web } from '../../../brand/theme';
import { api, useAction, useApi, type ApiError } from '../../../lib/api';
import { back, go } from '../../../lib/nav';
import { useSession } from '../../../lib/session';
import { counted, vehicleLabel } from '../../../shared/driving';
import { Big, dayName, hm, hmFull, partOfDay } from '../../../ui/day';
import { howLong, loadText, pay, Route, target, useSun, type Place, type Run } from '../../../ui/driver';
import { Btn, Chips, Loading, Notice, Page, Photo, Problem, Row, Sheet, Stage, T, useWide } from '../../../ui/kit';
import { choose } from '../../../ui/upload';
import { ShareBar } from '../../../ui/driveshare';
import { useLive } from '../../../ui/live';
import { LiveMap } from '../../../ui/livemap';
import { web as onWeb } from '../../../brand/theme';
import { RunPage as KitRunPage } from '../../../exp/driver';

const call = (p: string) => void Linking.openURL(`tel:${p.replace(/[^\d+]/g, '')}`);
const directions = (p: Place) => { const to = encodeURIComponent(`${p.address ? `${p.address}, ` : ''}${p.city}, TX ${p.zip}`); void Linking.openURL(Platform.OS === 'ios' ? `https://maps.apple.com/?daddr=${to}` : `https://www.google.com/maps/dir/?api=1&destination=${to}`); };
/** One column, one job. On a computer it sits in the middle of the cloth. */
const Column = ({ children, foot, sun }: { children: React.ReactNode; foot?: React.ReactNode; sun?: boolean }) => {
  const wide = useWide(), bottom = useSafeAreaInsets().bottom;
  const body = <><ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }}>{children}</ScrollView>{foot ? <View style={{ paddingBottom: bottom }}>{foot}</View> : null}</>;
  return wide ? <Stage style={{ flex: 1, alignItems: 'center' }}><View role="main" style={{ width: 480, flex: 1, backgroundColor: sun ? c.white : c.navy }}>{body}</View></Stage> : <View role="main" style={{ flex: 1, backgroundColor: sun ? c.white : c.navy }}>{body}</View>;
};
const Leg = ({ time, title, text }: { time: string; title: string; text: string }) => <View style={{ flexDirection: 'row', gap: 16, paddingVertical: 16, borderTopWidth: 1, borderTopColor: c.night }}><T v="h2" level={3} color={c.cream} style={{ width: 84, fontSize: 28, lineHeight: 30 }}>{time}</T><View style={{ flex: 1, gap: 2 }}><T v="strong" color={c.white} style={{ fontSize: 18 }}>{title}</T><T color={c.onNavy}>{text}</T></View></View>;

function Offer({ r, reload }: { r: Run; reload: () => void }) {
  const a = useAction(), w = useWindowDimensions().width, wide = useWide(), amount = pay(r.payCents), size = Math.min(210, (wide ? 480 : w) * (amount.length > 3 ? 0.4 : 0.5));
  const shop = { time: hm(r.leg === 'out' ? r.loadAt : r.backAt), title: r.leg === 'out' ? `Load at ${r.shop.name}` : `Return to ${r.shop.name}`, text: `${r.shop.city}. ${loadText(r)}` }, host = { time: hm(r.etaAt), title: r.leg === 'out' ? `Deliver in ${r.host.city}` : `Collect in ${r.host.city}`, text: r.leg === 'out' ? 'Set it in place and take one photo' : 'Everything that was dropped off' };
  return <Column foot={<View style={{ padding: 24, paddingTop: 12, gap: 14 }}>{a.error ? <Notice tone="bad">{a.error}</Notice> : null}<View style={{ flexDirection: 'row', gap: 12 }}><Btn kind="cream" onPress={() => back('/driver')} style={{ flex: 1, minHeight: 72 }}>Pass</Btn><Btn busy={a.busy} onPress={() => a.run(() => api(`/driver/runs/${r.id}/take`, { method: 'POST' })).then((x) => x && reload())} style={{ flex: 2, minHeight: 72 }}>Take this run</Btn></View></View>}>
    <Stage style={{ paddingHorizontal: 24, paddingTop: 32, paddingBottom: 24 }}><T v="h3" level={1} color={c.white}>{r.leg === 'out' ? 'Delivery' : 'Pickup'}, {partOfDay(r.arriveAt).replace(/^To/, 'to')}</T><View style={{ flexDirection: 'row', alignItems: 'flex-start', marginLeft: -4 }} accessible accessibilityLabel={`Pays $${amount}`}><Big size={size * 0.5} style={{ marginTop: size * 0.12, marginRight: 6 }}>$</Big><Big size={size}>{amount}</Big></View><T color={c.white} style={{ fontSize: 18, lineHeight: 27 }}>About {howLong(r)}, {Math.max(1, Math.round(r.miles))} miles, 2 stops</T><T color={c.white}>{vehicleLabel(r.vehicle)}{r.crew > 1 ? `, ${r.crew} people` : ''}.{r.isSample ? ' This is a sample run.' : ''}</T></Stage>
    <View style={{ paddingHorizontal: 24, paddingTop: 12 }}>{r.leg === 'out' ? <><Leg {...shop} /><Leg {...host} /></> : <><Leg {...host} /><Leg {...shop} /></>}<T color={c.onNavy} style={{ marginTop: 12 }}>You get the address, gate notes and phone numbers once you take it.</T></View>
  </Column>;
}
function Proof({ r, done, cancel }: { r: Run; done: () => void; cancel: () => void }) {
  const [shot, setShot] = useState<{ form: FormData; uri: string } | null>(null), [state, setState] = useState<'' | 'sending' | 'waiting'>(''), [error, setError] = useState(''), sent = useRef(''), h = Math.min(560, useWindowDimensions().height * 0.46);
  const take = async () => { setError(''); try { const f = await choose(false, true); if (!f) return; f.append('private', '1'); sent.current = ''; setState(''); setShot({ form: f, uri: f.uri ?? '' }); } catch { setError('The camera did not open. Allow it for Venue 44 in your phone’s settings, then try again.'); } };
  // The photo stays on the phone until it is through, because back halls and barns have no signal.
  const send = useCallback(async () => {
    if (!shot) return; setState('sending'); setError('');
    try {
      if (!sent.current) sent.current = (await api<{ id: string }>('/files', { body: shot.form })).id;
      await api(`/driver/runs/${r.id}/step`, { body: { to: 'done', photoId: sent.current } }); done();
    } catch (e) { const code = (e as ApiError).status; if (code === 409) return done(); if (code === 0) return setState('waiting'); setState(''); setError((e as Error).message); }
  }, [shot, r.id, done]);
  useEffect(() => { if (state !== 'waiting') return; const t = setTimeout(send, 8_000); if (web) window.addEventListener('online', send); return () => { clearTimeout(t); if (web) window.removeEventListener('online', send); }; }, [state, send]);
  const first = r.load[0], name = r.load.length > 1 ? 'Everything, set' : first ? `${counted({ ...first, name: first.name.split(',')[0] })}, set` : 'All set';
  return <Column foot={<View style={{ padding: 24, paddingTop: 12, gap: 14 }}>{error ? <Notice tone="bad">{error}</Notice> : state === 'waiting' ? <Notice>No signal. Your photo is saved and sends by itself once you’re back in range. Keep this page open.</Notice> : null}<View style={{ flexDirection: 'row', gap: 12 }}>{shot ? <><Btn kind="cream" disabled={state === 'sending'} onPress={take} style={{ flex: 1, minHeight: 72 }}>Retake</Btn><Btn busy={state === 'sending'} onPress={send} style={{ flex: 2, minHeight: 72 }}>{state === 'waiting' ? 'Try now' : 'Send and finish'}</Btn></> : <><Btn kind="cream" onPress={cancel} style={{ flex: 1, minHeight: 72 }}>Back</Btn><Btn onPress={take} style={{ flex: 2, minHeight: 72 }}>Open camera</Btn></>}</View></View>}>
    <Stage style={{ height: h }}>{shot ? <Photo src={shot.uri} label="Your photo of the setup" style={{ width: '100%', height: '100%' }} /> : null}<View pointerEvents="none" style={{ position: 'absolute', left: 36, right: 36, top: 56, bottom: -4, borderWidth: 3, borderColor: shot ? c.white : c.cream, borderTopLeftRadius: 999, borderTopRightRadius: 999 }} /></Stage>
    <View style={{ padding: 24, gap: 12 }}><T v="h1" style={{ fontSize: 46, lineHeight: 54 }} color={c.cream}>{name}</T><T color={c.onNavy} style={{ fontSize: 18, lineHeight: 27 }}>Fit it all in the frame. The host and {r.shop.name} both see this photo.</T></View>
  </Column>;
}
function Active({ r, reload }: { r: Run; reload: () => void }) {
  const { data: live, reload: reloadLive } = useLive(r.id);
  const a = useAction(), [sun, setSun] = useSun(), [late, setLate] = useState(false), [drop, setDrop] = useState(false), [photo, setPhoto] = useState(false), w = useWindowDimensions().width, wide = useWide();
  const t = target(r), ink = sun ? c.navy : c.white, quiet = sun ? '#566079' : c.onNavy, line = sun ? 'line' : 'cream', canShift = ['taken', 'loaded'].includes(r.status) && !(r.leg === 'back' && r.status === 'loaded'), shifted = Math.round((Date.parse(r.etaAt) - Date.parse(r.arriveAt)) / 60_000);
  // A bump on the road should not move the run on, so each step waits five seconds for an undo.
  const [held, setHeld] = useState(false), step = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!held) return;
    const now = () => step.current?.(), t = setTimeout(now, 5_000), s = AppState.addEventListener('change', (x) => { if (x === 'background') now(); });
    return () => { clearTimeout(t); s.remove(); };
  }, [held]);
  useEffect(() => () => step.current?.(), []);
  const undo = () => { step.current = null; setHeld(false); };
  if (photo) return <Proof r={r} done={reload} cancel={() => setPhoto(false)} />;
  const press = () => { if (t.next === 'done' && r.leg === 'out') return setPhoto(true); step.current = () => { step.current = null; setHeld(false); void a.run(() => api(`/driver/runs/${r.id}/step`, { body: { to: t.next } })).then((x) => x && reload()); }; setHeld(true); };
  const who = t.atShop ? r.shop.name : r.host.name || 'the host', callText = `Call ${who.length > 14 ? 'the shop' : who}`;
  return <Column sun={sun} foot={<View>{held && <View aria-live="polite" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 24, paddingRight: 12, minHeight: 64, backgroundColor: sun ? '#E6EAF2' : '#161D2E' }}><T v="strong" color={ink}>Hit it by accident?</T><Pressable role="button" onPress={undo} style={{ minHeight: 64, paddingHorizontal: 20, justifyContent: 'center' }}><T v="strong" color={sun ? c.navy : c.tan} style={{ fontSize: 18, textDecorationLine: 'underline' }}>Undo</T></Pressable></View>}<Pressable role="button" accessibilityLabel={t.button} disabled={a.busy || held} onPress={press} style={({ pressed }) => ({ minHeight: 112, alignItems: 'center', justifyContent: 'center', backgroundColor: sun ? c.navy : c.tan, opacity: a.busy || held || pressed ? 0.75 : 1 })}><T v="h1" level={3} style={{ fontSize: 46, lineHeight: 56 }} color={sun ? c.white : c.navy}>{held || a.busy ? 'Sending…' : t.button}</T></Pressable></View>}>
    <View style={{ backgroundColor: sun ? '#E6EAF2' : undefined }}>{live ? <LiveMap live={live} height={wide ? 300 : 280} /> : sun ? <Route r={r} sun height={wide ? 240 : 236} /> : <Stage><View><Route r={r} height={wide ? 240 : 236} /></View></Stage>}
      <Pressable role="button" accessibilityLabel="Back to my runs" onPress={() => back('/driver')} style={{ position: 'absolute', left: 20, top: 20, height: 48, paddingHorizontal: 16, flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: sun ? c.white : c.navy }}><Svg width={18} height={18} viewBox="0 0 24 24"><Path d="M15 4l-8 8 8 8" stroke={ink} strokeWidth={2.4} fill="none" /></Svg><T v="strong" color={ink}>Stop {t.stop} of 2</T></Pressable>
      <Pressable role="switch" aria-checked={sun} accessibilityLabel="Bright sun colors" onPress={() => setSun(!sun)} style={{ position: 'absolute', right: 20, top: 20, height: 48, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: sun ? c.white : c.navy }}><T v="strong" color={ink}>{sun ? 'Night colors' : 'Bright sun'}</T></Pressable></View>
    <View style={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 24 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}><Big size={Math.min(116, (wide ? 480 : w) * 0.28)} style={{ flexShrink: 0 }} color={sun ? c.navy : c.cream}>{hm(t.time)}</Big><View style={{ flex: 1, alignItems: 'flex-end', paddingBottom: 16, paddingLeft: 12 }}><T color={ink} style={{ textAlign: 'right' }}>{dayName(t.time)}</T><T color={shifted ? c.tan : ink} style={shifted ? { fontFamily: font.bold, ...(sun ? { color: c.bad } : {}) } : undefined}>{shifted ? `${Math.abs(shifted)} min ${shifted > 0 ? 'late' : 'early'}` : `${Math.max(1, Math.round(r.miles))} miles in all`}</T></View></View>
      <T v="h2" level={1} color={ink} style={{ fontSize: 34, lineHeight: 42 }}>{t.place.address || t.place.name || t.place.city}</T><T color={quiet} style={{ fontSize: 18, lineHeight: 27, marginTop: 4 }}>{[t.place.address && t.atShop ? r.shop.name : '', t.place.city].filter(Boolean).join(', ')}</T>
      {(r.status === 'arrived' ? [1, 0] : [0, 1]).map((x) => x ? (r.note ? <T key="note" color={ink} style={{ fontSize: r.status === 'arrived' ? 20 : 18, lineHeight: 29, marginTop: 10, ...(r.status === 'arrived' ? { fontFamily: font.bold } : {}) }}>{r.note}</T> : null) : <T key="load" color={ink} style={{ fontSize: 18, lineHeight: 27, marginTop: 14 }}>{r.status === 'arrived' && r.leg === 'out' ? `Set in place: ${loadText(r)}` : `${t.atShop && r.leg === 'back' ? 'Bring back' : t.atShop || r.leg === 'back' ? 'Load' : 'Deliver'}: ${loadText(r)}`}</T>)}
      <View style={{ flexDirection: 'row', gap: 12, marginTop: 24 }}><Btn kind={line} onPress={() => directions(t.place)} style={{ flex: 1 }}>Directions</Btn>{t.place.phone ? <Btn kind={line} onPress={() => call(t.place.phone)} style={{ flex: 1 }}>{callText}</Btn> : null}</View>
      {live ? <ShareBar live={live} shop={r.shop.name} reload={reloadLive} sun={sun} /> : null}
      <Row gap={24} style={{ marginTop: 10 }}>{canShift && <Btn small kind={sun ? 'quiet' : 'glow'} onPress={() => setLate(true)}>Change my arrival time</Btn>}{r.status === 'taken' && <Btn small kind={sun ? 'quiet' : 'glow'} onPress={() => setDrop(true)}>Give up this run</Btn>}</Row>
      {a.error && !late && !drop ? <View style={{ marginTop: 14 }}><Notice tone="bad">{a.error}</Notice></View> : null}
    </View>
    <Sheet open={late} onClose={() => setLate(false)} title="When will you get there?"><T>Planned for {hmFull(r.arriveAt)}. The host and the shop see the new time right away.</T><Chips value={String(shifted)} options={[-15, 0, 10, 15, 30, 45, 60].map((m) => ({ id: String(m), label: m < 0 ? `${-m} min early` : m ? `${m} min late` : 'On time' }))} onChange={(m) => void a.run(() => api(`/driver/runs/${r.id}/eta`, { body: { minutes: Number(m) } })).then((x) => { if (x) { setLate(false); reload(); } })} />{a.error ? <Notice tone="bad">{a.error}</Notice> : null}</Sheet>
    <Sheet open={drop} onClose={() => setDrop(false)} title="Give up this run?"><T>It goes back to other drivers, and {r.shop.name} gets an email. Do it early, so someone else has time to take it.</T>{a.error ? <Notice tone="bad">{a.error}</Notice> : null}<Row><Btn kind="danger" busy={a.busy} onPress={() => a.run(() => api(`/driver/runs/${r.id}/release`, { method: 'POST' })).then((x) => { if (x) { setDrop(false); go('/driver', 'replace'); } })}>Give it up</Btn><Btn kind="quiet" onPress={() => setDrop(false)}>Keep it</Btn></Row></Sheet>
  </Column>;
}
const Finished = ({ r }: { r: Run }) => <Column foot={<View style={{ padding: 24 }}><Btn to="/driver" style={{ alignSelf: 'stretch', minHeight: 72 }}>See my runs</Btn></View>}><Stage style={{ padding: 24, paddingTop: 48, flexGrow: 1 }}><T v="h3" level={1} color={c.white}>{r.status === 'missed' ? 'This run was not finished' : r.paid ? 'Paid to you' : 'Done. This is on its way to you'}</T><Big size={190}>{r.status === 'missed' ? '$0' : `$${pay(r.payCents)}`}</Big><T color={c.white} style={{ fontSize: 18, lineHeight: 27 }}>{loadText(r)}, {r.leg === 'out' ? `${r.shop.city} to ${r.host.city}` : `${r.host.city} back to ${r.shop.city}`}.{r.status === 'done' && !r.paid ? ' We pay a day after each run.' : ''}</T>{r.photo && <Photo src={r.photo} label="Your photo of the setup" style={{ height: 320, marginTop: 28 }} />}</Stage></Column>;
function RunPage() {
  const { id } = useLocalSearchParams<{ id: string }>(), { ready } = useSession();
  const { data: r, error, reload } = useApi<Run>(ready && id ? `/driver/runs/${id}` : null);
  if (error && !r) return <Page><Problem error={error} retry={reload} /></Page>;
  if (!r) return <Page footer={false} dark><Loading tall /></Page>;
  return r.status === 'open' ? <Offer r={r} reload={reload} /> : r.status === 'done' || r.status === 'missed' ? <Finished r={r} /> : <Active key={r.status} r={r} reload={reload} />;
}

export default onWeb ? KitRunPage : RunPage;
