import { useState } from 'react';
import { View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { c } from '../brand/theme';
import { Btn, Chips, Pair, Panel, Row, T } from './kit';

const KINDS = { round: { seats: 8, label: 'Round, seats 8' }, long: { seats: 6, label: 'Six-foot, seats 6' } };
/** How many tables and chairs a guest count needs, and how much floor they take. */
export function Room({ guests }: { guests: number }) {
  const [kind, setKind] = useState<'round' | 'long'>('round'), [dance, setDance] = useState('yes'), [w, setW] = useState(0), still = useReducedMotion();
  const tables = Math.ceil(guests / KINDS[kind].seats), shown = Math.min(tables, 40), sqft = guests * 12 + (dance === 'yes' ? Math.ceil(guests / 2) * 5 : 0);
  const cols = Math.max(3, Math.min(8, Math.ceil(Math.sqrt(shown * 1.6)))), cell = w ? (w - 32) / cols : 0, size = Math.min(54, cell * 0.66);
  return (
    <View style={{ gap: 20 }}><T v="h2">Room plan</T>
      <Row gap={8}><Chips value={kind} onChange={(x) => setKind(x as 'round')} options={Object.entries(KINDS).map(([id, k]) => ({ id, label: k.label }))} /><Chips value={dance} onChange={setDance} options={[{ id: 'yes', label: 'Dance floor' }, { id: 'no', label: 'No dance floor' }]} /></Row>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} accessible accessibilityLabel={`${tables} tables and ${guests} chairs${dance === 'yes' ? ' around a dance floor' : ''}`} style={{ backgroundColor: c.navy, borderRadius: 10, borderTopLeftRadius: 120, borderTopRightRadius: 120, padding: 16, paddingTop: 36, gap: 12, overflow: 'hidden' }}>
        {dance === 'yes' && <View style={{ alignSelf: 'center', width: '46%', height: 84, backgroundColor: c.blue, borderWidth: 1.5, borderColor: c.tan, alignItems: 'center', justifyContent: 'center' }}><T v="small" color={c.cream}>Dance floor</T></View>}
        {w > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }}>{Array.from({ length: shown }, (_, i) => <View key={`${kind}${i}`} style={{ width: cell, height: size + 20, alignItems: 'center', justifyContent: 'center' }}><Animated.View style={[{ width: kind === 'round' ? size : size * 1.25, height: kind === 'round' ? size : size * 0.55, borderRadius: kind === 'round' ? size : 3, backgroundColor: c.tan, borderWidth: 3, borderColor: c.cream }, still ? {} : { animationName: { from: { transform: [{ translateY: -30 }], opacity: 0 }, to: { transform: [{ translateY: 0 }], opacity: 1 } }, animationDuration: '320ms', animationDelay: `${i * 22}ms`, animationFillMode: 'backwards' }]} /></View>)}</View>}
        {tables > shown && <T v="small" center color={c.onNavy}>and {tables - shown} more</T>}
      </View>
      <Panel><Pair label="Tables" value={String(tables)} /><Pair label="Chairs" value={String(guests)} /><Pair label="Floor space, about" value={`${sqft.toLocaleString('en-US')} sq ft`} /><Row><Btn small to="/rentals?category=Tables%20and%20chairs">Rent tables and chairs</Btn></Row><T v="small" color={c.soft}>A planning guide. The venue sets the real limit for its room.</T></Panel>
    </View>
  );
}
