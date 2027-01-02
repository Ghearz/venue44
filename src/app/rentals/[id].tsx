import { web as onWeb } from '../../brand/theme';
import { Rental as KitRental } from '../../exp/shop';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { c } from '../../brand/theme';
import { useApi } from '../../lib/api';
import { useCart } from '../../lib/cart';
import { money } from '../../shared/rules';
import type { Item } from '../../ui/cards';
import { Btn, Go, Loading, Notice, Page, Photo, Problem, Row, Stepper, T, useWide } from '../../ui/kit';
import { Report } from '../../ui/report';
import { WhenFields } from '../../ui/when';

function Rental() {
  const { id, guests } = useLocalSearchParams<{ id: string; guests?: string }>(), wide = useWide(), cart = useCart(), w = cart.window;
  const { data: i, error, reload } = useApi<Item & { city: string; insured: boolean; offersDelivery: boolean; offersPickup: boolean; deliveryFeeCents: number; left: number | null }>(id ? `/items/${id}${w?.date ? `?${new URLSearchParams(w)}` : ''}` : null);
  const [own, setQ] = useState<number | null>(null), [added, setAdded] = useState(false);
  if (error && !i) return <Page><Problem error={error} retry={reload} /></Page>;
  if (!i) return <Page footer={false}><Loading tall /></Page>;
  const party = Number(guests) || 0, need = i.category !== 'Tables and chairs' || !party ? 0 : /chair/i.test(i.name) ? party : /table/i.test(i.name) ? Math.ceil(party / 8) : 0;
  const inCart = cart.rentals.find((r) => r.itemId === i.id)?.quantity ?? 0, left = i.left == null ? i.quantity : i.left, q = own ?? Math.max(1, Math.min(need - inCart, i.quantity)), free = left - inCart, short = q + inCart > left;
  return (
    <Page><View style={{ backgroundColor: c.card, flexDirection: wide ? 'row' : 'column', marginBottom: -120, paddingBottom: wide ? 0 : 56 }}>
      <Photo src={i.photo} label={i.name} style={wide ? { width: '46%', minHeight: 760 } : { height: 380 }} />
      <View style={{ flex: wide ? 1 : undefined, maxWidth: 720, gap: 24, paddingHorizontal: wide ? 72 : 24, paddingVertical: wide ? 72 : 32 }}>
        <View style={{ gap: 12 }}><T v="hero" style={wide && i.name.length > 18 ? { fontSize: 68, lineHeight: 76 } : undefined}>{i.name}</T><T v="h3">{money(i.priceCents)} {i.unit}</T><Row><Go to={`/b/${i.businessSlug}`}><T style={{ textDecorationLine: 'underline' }}>{i.businessName}, {i.city}</T></Go>{i.insured || i.isSample ? <T>{[i.insured && 'Insurance on file', i.isSample && 'Sample listing'].filter(Boolean).join(', ')}</T> : null}</Row></View>
        <T>{i.description}</T>
        <WhenFields value={w} onChange={cart.setWindow} />
        <Row gap={16} style={{ justifyContent: 'space-between' }}><Stepper value={q} onChange={(v) => { setQ(v); setAdded(false); }} max={i.quantity} label={i.name} /><T>{i.left == null ? `${i.quantity} in stock` : left > 0 ? `${left} free for your dates` : 'All booked for your dates'}</T></Row>
        {!i.bookable ? <Notice>This can’t be booked online yet. Ask {i.businessName} for a quote instead.</Notice> : short && q > 0 ? <View style={{ gap: 14 }}><Notice tone="bad">{free > 0 ? `${i.businessName} has ${free}${inCart ? ' more' : ''} for your dates. Take ${free === 1 ? 'it' : `those ${free}`} and find ${q - free} more at another shop?` : `${i.businessName} has no ${inCart ? 'more ' : ''}left for your dates.`}</Notice><Row>{free > 0 && <Btn small kind="navy" onPress={() => setQ(free)}>{`Take ${free}`}</Btn>}<Btn small kind="line" to={`/rentals?category=${encodeURIComponent(i.category)}${guests ? `&guests=${guests}` : ''}`}>See other shops</Btn></Row></View> : need > 1 && own === null && !inCart ? <T>{/chair/i.test(i.name) ? `One for each of your ${party} guests.` : `Enough for ${party} guests, eight to a table.`}</T> : null}
        <Row>{i.bookable ? <Btn kind="navy" disabled={q < 1 || short} onPress={() => { cart.setQuantity(i.id, q, true); setAdded(true); }}>{`Add to cart, ${money(i.priceCents * q)}`}</Btn> : <Btn to={`/quote?category=rentals&ids=${i.businessId}`}>Ask for a quote</Btn>}{(added || inCart > 0) && <Btn kind="line" to="/cart">View cart</Btn>}</Row>
        {added && <Notice tone="good">{`Added. You have ${inCart} in your cart.`}</Notice>}
        <T v="small">{i.offersDelivery ? `Delivery from this shop is ${i.deliveryFeeCents ? money(i.deliveryFeeCents) : 'free'}.` : 'Pickup only.'} {i.offersDelivery && i.offersPickup ? 'You can also pick it up.' : ''} You pay now, and the shop has 24 hours to accept. If it says no or doesn’t answer in time, you get your money back.</T>
        <Report kind="item" id={i.id} label="Report this listing" />
      </View>
    </View></Page>
  );
}

export default onWeb ? KitRental : Rental;
