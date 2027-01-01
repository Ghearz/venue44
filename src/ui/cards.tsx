import { View } from 'react-native';
import { c } from '../brand/theme';
import { useCart } from '../lib/cart';
import { useSession } from '../lib/session';
import { money } from '../shared/rules';
import { Btn, Chip, Go, Photo, Row, Stars, T } from './kit';

export type Biz = { id: string; slug: string; name: string; category: string; tagline: string; city: string; photo: string; priceFromCents: number | null; priceUnit: string; maxGuests: number | null; featured: boolean; insured: boolean; isSample: boolean; rating: number | null; reviews: number; miles: number | null };
export type Item = { id: string; businessId: string; name: string; category: string; description: string; priceCents: number; unit: string; quantity: number; photo: string; businessName: string; businessSlug: string; bookable: boolean; isSample?: boolean };
export const fromPrice = (b: { priceFromCents: number | null; priceUnit: string }) => (b.priceFromCents ? `From ${money(b.priceFromCents)}${b.priceUnit === 'event' ? '' : ` per ${b.priceUnit}`}` : 'Ask for a price');

export function BizCard({ b, pick }: { b: Biz; pick?: boolean }) {
  const cart = useCart(), { user, favorites, toggleFavorite } = useSession(), on = cart.compare.some((x) => x.id === b.id);
  return (
    <View style={{ gap: 14 }}>
      <Go to={`/b/${b.slug}`} label={b.name} style={{ gap: 18 }}>
        <Photo src={b.photo} style={{ aspectRatio: 0.86 }} />
        <View style={{ gap: 6 }}>
          <T v="h2" level={3} style={{ fontSize: 30, lineHeight: 37 }}>{b.name}</T><T numberOfLines={2} color={c.soft}>{b.tagline}</T>
          <Row gap={10}><Stars value={b.rating} count={b.reviews} /><T v="small">{b.city}{b.miles != null ? `, ${Math.round(b.miles)} mi` : ''}</T></Row>
          <T v="strong">{fromPrice(b)}</T>
        </View>
      </Go>
      {b.featured || b.insured || b.isSample ? <T v="small" color={c.soft}>{[b.featured && 'Featured', b.insured && 'Insurance on file', b.isSample && 'Sample'].filter(Boolean).join(', ')}</T> : null}
      {pick && <Row gap={8}><Chip on={on} onPress={() => cart.toggleCompare(b)}>{on ? 'Picked' : 'Pick for a quote'}</Chip>{user && <Chip on={favorites.includes(b.id)} onPress={() => toggleFavorite(b.id)}>{favorites.includes(b.id) ? 'Saved' : 'Save'}</Chip>}</Row>}
    </View>
  );
}
export const ItemCard = ({ i, guests }: { i: Item; guests?: string }) => (
  <Go to={`/rentals/${i.id}${guests ? `?guests=${guests}` : ''}`} label={`${i.name}, ${money(i.priceCents)} ${i.unit}`} style={{ gap: 14 }}>
    <Photo src={i.photo} style={{ aspectRatio: 0.9 }} />
    <View style={{ gap: 2 }}><T v="h3">{i.name}</T><T color={c.soft}>{i.businessName}</T><T v="strong">{money(i.priceCents)} {i.unit}</T></View>
  </Go>
);
/** Stays at the bottom while someone is picking businesses to ask. */
export function PickBar() {
  const cart = useCart(), n = cart.compare.length;
  if (!n) return null;
  return <View role="status" style={{ backgroundColor: c.navy, paddingHorizontal: 24, paddingVertical: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'center' }}><T color={c.white}>{n === 1 ? cart.compare[0].name : `${n} picked`}{n < 4 ? '' : ', the most you can ask at once'}</T><Btn small to={`/quote?category=${cart.compare[0].category}&ids=${cart.compare.map((x) => x.id).join(',')}`}>{n === 1 ? 'Ask for a quote' : 'Ask for quotes'}</Btn><Btn small kind="cream" onPress={cart.clearCompare}>Clear</Btn></View>;
}
