import { web as onWeb } from '../../../brand/theme';
import { Leads as KitLeads } from '../../../exp/work';
import { View } from 'react-native';
import { c } from '../../../brand/theme';
import { useApi } from '../../../lib/api';
import { categoryLabel } from '../../../shared/catalog';
import { money, prettyDate } from '../../../shared/rules';
import { WithBusiness } from '../../../ui/business';
import { Btn, Empty, Go, Head, Loading, Page, Problem, T, Tag, Wrap } from '../../../ui/kit';

const SAY: Record<string, [string, 'plain' | 'tan' | 'good']> = { new: ['New', 'tan'], quoted: ['Quote sent', 'plain'], won: ['You got it', 'good'], lost: ['They chose someone else', 'plain'], declined: ['You passed', 'plain'], credited: ['Removed', 'plain'] };
function List() {
  const { data, error, reload } = useApi<{ leads: { id: string; status: string; quoteCents: number | null; customer: string; category: string; details: string; date: string; guests: number; city: string; budgetCents: number }[] }>('/business/leads');
  if (error && !data) return <Problem error={error} retry={reload} />;
  if (!data) return <Loading tall />;
  return <Wrap>{data.leads.length ? data.leads.map((l) => <Go key={l.id} to={`/business/leads/${l.id}`} style={{ paddingVertical: 24, borderBottomWidth: 1, borderBottomColor: c.line, flexDirection: 'row', gap: 20, alignItems: 'center' }}><View style={{ flex: 1, gap: 4 }}><T v="h2" level={3} style={{ fontSize: 30, lineHeight: 37 }}>{categoryLabel(l.category)} for {l.guests}, {prettyDate(l.date, { month: 'long', day: 'numeric' })}</T><T numberOfLines={2}>{l.details}</T><T v="small" color={c.soft}>{l.customer} in {l.city}</T></View><View style={{ alignItems: 'flex-end', gap: 6 }}><T v="h2" level={3} style={{ fontSize: 30, lineHeight: 37 }}>{money(l.quoteCents ?? l.budgetCents)}</T><Tag tone={SAY[l.status][1]}>{SAY[l.status][0]}</Tag></View></Go>) : <Empty title="No requests yet" text="New ones arrive by email too. A full profile with photos and a starting price gets picked more often."><Btn to="/business/profile">Improve my profile</Btn></Empty>}</Wrap>;
}
function Leads() { return <WithBusiness>{() => <Page footer={false}><Head title="Requests" text="These match the dates, distance, party size and price you set." /><List /></Page>}</WithBusiness>; }

export default onWeb ? KitLeads : Leads;
