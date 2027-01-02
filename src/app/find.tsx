import { web as onWeb } from '../brand/theme';
import { Find as KitFind } from '../exp/shop';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { c } from '../brand/theme';
import { useApi } from '../lib/api';
import { CATEGORIES, LAUNCH_ZIP } from '../shared/catalog';
import { addDays, prettyDate, todayCentral } from '../shared/rules';
import { tellUs } from '../lib/tellus';
import { BizCard, PickBar, type Biz } from '../ui/cards';
import { Btn, Chip, ChipRow, DateField, Empty, Field, Grid, Head, Loading, Page, Problem, Wrap } from '../ui/kit';

function Find() {
  const p = useLocalSearchParams<{ category?: string; q?: string; guests?: string; zip?: string; date?: string; type?: string; n?: string }>();
  const [q, setQ] = useState(p.q ?? ''), [guests, setGuests] = useState(p.guests ?? ''), [zip, setZip] = useState(p.zip ?? LAUNCH_ZIP), [date, setDate] = useState(p.date ?? ''), [page, setPage] = useState(0), [slow, setSlow] = useState({ q, guests, zip });
  useEffect(() => { const t = setTimeout(() => { setSlow({ q, guests, zip }); setPage(0); }, 300); return () => clearTimeout(t); }, [q, guests, zip]);
  const cat = CATEGORIES.find((x) => x.id === p.category);
  const query = new URLSearchParams({ page: String(page), ...(cat ? { category: cat.id } : {}), ...(slow.q.trim() ? { q: slow.q.trim() } : {}), ...(Number(slow.guests) > 0 ? { guests: slow.guests } : {}), ...(/^\d{5}$/.test(slow.zip) ? { zip: slow.zip } : {}), ...(date ? { date } : {}) });
  const day = date ? prettyDate(date, { month: 'long', day: 'numeric' }) : '';
  const { data, error, loading, reload } = useApi<{ businesses: Biz[]; more: boolean }>(`/businesses?${query}`);
  const pick = (id?: string) => { setPage(0); router.setParams({ category: id ?? '' }); };
  return (
    <Page bar={<PickBar />}>
      <Head title={day ? `Free on ${day}` : cat ? cat.label : 'Who do you need?'} text={cat ? `${cat.who}.` : 'Pick up to four of the same kind and ask them all for a quote at once.'}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 32, rowGap: 20 }}>
          <Field dark label="Search" value={q} onChangeText={setQ} placeholder="Brisket, tents, DJ" style={{ flexGrow: 3, flexBasis: 240 }} />
          <DateField dark label="Date" value={date} min={addDays(todayCentral(), 1)} onChange={(d) => { setDate(d); setPage(0); }} style={{ flexGrow: 1, flexBasis: 150 }} />
          <Field dark label="Guests" inputMode="numeric" value={guests} onChangeText={setGuests} style={{ flexGrow: 1, flexBasis: 90 }} />
          <Field dark label="Near ZIP" inputMode="numeric" maxLength={5} value={zip} onChangeText={setZip} style={{ flexGrow: 1, flexBasis: 90 }} />
        </View>
      </Head>
      <ChipRow><Chip on={!cat} onPress={() => pick()}>Everyone</Chip>{CATEGORIES.map((x) => <Chip key={x.id} on={cat?.id === x.id} onPress={() => pick(x.id)}>{x.label}</Chip>)}</ChipRow>
      {error ? <Problem error={error} retry={reload} /> : !data ? <Loading tall /> : (
        <Wrap style={{ opacity: loading ? 0.5 : 1, gap: 32 }}>
          {data.businesses.length ? <Grid min={290} gap={40}>{data.businesses.map((b) => <BizCard key={b.id} b={b} pick />)}</Grid> : <Empty title="No one matches that yet" text="Try fewer guests, a wider search, or another category. New businesses join every week as we open up North Texas."><Btn kind="line" onPress={() => { setQ(''); setGuests(''); setDate(''); pick(); }}>Clear the filters</Btn><Btn to={`/start?${tellUs({ type: p.type, date, guests: guests || p.n, zip, need: cat?.id })}`}>Tell us, and we’ll find someone</Btn></Empty>}
          {(page > 0 || data.more) && <View style={{ flexDirection: 'row', gap: 12 }}>{page > 0 && <Btn small kind="line" onPress={() => setPage(page - 1)}>Previous</Btn>}{data.more && <Btn small kind="line" onPress={() => setPage(page + 1)}>Next</Btn>}</View>}
        </Wrap>)}
    </Page>
  );
}

export default onWeb ? KitFind : Find;
