import { web as onWeb } from '../../brand/theme';
import { Thread as KitThread } from '../../exp/work';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { c, font } from '../../brand/theme';
import { api, useAction, useApi } from '../../lib/api';
import { go } from '../../lib/nav';
import { categoryLabel } from '../../shared/catalog';
import { money, prettyDate, prettyWhen, type FitCheck } from '../../shared/rules';
import { Btn, cents, Check, Field, Go, Line, Loading, Notice, Page, Pair, Problem, Row, Sheet, Split, Stage, T, Tag, useWide, Wrap } from '../../ui/kit';
import { Big } from '../../ui/day';
import { Review } from '../../ui/order';
import { Report } from '../../ui/report';
import { LEAD } from './index';

type Lead = { id: string; side: 'customer' | 'business'; status: string; checks: FitCheck[]; quoteCents: number | null; quoteNote: string; request: { category: string; details: string; date: string; guests: number; zip: string; city: string; budgetCents: number }; business: { name: string; slug: string }; customer: { name: string; email?: string; phone?: string } | null; canReview: boolean; messages: { id: string; body: string; mine: boolean; createdAt: string }[] };
function Thread() {
  const { id } = useLocalSearchParams<{ id: string }>(), a = useAction(), wide = useWide();
  const { data: l, error, reload } = useApi<Lead>(id ? `/leads/${id}` : null);
  const [text, setText] = useState(''), [price, setPrice] = useState(''), [note, setNote] = useState(''), [sheet, setSheet] = useState<'' | 'accept' | 'decline' | 'block' | 'fake'>('');
  useEffect(() => { const t = setInterval(reload, 15_000); return () => clearInterval(t); }, [reload]);
  if (error && !l) return <Page><Problem error={error} retry={reload} /></Page>;
  if (!l) return <Page footer={false}><Loading tall /></Page>;
  const biz = l.side === 'business', open = ['new', 'quoted'].includes(l.status), other = biz ? l.customer!.name : l.business.name, day = prettyDate(l.request.date, { month: 'long', day: 'numeric' });
  const act = (path: string, body: object, then?: () => void) => a.run(() => api(`/leads/${l.id}/${path}`, { body })).then((r) => { if (r) { setSheet(''); then?.(); void reload(); } });
  return (
    <Page footer={false}>
      <Stage style={{ marginBottom: wide ? 64 : 36 }}><Wrap style={{ paddingTop: wide ? 72 : 36, paddingBottom: wide ? 56 : 32, gap: 16 }}>
        <Row style={{ justifyContent: 'space-between' }}><T color={c.white} style={{ fontSize: 18 }}>{biz ? `${other} in ${l.request.city}` : categoryLabel(l.request.category)}</T><Tag tone={LEAD[l.status][1]}>{biz && l.status === 'new' ? 'Needs your quote' : biz && l.status === 'quoted' ? 'Quote sent' : LEAD[l.status][0]}</Tag></Row>
        <T v="hero" level={1} color={c.cream} style={{ maxWidth: 1000 }}>{biz ? `${categoryLabel(l.request.category)} for ${l.request.guests}, ${day}` : other}</T>
        {biz ? <View style={{ flexDirection: wide ? 'row' : 'column', flexWrap: 'wrap', columnGap: 40, rowGap: 8 }}>{l.checks.map((x) => <View key={x.key}><Check dark ok={x.ok}>{x.text}</Check></View>)}</View> : <T color={c.white} style={{ fontSize: 18 }}>{day}, {l.request.guests} guests in {l.request.city}</T>}
      </Wrap></Stage>
      <Wrap><Split side={<View style={{ gap: 22 }}>
        {biz && open ? <View style={{ gap: 4 }}><T v="strong">Your quote</T><View style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 2, borderBottomColor: c.rule }}><Text style={{ fontFamily: font.title, fontSize: 76, lineHeight: 92, color: c.ink }}>$</Text><TextInput accessibilityLabel="Total price" inputMode="decimal" value={price} onChangeText={(t) => setPrice(t.replace(/[^\d.]/g, '').slice(0, 7))} placeholder={String(Math.round((l.quoteCents ?? l.request.budgetCents) / 100))} placeholderTextColor="#A9B3C4" style={{ flex: 1, minWidth: 0, width: '100%', height: 92, fontFamily: font.title, fontSize: 76, color: c.ink, padding: 0, outlineStyle: 'none' as never }} /></View>
            <T color={c.soft}>{l.quoteCents ? `You quoted ${money(l.quoteCents)}. ` : ''}Their budget is {money(l.request.budgetCents)}. The customer pays you directly, and Venue 44 takes no fee on jobs won through a quote.</T></View>
          : <View style={{ gap: 6 }}><T v="strong">{l.quoteCents ? (biz ? 'You quoted' : 'Their quote') : 'No quote yet'}</T>{l.quoteCents ? <Big size={92} color={c.ink}>{money(l.quoteCents)}</Big> : <T color={c.soft}>{biz ? 'This request is closed.' : 'Most businesses answer within a day.'}</T>}{l.quoteNote ? <T>{l.quoteNote}</T> : null}</View>}
        {biz && open && <><Field label="What it includes" multiline value={note} onChangeText={setNote} />{a.error && !sheet && !(biz && open) ? <Notice tone="bad">{a.error}</Notice> : null}<View style={{ flexDirection: 'row', gap: 12 }}><Btn kind="line" onPress={() => setSheet('decline')} style={{ flex: 1 }}>Pass</Btn><Btn kind="navy" busy={a.busy} disabled={!cents(price)} onPress={() => act('quote', { cents: cents(price), note }, () => setPrice(''))} style={{ flex: 2 }}>{l.quoteCents ? 'Send new quote' : 'Send quote'}</Btn></View></>}
        {!biz && l.status === 'quoted' && <Btn onPress={() => setSheet('accept')} style={{ alignSelf: 'stretch' }}>Accept this quote</Btn>}
        {l.status === 'won' && <Notice tone="good">{biz ? `You got the job. Reach them at ${l.customer?.email}${l.customer?.phone ? ` or ${l.customer.phone}` : ''}.` : `You’re booked with ${l.business.name}. They now have your contact details and will arrange payment with you.`}</Notice>}
        {l.canReview && <Review leadId={l.id} name={l.business.name} done={reload} />}
        {!biz && open && <Btn small kind="danger" onPress={() => setSheet('decline')}>No thanks</Btn>}
        {!biz && <><Line /><Pair label="Your budget" value={money(l.request.budgetCents)} /><Go to={`/b/${l.business.slug}`} style={{ minHeight: 44, justifyContent: 'center' }}><T color={c.blue} style={{ textDecorationLine: 'underline' }}>See their page</T></Go></>}
        <Row gap={20}>{biz && <Btn small kind="quiet" onPress={() => setSheet('fake')}>Report a fake lead</Btn>}<Btn small kind="quiet" onPress={() => setSheet('block')}>{`Block ${biz ? other.split(' ')[0] : other}`}</Btn></Row>
      </View>}>
        <View style={{ gap: 14 }}>
          <View style={{ borderLeftWidth: 4, borderLeftColor: c.tan, paddingLeft: 20, gap: 4, marginBottom: 12 }}><T v="small" color={c.soft}>The request</T><T style={{ fontSize: 20, lineHeight: 31 }}>{l.request.details}</T></View>
          {l.messages.map((m) => <View key={m.id} style={{ alignSelf: m.mine ? 'flex-end' : 'flex-start', maxWidth: '82%', gap: 4 }}><View style={{ backgroundColor: m.mine ? c.cream : c.card, borderRadius: 18, paddingHorizontal: 18, paddingVertical: 13 }}><T color={m.mine ? c.onTan : c.ink}>{m.body}</T></View><Row gap={8}><T v="small" color={c.soft}>{prettyWhen(m.createdAt)}</T>{!m.mine && <Report kind="message" id={m.id} />}</Row></View>)}
          {['new', 'quoted', 'won'].includes(l.status) ? <><Field label={`Message ${other}`} multiline value={text} onChangeText={setText} /><Btn small kind="navy" busy={a.busy} disabled={!text.trim()} onPress={() => act('messages', { body: text }, () => setText(''))}>Send message</Btn></> : <T color={c.soft}>This conversation is closed.</T>}
          {a.error && !sheet ? <Notice tone="bad">{a.error}</Notice> : null}
        </View>
      </Split>
    </Wrap>
      <Sheet open={sheet === 'accept'} onClose={() => setSheet('')} title={`Book ${l.business.name}?`}><T>They’ll get your name, email and phone so you can sign their agreement and pay them. Anyone else you asked for this will be told you chose someone.</T>{a.error ? <Notice tone="bad">{a.error}</Notice> : null}<Row><Btn busy={a.busy} onPress={() => act('decide', { decision: 'accept' })}>{`Accept ${money(l.quoteCents ?? 0)}`}</Btn><Btn kind="quiet" onPress={() => setSheet('')}>Not yet</Btn></Row></Sheet>
      <Sheet open={sheet === 'decline'} onClose={() => setSheet('')} title={biz ? 'Pass on this request?' : 'Turn down this quote?'}><T>This closes the conversation for both of you.</T>{a.error ? <Notice tone="bad">{a.error}</Notice> : null}<Btn kind="danger" busy={a.busy} onPress={() => act('decide', { decision: 'decline' })}>Close it</Btn></Sheet>
      <Sheet open={sheet === 'block'} onClose={() => setSheet('')} title={`Block ${other}?`}><T>You won’t be able to message each other.{biz ? ' Their future requests won’t reach you.' : ''}</T><Btn kind="danger" busy={a.busy} onPress={() => act('block', {}, () => go(biz ? '/business/leads' : '/inbox', 'replace'))}>Block</Btn></Sheet>
      <Sheet open={sheet === 'fake'} onClose={() => setSheet('')} title="Report a fake lead"><T>If a person at Venue 44 agrees, this request stops counting toward your monthly limit.</T><Btn busy={a.busy} onPress={() => act('fake', {})}>Send report</Btn></Sheet>
    </Page>
  );
}

export default onWeb ? KitThread : Thread;
