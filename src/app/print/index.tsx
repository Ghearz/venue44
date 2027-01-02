import { web as onWeb } from '../../brand/theme';
import { PrintList as KitPrintList } from '../../exp/shop';
import { View } from 'react-native';
import { c } from '../../brand/theme';
import { useApi } from '../../lib/api';
import { DESIGN_FEE, PRINT_SECTIONS } from '../../shared/catalog';
import { money } from '../../shared/rules';
import { useSession } from '../../lib/session';
import { Btn, Empty, Go, Grid, Head, Loading, Page, Problem, T, useWide, Wrap } from '../../ui/kit';
import { Piece } from '../../ui/print';

export type Product = { id: string; slug: string; name: string; section: string; description: string; ratio: number; shape: string; options: { id: string; label: string; priceCents: number }[] };
function Print() {
  const { data, error, reload } = useApi<{ products: Product[] }>('/print'), wide = useWide(), { meta } = useSession();
  return (
    <Page><Head title="Print shop" text={`Upload your own design, or have Wild Monkey make one for ${money(DESIGN_FEE)} and approve it before it prints.`} />
      {meta.merchOn ? <Wrap style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}><T color={c.soft}>Want shirts, hats or mugs?</T><Btn to="/merch" kind="quiet">Design event merch</Btn></Wrap> : null}
      {error ? <Problem error={error} retry={reload} /> : !data ? <Loading tall /> : !data.products.length ? <Wrap><Empty title="The print shop opens soon" text="We’re setting final prices with our printer. Everything else on Venue 44 is open."><Btn to="/find">Find vendors</Btn></Empty></Wrap> :
        <Wrap style={{ gap: 64 }}>{PRINT_SECTIONS.map((s) => { const list = data.products.filter((p) => p.section === s); return list.length ? <View key={s} style={{ gap: 20 }}><T v="h2">{s}</T><Grid min={wide ? 260 : 150} gap={wide ? 28 : 16}>{list.map((p) => <Go key={p.id} to={`/print/${p.slug}`} label={p.name} style={{ gap: 12 }}><Piece shape={p.shape} ratio={p.ratio} name={p.slug} size={wide ? 190 : 120} /><View style={{ gap: 2 }}><T v="h3">{p.name}</T><T color={c.soft} numberOfLines={2}>{p.description}</T><T v="strong">From {money(Math.min(...p.options.map((o) => o.priceCents)))}</T></View></Go>)}</Grid></View> : null; })}</Wrap>}
    </Page>
  );
}

export default onWeb ? KitPrintList : Print;
