import { web as onWeb } from '../../brand/theme';
import { Profile as KitProfile } from '../../exp/work';
import { useState } from 'react';
import { View } from 'react-native';
import { api, useAction } from '../../lib/api';
import { useSession } from '../../lib/session';
import { WithBusiness, type Mine } from '../../ui/business';
import { Btn, Check, Line, Notice, Page, Panel, Split, T, Wrap } from '../../ui/kit';
import { Basics, blank, Fit, More, Papers, Photos, type Draft } from '../../ui/profile';

function Edit({ b }: { b: Mine }) {
  const { refresh } = useSession(), a = useAction(), [d, setD] = useState<Draft>(() => Object.fromEntries(Object.keys(blank).map((k) => [k, b[k as keyof Draft]])) as Draft), [res, setRes] = useState<{ status: string; checks: Mine['checks'] } | null>(null);
  const set = (x: Partial<Draft>) => { setD((o) => ({ ...o, ...x })); setRes(null); }, checks = res?.checks ?? b.checks, p = { d, set };
  const save = <Btn busy={a.busy} onPress={() => a.run(() => api('/business', { method: 'PUT', body: d })).then((r) => { if (r) { setRes(r); void refresh(); } })}>Save profile</Btn>;
  return <Page footer={false}><Wrap style={{ paddingTop: 40, gap: 32 }}><T v="h1">Profile</T><Split side={<Panel><T v="h2">{checks.length ? 'Our checks' : 'Ready to save?'}</T>{checks.map((x) => <Check key={x.kind} ok={x.result !== 'flag'}>{x.detail}</Check>)}{a.error ? <Notice tone="bad">{a.error}</Notice> : res ? <Notice tone="good">{res.status === 'live' ? 'Saved. Your page is live.' : 'Saved.'}</Notice> : null}{save}<Btn small kind="line" to={`/b/${b.slug}`}>See my page</Btn></Panel>}>
    <View style={{ gap: 20 }}><Basics {...p} /></View><Line /><View style={{ gap: 16 }}><T v="h2">Photos</T><Photos {...p} tier={b.tier} /></View><Line /><View style={{ gap: 16 }}><T v="h2">Jobs you take</T><Fit {...p} /></View><Line /><View style={{ gap: 28 }}><More {...p} tier={b.tier} /></View><Line /><View style={{ gap: 16 }}><T v="h2">Paperwork</T><Papers {...p} /></View>{a.error ? <Notice tone="bad">{a.error}</Notice> : null}{save}
  </Split></Wrap></Page>;
}
function Profile() { return <WithBusiness>{(b) => <Edit key={b.id} b={b} />}</WithBusiness>; }

export default onWeb ? KitProfile : Profile;
