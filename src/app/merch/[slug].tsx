import { web as onWeb } from '../../brand/theme';
import { MerchProductPage as KitMerchProductPage } from '../../exp/more';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { c } from '../../brand/theme';
import { api, useAction, useApi } from '../../lib/api';
import { go } from '../../lib/nav';
import { useSession } from '../../lib/session';
import { MERCH_LEAD_DAYS } from '../../shared/merch';
import { money } from '../../shared/rules';
import { Btn, Chips, Empty, Loading, Notice, Page, Problem, T, useWide, Wrap } from '../../ui/kit';
import { Shot, type MerchProduct } from './index';

type Data = { product: MerchProduct; colors: { name: string; image: string }[]; sizes: string[]; designer: boolean };
function MerchProductPage() {
  const { slug } = useLocalSearchParams<{ slug: string }>(), wide = useWide(), { user } = useSession(), a = useAction();
  const { data, error, reload } = useApi<Data>(`/merch/products/${slug}`), [look, setLook] = useState('');
  if (error && error.status === 404) return <Page><Wrap><Empty title="We don’t make that right now"><Btn to="/merch">See event merch</Btn></Empty></Wrap></Page>;
  if (error && !data) return <Page><Problem error={error} retry={reload} /></Page>;
  if (!data) return <Page footer={false}><Loading tall /></Page>;
  const p = data.product, shown = data.colors.find((x) => x.name === look) ?? data.colors[0];
  const start = () => void a.run(() => api<{ id: string }>('/merch/designs', { body: { slug: p.slug } })).then((r) => { if (r) go(`/merch/design/${r.id}`); });
  return (
    <Page><Wrap style={{ paddingTop: 40, flexDirection: wide ? 'row' : 'column', gap: wide ? 64 : 28 }}>
      <View style={{ flex: wide ? 1 : undefined }}><Shot src={shown?.image ?? ''} size={wide ? 480 : 300} label={`${p.name}${shown ? `, ${shown.name}` : ''}`} /></View>
      <View style={{ flex: wide ? 1 : undefined, gap: 24 }}>
        <View style={{ gap: 8 }}><T v="h1">{p.name}</T><T color={c.soft}>{p.blurb}</T><T v="strong">{money(p.priceCents)} each</T></View>
        {data.colors.length > 1 ? <View style={{ gap: 10 }}><T v="h3">{`${data.colors.length} colors`}</T><Chips value={shown?.name ?? ''} onChange={setLook} options={data.colors.slice(0, 24).map((x) => ({ id: x.name, label: x.name }))} /></View> : null}
        {data.sizes.length > 1 ? <T color={c.soft}>Sizes {data.sizes[0]} to {data.sizes[data.sizes.length - 1]}. You pick colors, sizes and how many in the next step.</T> : null}
        <T color={c.soft}>Plan on about {MERCH_LEAD_DAYS} days from your yes to your door. We email a mockup first, and nothing is made until you approve it.</T>
        {a.error ? <Notice tone="bad">{a.error}</Notice> : null}
        {!data.designer ? <><T v="small" color={c.soft}>The online designer opens soon. Tell us what you want and we’ll design it with you.</T><Btn to={`/start?note=${encodeURIComponent(`Event merch: ${p.name}`)}`}>Ask for a quote</Btn></>
          : user ? <Btn busy={a.busy} onPress={start}>Start designing</Btn> : <Btn to={`/sign-in?next=/merch/${p.slug}`}>Sign in to design</Btn>}
      </View>
    </Wrap></Page>
  );
}

export default onWeb ? KitMerchProductPage : MerchProductPage;
