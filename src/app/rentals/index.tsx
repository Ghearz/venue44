import { web as onWeb } from '../../brand/theme';
import { Rentals as KitRentals } from '../../exp/shop';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useApi } from '../../lib/api';
import { useCart } from '../../lib/cart';
import { ITEM_CATEGORIES } from '../../shared/catalog';
import { ItemCard, type Item } from '../../ui/cards';
import { Btn, Chip, ChipRow, Empty, Field, Grid, Head, Loading, Page, Problem, Row, useWide, Wrap } from '../../ui/kit';
import { WhenFields } from '../../ui/when';
import { tellUs } from '../../lib/tellus';

function Rentals() {
  const p = useLocalSearchParams<{ category?: string; guests?: string; date?: string; type?: string; zip?: string }>(), wide = useWide(), cart = useCart();
  const [q, setQ] = useState(''), [slow, setSlow] = useState(''), [page, setPage] = useState(0);
  useEffect(() => { const t = setTimeout(() => { setSlow(q.trim()); setPage(0); }, 300); return () => clearTimeout(t); }, [q]);
  const { data, error, loading, reload } = useApi<{ items: Item[]; more: boolean }>(`/items?${new URLSearchParams({ page: String(page), ...(p.category ? { category: p.category } : {}), ...(slow ? { q: slow } : {}) })}`);
  const pick = (category: string) => { setPage(0); router.setParams({ category }); };
  return (
    <Page>
      <Head title="Rentals" text="Set your dates once. They carry through to everything you add."><WhenFields dark value={cart.window} onChange={cart.setWindow} /><Field dark label="Search rentals" value={q} onChangeText={setQ} placeholder="Chairs, tents, photo booth" style={{ maxWidth: 420, width: '100%' }} /></Head>
      <ChipRow><Chip on={!p.category} onPress={() => pick('')}>Everything</Chip>{ITEM_CATEGORIES.map((x) => <Chip key={x} on={p.category === x} onPress={() => pick(x)}>{x}</Chip>)}</ChipRow>
      {error ? <Problem error={error} retry={reload} /> : !data ? <Loading tall /> : <Wrap style={{ opacity: loading ? 0.5 : 1, gap: 32 }}>
        {data.items.length ? <Grid min={wide ? 270 : 150} gap={wide ? 40 : 20}>{data.items.map((i) => <ItemCard guests={p.guests} key={i.id} i={i} />)}</Grid> : <Empty title="Nothing here yet" text="No business near you has listed this yet. Tell us what you need and we’ll find it, or ask rental shops for a quote."><Row><Btn to={`/start?${tellUs({ need: 'rentals', type: p.type, date: p.date, guests: p.guests, zip: p.zip })}`}>Tell us what you need</Btn><Btn kind="line" to="/find?category=rentals">See rental shops</Btn></Row></Empty>}
        {(page > 0 || data.more) && <View style={{ flexDirection: 'row', gap: 12 }}>{page > 0 && <Btn small kind="line" onPress={() => setPage(page - 1)}>Previous</Btn>}{data.more && <Btn small kind="line" onPress={() => setPage(page + 1)}>Next</Btn>}</View>}
      </Wrap>}
    </Page>
  );
}

export default onWeb ? KitRentals : Rentals;
