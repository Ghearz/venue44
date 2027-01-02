import { web as onWeb } from '../brand/theme';
import { Start as KitStart } from '../exp/more';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { c } from '../brand/theme';
import { api, useAction } from '../lib/api';
import { useSession } from '../lib/session';
import { CATEGORIES, EVENT_TYPES, eventType, LAUNCH_ZIP } from '../shared/catalog';
import { addDays, todayCentral, zipCity } from '../shared/rules';
import { Btn, cents, Chip, Chips, DateField, Empty, Field, Go, Notice, Page, Row, T, Toggle, Wrap } from '../ui/kit';

/** "Plan my event": a person at Venue 44 reads it and gets back to them. Works with no account and no businesses listed yet. */
function Start() {
  const p = useLocalSearchParams<{ type?: string; date?: string; guests?: string; zip?: string; need?: string; note?: string }>(), { user } = useSession(), a = useAction();
  const [name, setName] = useState(user?.name ?? ''), [email, setEmail] = useState(user?.email ?? ''), [phone, setPhone] = useState(user?.phone ?? '');
  const [type, setType] = useState(p.type && EVENT_TYPES.some((e) => e.id === p.type) ? p.type : 'wedding'), [date, setDate] = useState(p.date ?? ''), [guests, setGuests] = useState(p.guests ?? ''), [zip, setZip] = useState(p.zip ?? LAUNCH_ZIP);
  const [budget, setBudget] = useState(0), [needs, setNeeds] = useState<string[]>(CATEGORIES.some((k) => k.id === p.need) ? [p.need as string] : []), [details, setDetails] = useState((p.note ?? '').slice(0, 1500)), [consent, setConsent] = useState(false), [trap, setTrap] = useState(''), [done, setDone] = useState<string | null>(null);
  const city = zipCity(zip);
  const ready = name.trim().length > 1 && /\S+@\S+\.\S+/.test(email) && Boolean(city) && consent;
  if (done) return <Page key="done"><Wrap narrow><Empty title="We have your event" text={`Thank you. A person at Venue 44 reads every request and will get back to you within two working days. We sent a copy to ${email.trim()}. Your reference is ${done}.`}><Row><Btn to="/find">Look around meanwhile</Btn><Btn kind="line" to="/">Back to the start</Btn></Row></Empty></Wrap></Page>;
  const send = () => a.run(() => api<{ ok: boolean; ref?: string }>('/intake', { body: { name, email, phone, eventType: type, date: date || null, guests: Number(guests) || null, zip, budgetCents: budget || null, needs, details, consent, website: trap } })).then((r) => { if (r) setDone(r.ref ?? 'saved'); });
  const flip = (id: string) => setNeeds((n) => (n.includes(id) ? n.filter((x) => x !== id) : [...n, id]));
  return (
    <Page><Wrap narrow style={{ paddingTop: 40, gap: 24 }}>
      <View style={{ gap: 10 }}><T v="h1">Tell us about your event</T><T color={c.soft}>We’re opening in Frisco now. Tell us what you’re planning, and a person at Venue 44 will find the spaces, vendors and rentals that fit, then get back to you. No account needed.</T></View>
      <View style={{ gap: 10 }}><T v="h3">What are you planning?</T><Chips value={type} onChange={(t) => { setType(t); if (!guests) setGuests(String(eventType(t).guests)); }} options={EVENT_TYPES.map((e) => ({ id: e.id, label: e.label }))} /></View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        <DateField label="Date, if you know it" value={date} min={addDays(todayCentral(), 1)} onChange={setDate} style={{ flexGrow: 1, flexBasis: 160 }} />
        <Field label="Guests" inputMode="numeric" maxLength={4} value={guests} onChangeText={(t) => setGuests(t.replace(/\D/g, ''))} style={{ flexGrow: 1, flexBasis: 100 }} />
        <Field label="Event ZIP" inputMode="numeric" maxLength={5} value={zip} onChangeText={(t) => setZip(t.replace(/\D/g, ''))} hint={city ? `${city}, Texas` : zip.length === 5 ? 'We only cover North Texas for now' : undefined} style={{ flexGrow: 1, flexBasis: 100 }} />
      </View>
      <View style={{ gap: 10 }}><T v="h3">What do you need?</T><T v="small" color={c.soft}>Pick all that apply, or none if you’re not sure yet.</T><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{CATEGORIES.map((k) => <Chip key={k.id} on={needs.includes(k.id)} onPress={() => flip(k.id)}>{k.label}</Chip>)}</View></View>
      <Field label="Rough budget for everything" prefix="$" inputMode="decimal" onChangeText={(t) => setBudget(cents(t))} hint="Optional. It helps us suggest places that fit." />
      <Field label="Anything else?" multiline value={details} onChangeText={setDetails} maxLength={3000} placeholder="Times, style, the venue if you have one, what worries you" />
      <View style={{ gap: 12 }}><T v="h3">How do we reach you?</T>
        <Field label="Your name" autoComplete="name" value={name} onChangeText={setName} />
        <Field label="Email" autoComplete="email" inputMode="email" autoCapitalize="none" value={email} onChangeText={setEmail} />
        <Field label="Phone" autoComplete="tel" inputMode="tel" value={phone} onChangeText={setPhone} hint="Optional" />
        <View aria-hidden style={{ position: 'absolute', left: -10000, width: 1, height: 1, overflow: 'hidden' }}><Field label="Leave this empty" tabIndex={-1} autoComplete="off" value={trap} onChangeText={setTrap} /></View>
      </View>
      <Toggle on={consent} onChange={setConsent} label="Venue 44 can use these details to plan this event with me" />
      <T v="small" color={c.soft}>Only Venue 44 staff read your request. A business sees your event details only after you say yes to it, and we never sell your information. To change or delete your request, reply to the confirmation email.</T>
      <Go to="/legal/privacy" style={{ alignSelf: 'flex-start' }}><T v="small" style={{ textDecorationLine: 'underline' }}>Read how we handle your details</T></Go>
      {a.error ? <Notice tone="bad">{a.error}</Notice> : null}
      <Btn busy={a.busy} disabled={!ready} onPress={send}>Send my event</Btn>
    </Wrap></Page>
  );
}

export default onWeb ? KitStart : Start;
