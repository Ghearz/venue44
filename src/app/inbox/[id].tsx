import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { c } from '../../brand/theme';
import { api, useAction, useApi } from '../../lib/api';
import { go } from '../../lib/nav';
import { categoryLabel } from '../../shared/catalog';
import { money, prettyDate, prettyWhen, type FitCheck } from '../../shared/rules';
import { Btn, cents, Check, Field, Go, Loading, Notice, Page, Pair, Panel, Problem, Row, Sheet, Split, T, Tag, Wrap } from '../../ui/kit';
import { Review } from '../../ui/order';
import { Report } from '../../ui/report';
import { LEAD } from './index';

type Lead = { id: string; side: 'customer' | 'business'; status: string; checks: FitCheck[]; quoteCents: number | null; quoteNote: string; request: { category: string; details: string; date: string; guests: number; zip: string; city: string; budgetCents: number }; business: { name: string; slug: string }; customer: { name: string; email?: string; phone?: string } | null; canReview: boolean; messages: { id: string; body: string; mine: boolean; createdAt: string }[] };
export default function Thread() {
  const { id } = useLocalSearchParams<{ id: string }>(), a = useAction();
  const { data: l, error, reload } = useApi<Lead>(id ? `/leads/${id}` : null);
  const [text, setText] = useState(''), [price, setPrice] = useState(''), [note, setNote] = useState(''), [sheet, setSheet] = useState<'' | 'accept' | 'decline' | 'quote' | 'block' | 'fake'>('');
  useEffect(() => { const t = setInterval(reload, 15_000); return () => clearInterval(t); }, [reload]);
  if (error && !l) return <Page><Problem error={error} retry={reload} /></Page>;
  if (!l) return <Page footer={false}><Loading tall /></Page>;
  const biz = l.side === 'business', open = ['new', 'quoted'].includes(l.status), other = biz ? l.customer!.name : l.business.name;
  const act = (path: string, body: object, then?: () => void) => a.run(() => api(`/leads/${l.id}/${path}`, { body })).then((r) => { if (r) { setSheet(''); then?.(); void reload(); } });
  return (
    <Page footer={false}><Wrap style={{ paddingTop: 36, gap: 24 }}>
      <Row style={{ justifyContent: 'space-between' }}><T v="h1">{other}</T><Tag tone={LEAD[l.status][1]}>{biz && l.status === 'new' ? 'Needs your quote' : biz && l.status === 'quoted' ? 'Quote sent' : LEAD[l.status][0]}</Tag></Row>
      <Split side={<Panel>
        {l.quoteCents ? <><T v="h2">{money(l.quoteCents)}</T>{l.quoteNote ? <T>{l.quoteNote}</T> : null}</> : <T v="h2">{biz ? 'Send your price' : 'No quote yet'}</T>}
        {biz && open && <Btn onPress={() => setSheet('quote')}>{l.quoteCents ? 'Change the quote' : 'Send a quote'}</Btn>}
        {!biz && l.status === 'quoted' && <Btn onPress={() => setSheet('accept')}>Accept this quote</Btn>}
        {l.status === 'won' && <Notice tone="good">{biz ? `You got the job. Reach them at ${l.customer?.email}${l.customer?.phone ? ` or ${l.customer.phone}` : ''}.` : `You’re booked with ${l.business.name}. They now have your contact details and will arrange payment with you.`}</Notice>}
        {l.canReview && <Review leadId={l.id} name={l.business.name} done={reload} />}
        <Pair label={categoryLabel(l.request.category)} value={prettyDate(l.request.date, { month: 'short', day: 'numeric', year: 'numeric' })} /><Pair label="Guests" value={String(l.request.guests)} /><Pair label="Where" value={`${l.request.city} ${l.request.zip}`} /><Pair label="Budget" value={money(l.request.budgetCents)} />
        {biz && l.checks.map((x) => <Check key={x.key} ok={x.ok}>{x.text}</Check>)}
        {open && <Btn small kind="danger" onPress={() => setSheet('decline')}>{biz ? 'Pass on this one' : 'No thanks'}</Btn>}
        {!biz && <Go to={`/b/${l.business.slug}`} style={{ minHeight: 44, justifyContent: 'center' }}><T color={c.blue} style={{ textDecorationLine: 'underline' }}>See their page</T></Go>}
        <Row gap={4}>{biz && <Btn small kind="quiet" onPress={() => setSheet('fake')}>Report a fake lead</Btn>}<Btn small kind="quiet" onPress={() => setSheet('block')}>{`Block ${other.split(' ')[0]}`}</Btn></Row>
      </Panel>}>
        <View style={{ gap: 14 }}>
          <View style={{ backgroundColor: c.mist, borderRadius: 10, padding: 16, gap: 4 }}><T v="small" color={c.soft}>The request</T><T>{l.request.details}</T></View>
          {l.messages.map((m) => <View key={m.id} style={{ alignSelf: m.mine ? 'flex-end' : 'flex-start', maxWidth: '82%', gap: 4 }}><View style={{ backgroundColor: m.mine ? c.navy : c.cream, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10 }}><T color={m.mine ? c.white : c.navy}>{m.body}</T></View><Row gap={8}><T v="small" color={c.soft}>{prettyWhen(m.createdAt)}</T>{!m.mine && <Report kind="message" id={m.id} />}</Row></View>)}
          {['new', 'quoted', 'won'].includes(l.status) ? <><Field label={`Message ${other}`} multiline value={text} onChangeText={setText} /><Btn small kind="navy" busy={a.busy} disabled={!text.trim()} onPress={() => act('messages', { body: text }, () => setText(''))}>Send message</Btn></> : <T color={c.soft}>This conversation is closed.</T>}
          {a.error && !sheet ? <Notice tone="bad">{a.error}</Notice> : null}
        </View>
      </Split>
    </Wrap>
      <Sheet open={sheet === 'quote'} onClose={() => setSheet('')} title="Your quote"><Field label="Total price" prefix="$" inputMode="decimal" value={price} onChangeText={setPrice} hint={`Their budget is ${money(l.request.budgetCents)}`} /><Field label="What it includes" multiline value={note} onChangeText={setNote} />{a.error ? <Notice tone="bad">{a.error}</Notice> : null}<Btn busy={a.busy} onPress={() => act('quote', { cents: cents(price), note })}>Send quote</Btn></Sheet>
      <Sheet open={sheet === 'accept'} onClose={() => setSheet('')} title={`Book ${l.business.name}?`}><T>They’ll get your name, email and phone so you can sign their agreement and pay them. Anyone else you asked for this will be told you chose someone.</T>{a.error ? <Notice tone="bad">{a.error}</Notice> : null}<Row><Btn busy={a.busy} onPress={() => act('decide', { decision: 'accept' })}>{`Accept ${money(l.quoteCents ?? 0)}`}</Btn><Btn kind="quiet" onPress={() => setSheet('')}>Not yet</Btn></Row></Sheet>
      <Sheet open={sheet === 'decline'} onClose={() => setSheet('')} title={biz ? 'Pass on this request?' : 'Turn down this quote?'}><T>This closes the conversation for both of you.</T>{a.error ? <Notice tone="bad">{a.error}</Notice> : null}<Btn kind="danger" busy={a.busy} onPress={() => act('decide', { decision: 'decline' })}>Close it</Btn></Sheet>
      <Sheet open={sheet === 'block'} onClose={() => setSheet('')} title={`Block ${other}?`}><T>You won’t be able to message each other.{biz ? ' Their future requests won’t reach you.' : ''}</T><Btn kind="danger" busy={a.busy} onPress={() => act('block', {}, () => go(biz ? '/business/leads' : '/inbox', 'replace'))}>Block</Btn></Sheet>
      <Sheet open={sheet === 'fake'} onClose={() => setSheet('')} title="Report a fake lead"><T>If a person at Venue 44 agrees, this request stops counting toward your monthly limit.</T><Btn busy={a.busy} onPress={() => act('fake', {})}>Send report</Btn></Sheet>
    </Page>
  );
}
