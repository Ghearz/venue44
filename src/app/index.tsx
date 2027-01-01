import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { arch, c, MAX } from '../brand/theme';
import { useApi } from '../lib/api';
import { go } from '../lib/nav';
import { CATEGORIES, EVENT_TYPES, LAUNCH_ZIP } from '../shared/catalog';
import { addDays, todayCentral } from '../shared/rules';
import { BizCard, ItemCard, type Biz, type Item } from '../ui/cards';
import { Btn, DateField, Field, Go, Grid, Page, Photo, T, usePad, useWide, Wrap } from '../ui/kit';
import { Piece } from '../ui/print';

function Doors({ value, onPick }: { value: string; onPick: (id: string) => void }) {
  const wide = useWide(), pad = usePad(), still = useReducedMotion();
  const doors = EVENT_TYPES.map((e, i) => {
    const on = e.id === value;
    return (
      <Animated.View key={e.id} style={[wide ? { flexGrow: on ? 2.6 : 1, flexBasis: 0, minWidth: 0 } : { width: on ? 216 : 124 }, { transitionProperty: ['flexGrow', 'width'], transitionDuration: still ? 0 : '480ms', transitionTimingFunction: 'ease-out' },
        // Runs once: the doors rise in order when the page opens.
        still ? {} : { animationName: { from: { transform: [{ translateY: 90 }], opacity: 0 }, to: { transform: [{ translateY: 0 }], opacity: 1 } }, animationDuration: '620ms', animationDelay: `${i * 55}ms`, animationFillMode: 'backwards', animationTimingFunction: 'ease-out' }]}>
        <Pressable role="radio" aria-checked={on} accessibilityState={{ checked: on }} accessibilityLabel={e.label} onPress={() => onPick(e.id)} style={{ gap: 12 }}>
          <View style={[arch, { padding: 5, borderWidth: 2, borderBottomWidth: 0, borderColor: on ? c.tan : c.blue }]}><Photo src={`/demo/${e.photo}.jpg`} shape="arch" style={{ height: wide ? 330 : 230, opacity: on ? 1 : 0.72 }} /></View>
          <T v="h3" center color={on ? c.cream : c.white}>{e.label}</T>
        </Pressable>
      </Animated.View>
    );
  });
  if (wide) return <View role="radiogroup" accessibilityLabel="Kind of event" style={{ flexDirection: 'row', gap: 14, width: '100%', maxWidth: MAX + 80, alignSelf: 'center', paddingHorizontal: 40 }}>{doors}</View>;
  return <ScrollView horizontal role="radiogroup" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: pad }}>{doors}</ScrollView>;
}

export default function Home() {
  const wide = useWide();
  const [type, setType] = useState('wedding'), e = EVENT_TYPES.find((x) => x.id === type)!;
  const [date, setDate] = useState(addDays(todayCentral(), 75)), [guests, setGuests] = useState(''), [zip, setZip] = useState(LAUNCH_ZIP), [budget, setBudget] = useState('');
  const biz = useApi<{ businesses: Biz[] }>(`/businesses?zip=${LAUNCH_ZIP}`), items = useApi<{ items: Item[] }>('/items');
  const start = () => go(`/plan/new?${new URLSearchParams({ type, date, guests: guests || String(e.guests), zip, budget })}`);
  return (
    <Page>
      <View style={{ backgroundColor: c.navy, paddingTop: wide ? 52 : 32, overflow: 'hidden' }}>
        <Wrap style={{ gap: 16, marginBottom: wide ? 36 : 24 }}><T v="hero" color={c.cream}>What are you celebrating?</T><T color={c.onNavy} style={{ maxWidth: 620, fontSize: 18, lineHeight: 28 }}>Pick one. We’ll line up the space, the vendors, the rentals and the printing around it, starting in Frisco.</T></Wrap>
        <Doors value={type} onPick={setType} />
        <View style={{ backgroundColor: c.blue, marginTop: 20 }}><Wrap style={{ paddingVertical: 28, flexDirection: wide ? 'row' : 'column', gap: 16, alignItems: wide ? 'flex-end' : 'stretch' }}>
          <DateField dark label="Date" value={date} min={addDays(todayCentral(), 1)} onChange={setDate} style={wide ? { flex: 1.2 } : undefined} />
          <View style={{ flexDirection: 'row', gap: 12, flex: wide ? 3 : undefined }}>
            <Field dark label="Guests" inputMode="numeric" placeholder={String(e.guests)} value={guests} onChangeText={setGuests} style={{ flex: 1 }} />
            <Field dark label="ZIP" inputMode="numeric" maxLength={5} value={zip} onChangeText={setZip} style={{ flex: 1 }} />
            <Field dark label="Budget" prefix="$" inputMode="numeric" value={budget} onChangeText={setBudget} style={{ flex: 1.2 }} />
          </View>
          <Btn onPress={start} style={{ alignSelf: wide ? 'flex-end' : 'stretch' }}>Start my plan</Btn>
        </Wrap></View>
      </View>

      <Wrap style={{ paddingTop: 72, gap: 28 }}>
        <T v="h1" level={2}>Who do you need?</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 48 }}>{CATEGORIES.map((x) => (
          <Go key={x.id} to={`/find?category=${x.id}`} style={{ width: wide ? '30.500%' : '100%', borderTopWidth: 1, borderTopColor: c.line, paddingVertical: 18, gap: 2 }}><T v="h2" level={3}>{x.label}</T><T color={c.soft}>{x.who}</T></Go>))}</View>
      </Wrap>

      {biz.data && biz.data.businesses.length > 0 && <Wrap style={{ paddingTop: 72, gap: 28 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}><T v="h1" level={2}>Open near Frisco</T><Btn small kind="line" to="/find">See everyone</Btn></View>
        <Grid min={270}>{biz.data.businesses.slice(0, wide ? 4 : 3).map((b) => <BizCard key={b.id} b={b} />)}</Grid>
      </Wrap>}

      <View style={{ marginTop: 84, backgroundColor: c.indigo }}><Wrap style={{ flexDirection: wide ? 'row' : 'column-reverse', gap: wide ? 64 : 32, alignItems: wide ? 'flex-end' : 'stretch', paddingTop: 56 }}>
        <Photo rise src="/demo/numbers.jpg" shape="arch" style={{ height: wide ? 440 : 320, flex: wide ? 1 : undefined }} />
        <View style={{ flex: wide ? 1 : undefined, gap: 18, paddingBottom: wide ? 72 : 0 }}><T v="h1" level={2} color={c.cream}>Rent it for the day you need it</T><T color={c.white}>Choose your dates and see what’s left. Pay once, even when the chairs and the bounce house come from different shops. If a business can’t make it, you get that money back.</T><Btn to="/rentals">See rentals</Btn></View>
      </Wrap></View>
      {items.data && items.data.items.length > 0 && <Wrap style={{ paddingTop: 48 }}><Grid min={wide ? 200 : 150} gap={20}>{items.data.items.slice(0, wide ? 5 : 4).map((i) => <ItemCard key={i.id} i={i} />)}</Grid></Wrap>}

      <Wrap style={{ paddingTop: 84, flexDirection: wide ? 'row' : 'column', gap: wide ? 64 : 28, alignItems: wide ? 'center' : 'stretch' }}>
        <View style={{ flex: wide ? 1 : undefined, gap: 18 }}><T v="h1" level={2}>Print the invitations, the signs and the stickers</T><T color={c.soft}>Upload a design, or tell Wild Monkey what you have in mind and approve it before anything prints.</T><Btn to="/print" kind="navy">Open the print shop</Btn></View>
        <View style={{ flex: wide ? 1.3 : undefined, flexDirection: 'row', gap: 16 }}><View style={{ flex: 1 }}><Piece shape="card" ratio={0.72} name="invitations" size={wide ? 230 : 150} /></View><View style={{ flex: 1 }}><Piece shape="sign" ratio={0.67} name="welcome-signs" size={wide ? 230 : 150} /></View></View>
      </Wrap>

      <Wrap style={{ paddingTop: 84 }}><View style={{ borderTopWidth: 1, borderTopColor: c.line, paddingTop: 48, flexDirection: wide ? 'row' : 'column', justifyContent: 'space-between', alignItems: wide ? 'center' : 'flex-start', gap: 24 }}><View style={{ gap: 8, flexShrink: 1 }}><T v="h2">Run an event business?</T><T color={c.soft}>List it free. Only requests that match your dates, distance and prices reach you.</T></View><Btn kind="line" to="/business">List your business</Btn></View></Wrap>
    </Page>
  );
}
