import { web as onWeb } from '../../brand/theme';
import { Merch as KitMerch } from '../../exp/more';
import { Image } from 'expo-image';
import { View } from 'react-native';
import { c } from '../../brand/theme';
import { useApi } from '../../lib/api';
import { useSession } from '../../lib/session';
import { MERCH_STATUS } from '../../shared/merch';
import { money } from '../../shared/rules';
import { Btn, Empty, Go, Grid, Head, Line, Loading, Page, Problem, Row, T, Tag, useWide, Wrap } from '../../ui/kit';

export type MerchProduct = { slug: string; name: string; blurb: string; priceCents: number; technique: string; image: string };
export type MyDesign = { id: string; status: string; saved: boolean; lines: { label: string; quantity: number }[]; quotedCents: number; createdAt: string; product: { slug: string; name: string } };
export const Shot = ({ src, size, label }: { src: string; size: number; label: string }) => <View style={{ width: '100%', height: size, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>{src ? <Image source={{ uri: src }} alt={label} accessibilityLabel={label} contentFit="contain" transition={240} style={{ width: '88%', height: '88%' }} /> : null}</View>;

function Merch() {
  const { data, error, reload } = useApi<{ products: MerchProduct[]; designer: boolean }>('/merch'), { user } = useSession(), mine = useApi<{ designs: MyDesign[] }>(user ? '/merch/designs' : null), wide = useWide();
  const open = (mine.data?.designs ?? []).filter((d) => d.status !== 'cancelled');
  return (
    <Page><Head title="Event merch" text="Shirts, hoodies, hats, totes, mugs and stickers with your event on them. Design it yourself on the real product, see it before it prints, and we ship it to your door." />
      {error ? <Problem error={error} retry={reload} /> : !data ? <Loading tall /> : !data.products.length ? <Wrap><Empty title="Event merch opens soon" text="We’re setting final prices with our printer. The print shop is open now."><Btn to="/print">See the print shop</Btn></Empty></Wrap> :
        <Wrap style={{ gap: 56 }}>
          {open.length ? <View style={{ gap: 14 }}><T v="h2">Your designs</T>{open.map((d) => <Go key={d.id} to={`/merch/design/${d.id}`} label={`Your ${d.product.name}`} style={{ gap: 6 }}><Line /><Row style={{ justifyContent: 'space-between' }}><T v="h3">{d.product.name}</T><Tag tone={d.status === 'designing' ? 'plain' : 'tan'}>{d.status === 'designing' ? (d.saved ? 'Saved, choose sizes' : 'Not saved yet') : MERCH_STATUS[d.status] ?? d.status}</Tag></Row>{d.lines.length ? <T color={c.soft}>{d.lines.reduce((a, l) => a + l.quantity, 0)} pieces, {money(d.quotedCents)} before shipping and tax</T> : null}</Go>)}</View> : null}
          <Grid min={wide ? 260 : 150} gap={wide ? 28 : 16}>{data.products.map((p) => <Go key={p.slug} to={`/merch/${p.slug}`} label={p.name} style={{ gap: 12 }}><Shot src={p.image} size={wide ? 260 : 150} label={p.name} /><View style={{ gap: 2 }}><T v="h3">{p.name}</T><T color={c.soft} numberOfLines={2}>{p.blurb}</T><T v="strong">{money(p.priceCents)} each</T></View></Go>)}</Grid>
          <T v="small" color={c.soft}>Made and shipped by Printful for Venue 44. Product photos from Printful’s catalog.</T>
        </Wrap>}
    </Page>
  );
}

export default onWeb ? KitMerch : Merch;
