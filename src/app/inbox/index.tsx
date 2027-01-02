import { web as onWeb } from '../../brand/theme';
import { Inbox as KitInbox } from '../../exp/work';
import { View } from 'react-native';
import { c } from '../../brand/theme';
import { useApi } from '../../lib/api';
import { categoryLabel } from '../../shared/catalog';
import { money, prettyDate } from '../../shared/rules';
import { Btn, Empty, Go, Head, Loading, Page, Photo, Problem, T, Tag, Wrap } from '../../ui/kit';

export const LEAD: Record<string, [string, 'plain' | 'tan' | 'good' | 'bad']> = { new: ['Waiting', 'plain'], quoted: ['Quote ready', 'tan'], won: ['Booked', 'good'], lost: ['Closed', 'plain'], declined: ['Not available', 'bad'], credited: ['Closed', 'plain'] };
function Inbox() {
  const { data, error, reload } = useApi<{ threads: { id: string; status: string; quoteCents: number | null; category: string; date: string; details: string; business: string; photo: string; last: string | null }[] }>('/inbox');
  if (error && !data) return <Page><Problem error={error} retry={reload} /></Page>;
  return <Page><Head title="Inbox" text="Every quote and message from the businesses you asked." />{!data ? <Loading tall /> : <Wrap narrow>{data.threads.length ? data.threads.map((t) => (
    <Go key={t.id} to={`/inbox/${t.id}`} style={{ flexDirection: 'row', gap: 20, paddingVertical: 22, borderBottomWidth: 1, borderBottomColor: c.line, alignItems: 'center' }}><Photo src={t.photo} style={{ width: 84, height: 104 }} /><View style={{ flex: 1, gap: 4 }}><T v="h2" level={3} style={{ fontSize: 28, lineHeight: 35 }}>{t.business}</T><T v="small" color={c.soft}>{categoryLabel(t.category)}, {prettyDate(t.date, { month: 'short', day: 'numeric' })}</T><T numberOfLines={1}>{t.last ?? t.details}</T></View><View style={{ alignItems: 'flex-end', gap: 6, maxWidth: 110 }}>{t.quoteCents ? <T v="h2" level={3} style={{ fontSize: 28, lineHeight: 35 }}>{money(t.quoteCents)}</T> : null}<Tag tone={LEAD[t.status][1]}>{LEAD[t.status][0]}</Tag></View></Go>)) : <Empty title="No messages yet" text="Ask a few businesses for a quote and their answers land here."><Btn to="/find">Find vendors</Btn></Empty>}</Wrap>}</Page>;
}

export default onWeb ? KitInbox : Inbox;
