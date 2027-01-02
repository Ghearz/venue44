import { web as onWeb } from '../../brand/theme';
import { BusinessPage as KitBusinessPage } from '../../exp/shop';
import { useLocalSearchParams } from 'expo-router';
import { Linking, ScrollView, View } from 'react-native';
import { c } from '../../brand/theme';
import { useApi } from '../../lib/api';
import { useSession } from '../../lib/session';
import { categoryLabel, LAUNCH_ZIP, PROFILE_FACTS, type CategoryId } from '../../shared/catalog';
import { money } from '../../shared/rules';
import { fromPrice, ItemCard, type Biz, type Item } from '../../ui/cards';
import { Btn, Grid, Line, Loading, Notice, Page, Pair, Panel, Photo, Problem, Row, Split, Stage, Stars, T, useEdge, useWide, Wrap } from '../../ui/kit';
import { Report } from '../../ui/report';

type Full = Biz & { about: string; photos: string[]; facts: Record<string, string>; radiusMiles: number; minGuests: number | null; website: string; live: boolean; mine: boolean; offersDelivery: boolean; offersPickup: boolean; deliveryFeeCents: number; items: Item[]; said: { id: string; rating: number; body: string; author: string; createdAt: string }[] };
function Business() {
  const { slug } = useLocalSearchParams<{ slug: string }>(), wide = useWide(), pad = useEdge(), { user, favorites, toggleFavorite } = useSession();
  const { data: b, error, reload } = useApi<Full>(slug ? `/businesses/${slug}?zip=${LAUNCH_ZIP}` : null);
  if (error && !b) return <Page><Problem error={error} retry={reload} /></Page>;
  if (!b) return <Page footer={false}><Loading tall /></Page>;
  const facts = PROFILE_FACTS[b.category as CategoryId].filter((k) => b.facts[k]).map((k) => [k, b.facts[k]]), saved = favorites.includes(b.id);
  const ask = (
    <Panel dark><T v="h2" color={c.cream}>{fromPrice(b)}</T><T color={c.white}>{b.minGuests || b.maxGuests ? `Takes ${b.minGuests ? `${b.minGuests} to ` : 'up to '}${b.maxGuests ?? 'any number of'} guests. ` : ''}{b.category === 'spaces' ? '' : `Travels up to ${b.radiusMiles} miles from ${b.city}.`}</T>
      <Btn to={`/quote?category=${b.category}&ids=${b.id}`} style={{ alignSelf: 'stretch' }}>Ask for a quote</Btn>
      {user && <Btn small kind="cream" onPress={() => toggleFavorite(b.id)} style={{ alignSelf: 'stretch' }}>{saved ? 'Saved' : 'Save for later'}</Btn>}
      {b.website ? <Btn small kind="cream" onPress={() => Linking.openURL(b.website)} style={{ alignSelf: 'stretch' }}>Visit their website</Btn> : null}</Panel>
  );
  return (
    <Page>
      <Stage><View style={{ flexDirection: wide ? 'row' : 'column', alignItems: 'stretch' }}>
        <View style={{ flex: wide ? 1 : undefined, gap: 18, paddingHorizontal: pad, paddingTop: wide ? 120 : 48, paddingBottom: wide ? 72 : 36, justifyContent: 'flex-end' }}>
          <T color={c.white}>{categoryLabel(b.category)} in {b.city}</T><T v="hero" color={c.cream} style={wide && b.name.length > 20 ? { fontSize: 72, lineHeight: 80 } : undefined}>{b.name}</T><T color={c.white} style={{ fontSize: 18, lineHeight: 28 }}>{b.tagline}</T>
          <Row><Stars dark value={b.rating} count={b.reviews} />{b.insured || b.featured || b.isSample ? <T v="small" color={c.white}>{[b.insured && 'Insurance on file', b.featured && 'Featured', b.isSample && 'Sample listing'].filter(Boolean).join(', ')}</T> : null}</Row>
        </View>
        <Photo src={b.photo} label={`Photo from ${b.name}`} style={wide ? { width: '48%', height: 620 } : { height: 380 }} />
      </View></Stage>
      <Wrap style={{ paddingTop: wide ? 88 : 48 }}>
        {!b.live && <Notice>Only you can see this page. It goes live once every check has passed.</Notice>}
        <Split side={ask}>
          <T style={{ fontSize: 20, lineHeight: 32, maxWidth: 680 }}>{b.about}</T>
          {facts.length > 0 && <View style={{ gap: 12 }}><T v="h2">Good to know</T>{facts.map(([k, v]) => <View key={k} style={{ gap: 12 }}><Line /><Pair label={k} value={v} /></View>)}</View>}
        </Split>
      </Wrap>
      {b.photos.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: wide ? 96 : 56, flexGrow: 0 }} contentContainerStyle={{ gap: 16, paddingHorizontal: pad, marginHorizontal: 'auto' }}>{b.photos.map((p, i) => <Photo key={p} src={p} label={`Photo ${i + 1} from ${b.name}`} style={{ width: wide ? 440 : 280, height: wide ? 540 : 350 }} />)}</ScrollView>}
      {b.items.length > 0 && <Wrap style={{ paddingTop: wide ? 96 : 64, gap: 32 }}><View style={{ gap: 6 }}><T v="h1" level={2}>Rent from {b.name}</T><T color={c.soft}>{b.offersDelivery ? `Delivery ${b.deliveryFeeCents ? money(b.deliveryFeeCents) : 'is free'}` : 'Pickup only'}{b.offersDelivery && b.offersPickup ? ', or pick it up yourself.' : '.'}</T></View><Grid min={wide ? 270 : 150} gap={wide ? 40 : 20}>{b.items.map((i) => <ItemCard key={i.id} i={i} />)}</Grid></Wrap>}
      <Wrap narrow style={{ paddingTop: 64, gap: 20, marginLeft: wide ? undefined : 0 }}>
        <T v="h2">What customers said</T>
        {b.said.length ? b.said.map((r) => <View key={r.id} style={{ gap: 8 }}><Line /><Row><T v="strong">{r.author}</T><T v="small" color={c.soft}>{r.rating} out of 5</T></Row><T>{r.body}</T><Report kind="review" id={r.id} label="Report review" /></View>) : <T color={c.soft}>No reviews yet. Only customers who booked here can leave one.</T>}
        <Line /><Report kind="business" id={b.id} label="Report this business" />
      </Wrap>
    </Page>
  );
}

export default onWeb ? KitBusinessPage : Business;
