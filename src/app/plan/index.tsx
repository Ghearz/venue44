import { View } from 'react-native';
import { c } from '../../brand/theme';
import { useApi } from '../../lib/api';
import { lookFor } from '../../brand/look';
import { prettyDate, todayCentral } from '../../shared/rules';
import { Btn, Empty, Go, Head, Loading, Page, Photo, Problem, T, useWide, Wrap } from '../../ui/kit';
import { web as onWeb } from '../../brand/theme';
import { Events as KitEvents } from '../../exp/host';

type Ev = { id: string; type: string; title: string; date: string; guests: number; done: number; total: number };
export const until = (date: string) => { const n = Math.round((Date.parse(date) - Date.parse(todayCentral())) / 86_400_000); return n < 0 ? 'Done' : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 21 ? `${n} days away` : `${Math.round(n / 7)} weeks away`; };
function Plan() {
  const { data, error, reload } = useApi<{ events: Ev[] }>('/events'), wide = useWide();
  if (error && !data) return <Page><Problem error={error} retry={reload} /></Page>;
  return <Page><Head title="My events" text="Each event has its own checklist, room plan and budget."><Btn to="/plan/new">Plan an event</Btn></Head>{!data ? <Loading tall /> : <Wrap>{data.events.length ? data.events.map((e) => (
    <Go key={e.id} to={`/plan/${e.id}`} style={{ flexDirection: 'row', gap: wide ? 48 : 22, paddingVertical: wide ? 32 : 22, borderBottomWidth: 1, borderBottomColor: c.line, alignItems: 'center' }}><Photo look={lookFor(e.type)} style={{ width: wide ? 220 : 104, height: wide ? 260 : 140 }} /><View style={{ flex: 1, gap: 6 }}><T v="h1" level={2}>{e.title}</T><T>{prettyDate(e.date)}, {e.guests} guests</T><T color={c.soft}>{until(e.date)}. {e.done} of {e.total} steps done.</T></View></Go>)) : <Empty title="Nothing planned yet" text="Tell us what you’re celebrating and we’ll make the checklist."><Btn to="/plan/new">Plan an event</Btn></Empty>}</Wrap>}</Page>;
}

export default onWeb ? KitEvents : Plan;
