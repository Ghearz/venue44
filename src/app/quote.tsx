import { web as onWeb } from '../brand/theme';
import { Quote as KitQuote } from '../exp/shop';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { c } from '../brand/theme';
import { api, useAction, useApi } from '../lib/api';
import { useCart } from '../lib/cart';
import { useSession } from '../lib/session';
import { categoryLabel, LAUNCH_ZIP } from '../shared/catalog';
import { addDays, money, todayCentral, type FitCheck } from '../shared/rules';
import type { Biz } from '../ui/cards';
import { Btn, cents, Check, Choose, DateField, dollars, Empty, Field, Line, Loading, Notice, Page, Panel, Row, Split, T, Wrap } from '../ui/kit';

type Result = { businessId: string; name: string; ok: boolean; checks: FitCheck[] };
type Ev = { id: string; title: string; date: string; guests: number; zip: string };
function Quote() {
  const p = useLocalSearchParams<{ category: string; ids: string; event?: string }>(), { user } = useSession(), cart = useCart(), a = useAction();
  const ids = useMemo(() => (p.ids ?? '').split(',').filter(Boolean), [p.ids]);
  const biz = useApi<{ businesses: Biz[] }>(ids.length ? `/businesses?ids=${ids.join(',')}` : null), events = useApi<{ events: Ev[] }>(user ? '/events' : null);
  const [eventId, setEvent] = useState(p.event ?? ''), [date, setDate] = useState(''), [guests, setGuests] = useState(''), [zip, setZip] = useState(LAUNCH_ZIP), [budget, setBudget] = useState(0), [details, setDetails] = useState(''), [res, setRes] = useState<Result[] | null>(null), [sent, setSent] = useState<{ sent: number; held: number } | null>(null);
  const ev = events.data?.events.find((e) => e.id === eventId);
  useEffect(() => { if (ev) { setDate(ev.date); setGuests(String(ev.guests)); setZip(ev.zip); } }, [ev]);
  const ready = Boolean(date && Number(guests) > 0 && /^\d{5}$/.test(zip) && budget > 0);
  const ask = { category: p.category, date, guests: Number(guests), zip, budgetCents: budget, businessIds: ids }, key = ready ? JSON.stringify(ask) : '';
  const [err, setErr] = useState('');
  useEffect(() => { if (!key) { setRes(null); return; } let live = true; const t = setTimeout(() => api<{ results: Result[] }>('/requests/check', { body: JSON.parse(key) }).then((r) => { if (live) { setRes(r.results); setErr(''); } }, (e) => live && setErr(e.message)), 350); return () => { live = false; clearTimeout(t); }; }, [key]);
  if (!ids.length) return <Page><Wrap><Empty title="Pick who to ask first" text="Choose up to four businesses of the same kind."><Btn to="/find">Find vendors</Btn></Empty></Wrap></Page>;
  if (sent) return <Page key="sent"><Wrap><Empty title={sent.sent === 1 ? 'Your request is on its way' : `Sent to ${sent.sent} businesses`} text="You’ll get an email as each one answers. Quotes and messages wait in your inbox."><Row><Btn to="/inbox">Open inbox</Btn><Btn kind="line" to={eventId ? `/plan/${eventId}` : '/plan'}>Back to my event</Btn></Row></Empty></Wrap></Page>;
  const n = res?.filter((r) => r.ok).length ?? 0;
  const send = () => a.run(() => api<{ sent: number; held: number }>('/requests', { body: { ...ask, eventId: eventId || null, details } })).then((r) => { if (r) { cart.clearCompare(); setSent(r); } });
  return (
    <Page><Wrap style={{ paddingTop: 40, gap: 28 }}><T v="h1">Ask for {ids.length === 1 ? 'a quote' : 'quotes'}</T>
      <Split side={<Panel><T v="h2">Is it a fit?</T>{err ? <Notice tone="bad">{err}</Notice> : !ready ? <T color={c.soft}>Fill in the date, guests, ZIP and budget, and we’ll check each business against them: open that day, close enough, the right size and the right price.</T> : !res ? <Loading /> : res.map((r) => <View key={r.businessId} style={{ gap: 8 }}><Line /><T v="strong">{r.name}</T>{r.checks.map((x) => <Check key={x.key} ok={x.ok}>{x.text}</Check>)}{!r.ok && <T v="small" color={c.soft}>We won’t send this one, so nobody’s time is wasted.</T>}</View>)}{ready && res && !res.length && <T>None of these businesses are taking requests right now.</T>}</Panel>}>
        <View style={{ gap: 20 }}>
          <T v="h3">{biz.data ? biz.data.businesses.map((b) => b.name).join(', ') : categoryLabel(p.category)}</T>
          {events.data && events.data.events.length > 0 && <Choose label="Which event is this for?" value={eventId} onChange={setEvent} options={[{ id: '', label: 'Not one of my events' }, ...events.data.events.map((e) => ({ id: e.id, label: e.title }))]} />}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}><DateField label="Date" value={date} min={addDays(todayCentral(), 1)} onChange={setDate} style={{ flexGrow: 1, flexBasis: 160 }} /><Field label="Guests" inputMode="numeric" value={guests} onChangeText={setGuests} style={{ flexGrow: 1, flexBasis: 100 }} /><Field label="Event ZIP" inputMode="numeric" maxLength={5} value={zip} onChangeText={setZip} style={{ flexGrow: 1, flexBasis: 100 }} /></View>
          <Field label={`Budget for ${categoryLabel(p.category).toLowerCase()}`} prefix="$" inputMode="decimal" defaultValue={dollars(budget)} onChangeText={(t) => setBudget(cents(t))} hint="Businesses see this, so they can tell you straight away if they can do it." />
          <Field label="What do you need?" multiline value={details} onChangeText={setDetails} placeholder="Times, style, anything they should know" />
          {a.error ? <Notice tone="bad">{a.error}</Notice> : null}
          {user ? <Btn busy={a.busy} disabled={!n || details.trim().length < 10} onPress={send}>{n > 1 ? `Send to ${n} businesses` : 'Send request'}</Btn> : <Btn to={`/sign-in?next=${encodeURIComponent(`/quote?category=${p.category}&ids=${p.ids}`)}`}>Sign in to send</Btn>}
          <T v="small" color={c.soft}>{budget ? `You’re not paying ${money(budget)} now. ` : ''}Your email and phone stay hidden until you accept a quote.</T>
        </View>
      </Split>
    </Wrap></Page>
  );
}

export default onWeb ? KitQuote : Quote;
