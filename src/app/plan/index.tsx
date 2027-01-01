import { View } from 'react-native';
import { c } from '../../brand/theme';
import { useApi } from '../../lib/api';
import { eventType } from '../../shared/catalog';
import { prettyDate, todayCentral } from '../../shared/rules';
import { Btn, Empty, Go, Head, Loading, Page, Photo, Problem, T, Wrap } from '../../ui/kit';

type Ev = { id: string; type: string; title: string; date: string; guests: number; done: number; total: number };
export const until = (date: string) => { const n = Math.round((Date.parse(date) - Date.parse(todayCentral())) / 86_400_000); return n < 0 ? 'Done' : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 21 ? `${n} days away` : `${Math.round(n / 7)} weeks away`; };
export default function Plan() {
  const { data, error, reload } = useApi<{ events: Ev[] }>('/events');
  if (error && !data) return <Page><Problem error={error} retry={reload} /></Page>;
  return <Page><Head title="My events" text="Each event has its own checklist, room plan and budget."><Btn to="/plan/new">Plan an event</Btn></Head>{!data ? <Loading tall /> : <Wrap>{data.events.length ? data.events.map((e) => (
    <Go key={e.id} to={`/plan/${e.id}`} style={{ flexDirection: 'row', gap: 24, paddingVertical: 20, borderBottomWidth: 1, borderBottomColor: c.line, alignItems: 'center' }}><Photo src={`/demo/${eventType(e.type).photo}.jpg`} shape="arch" style={{ width: 92, height: 120 }} /><View style={{ flex: 1, gap: 4 }}><T v="h2">{e.title}</T><T>{prettyDate(e.date)}, {e.guests} guests</T><T color={c.soft}>{until(e.date)}. {e.done} of {e.total} steps done.</T></View></Go>)) : <Empty title="Nothing planned yet" text="Tell us what you’re celebrating and we’ll make the checklist."><Btn to="/plan/new">Plan an event</Btn></Empty>}</Wrap>}</Page>;
}
