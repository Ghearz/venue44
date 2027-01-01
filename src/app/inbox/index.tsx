import { View } from 'react-native';
import { c } from '../../brand/theme';
import { useApi } from '../../lib/api';
import { categoryLabel } from '../../shared/catalog';
import { money, prettyDate } from '../../shared/rules';
import { Btn, Empty, Go, Head, Loading, Page, Photo, Problem, T, Tag, Wrap } from '../../ui/kit';

export const LEAD: Record<string, [string, 'plain' | 'tan' | 'good' | 'bad']> = { new: ['Waiting for a quote', 'plain'], quoted: ['Quote ready', 'tan'], won: ['Booked', 'good'], lost: ['Closed', 'plain'], declined: ['They can’t do it', 'bad'], credited: ['Closed', 'plain'] };
export default function Inbox() {
  const { data, error, reload } = useApi<{ threads: { id: string; status: string; quoteCents: number | null; category: string; date: string; details: string; business: string; photo: string; last: string | null }[] }>('/inbox');
  if (error && !data) return <Page><Problem error={error} retry={reload} /></Page>;
  return <Page><Head title="Inbox" text="Every quote and message from the businesses you asked." />{!data ? <Loading tall /> : <Wrap narrow>{data.threads.length ? data.threads.map((t) => (
    <Go key={t.id} to={`/inbox/${t.id}`} style={{ flexDirection: 'row', gap: 16, paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: c.line, alignItems: 'center' }}><Photo src={t.photo} shape="arch" style={{ width: 64, height: 80 }} /><View style={{ flex: 1, gap: 4 }}><T v="h3">{t.business}</T><T v="small" color={c.soft}>{categoryLabel(t.category)}, {prettyDate(t.date, { month: 'short', day: 'numeric' })}</T><T numberOfLines={1}>{t.last ?? t.details}</T></View><View style={{ alignItems: 'flex-end', gap: 6 }}>{t.quoteCents ? <T v="strong">{money(t.quoteCents)}</T> : null}<Tag tone={LEAD[t.status][1]}>{LEAD[t.status][0]}</Tag></View></Go>)) : <Empty title="No messages yet" text="Ask a few businesses for a quote and their answers land here."><Btn to="/find">Find vendors</Btn></Empty>}</Wrap>}</Page>;
}
