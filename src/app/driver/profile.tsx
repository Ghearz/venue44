import { web as onWeb } from '../../brand/theme';
import { DriverProfile as KitDriverProfile } from '../../exp/work';
import { useState } from 'react';
import { View } from 'react-native';
import { api, useAction } from '../../lib/api';
import { useSession } from '../../lib/session';
import { Checks, driverBody, DriverFields, DriverPapers, WithDriver, type DriverForm, type Me } from '../../ui/driver';
import { Btn, Notice, Page, Panel, Split, T, Wrap } from '../../ui/kit';

function Edit({ me }: { me: Me }) {
  const a = useAction(), { refresh } = useSession(), [d, setD] = useState<DriverForm>(() => driverBody(me)), [res, setRes] = useState<{ status: string; checks: Me['checks'] } | null>(null);
  const set = (x: Partial<DriverForm>) => { setD((o) => ({ ...o, ...x })); setRes(null); };
  return <Page footer={false}><Wrap style={{ paddingTop: 56, gap: 40 }}><T v="h1">{me.company || me.name}</T>
    <Split side={<Panel><T v="h2">Our checks</T><Checks list={res?.checks ?? me.checks} />{a.error ? <Notice tone="bad">{a.error}</Notice> : res ? <Notice tone="good">{res.status === 'live' ? 'Saved. You can take runs.' : 'Saved.'}</Notice> : null}<Btn busy={a.busy} onPress={() => a.run(() => api('/driver', { method: 'PUT', body: driverBody(d) })).then((r) => { if (r) { setRes(r); void refresh(); } })}>Save profile</Btn></Panel>}>
      <View style={{ gap: 32 }}><DriverFields d={d} set={set} /></View><View style={{ gap: 24 }}><T v="h2">Your papers</T><DriverPapers d={d} set={set} /></View>
    </Split></Wrap></Page>;
}
function DriverProfile() { return <WithDriver>{(me) => <Edit key={me.id} me={me} />}</WithDriver>; }

export default onWeb ? KitDriverProfile : DriverProfile;
