import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api, useAction } from '../../lib/api';
import { go } from '../../lib/nav';
import { useSession } from '../../lib/session';
import { EVENT_TYPES, eventType, LAUNCH_ZIP } from '../../shared/catalog';
import { addDays, todayCentral } from '../../shared/rules';
import { Btn, cents, Chips, DateField, Field, Notice, Page, T, Wrap } from '../../ui/kit';
import { web as onWeb } from '../../brand/theme';
import { Edit as KitEdit } from '../../exp/host';

function NewEvent() {
  const p = useLocalSearchParams<{ type?: string; date?: string; guests?: string; zip?: string; budget?: string }>(), { user } = useSession(), a = useAction();
  const [type, setType] = useState(p.type || 'birthday'), [title, setTitle] = useState(''), [date, setDate] = useState(p.date ?? ''), [guests, setGuests] = useState(p.guests ?? ''), [zip, setZip] = useState(p.zip || LAUNCH_ZIP), [budget, setBudget] = useState(p.budget ?? '');
  const kind = eventType(type), name = title.trim() || (type === 'other' ? 'My event' : `My ${kind.label.toLowerCase()}`);
  const save = () => a.run(async () => { const e = await api<{ id: string }>('/events', { body: { type, title: name, date, guests: Number(guests) || kind.guests, zip, budgetCents: cents(budget) } }); go(`/plan/${e.id}`, 'replace'); });
  return (
    <Page><Wrap narrow style={{ paddingTop: 40, gap: 24 }}><T v="h1">Plan an event</T>
      <Chips value={type} onChange={setType} options={EVENT_TYPES.map((e) => ({ id: e.id, label: e.label }))} />
      <Field label="Name it" value={title} onChangeText={setTitle} placeholder={name} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}><DateField label="Date" value={date} min={addDays(todayCentral(), 1)} onChange={setDate} style={{ flexGrow: 1, flexBasis: 200 }} /><Field label="Guests" inputMode="numeric" value={guests} placeholder={String(kind.guests)} onChangeText={setGuests} style={{ flexGrow: 1, flexBasis: 120 }} /><Field label="ZIP" inputMode="numeric" maxLength={5} value={zip} onChangeText={setZip} style={{ flexGrow: 1, flexBasis: 120 }} /></View>
      <Field label="Total budget" prefix="$" inputMode="decimal" value={budget} onChangeText={setBudget} hint="Leave it blank if you don’t know yet." />
      <T>You’ll get {kind.list.length} steps, each with the right vendors, rentals or prints attached.</T>
      {a.error ? <Notice tone="bad">{a.error}</Notice> : null}
      {user ? <Btn busy={a.busy} disabled={!date} onPress={save}>Make my checklist</Btn> : <Btn to={`/sign-in?next=${encodeURIComponent(`/plan/new?${new URLSearchParams({ type, date, guests, zip, budget })}`)}`}>Sign in to save it</Btn>}
    </Wrap></Page>
  );
}

export default onWeb ? KitEdit : NewEvent;
