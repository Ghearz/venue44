import { View } from 'react-native';
import { c, web } from '../brand/theme';
import { TIERS, tierIds, type TierId } from '../shared/catalog';
import { money } from '../shared/rules';
import { Btn, Check, T, useWide } from './kit';

export function Tiers({ current, onPick, busy }: { current?: TierId; onPick?: (t: TierId) => void; busy?: boolean }) {
  const wide = useWide();
  return <View style={{ flexDirection: wide ? 'row' : 'column', gap: wide ? 0 : 16, alignItems: wide ? 'flex-end' : 'stretch' }}>{tierIds.map((id, i) => { const t = TIERS[id], top = id === 'premium'; return (
    <View key={id} style={{ flex: wide ? 1 : undefined, backgroundColor: top ? c.deep : c.card, borderRadius: 20, borderWidth: 1, borderColor: top ? c.tan : c.line, padding: wide ? 36 : 28, paddingTop: wide ? 36 + i * 44 : 32, gap: 14 }}>
      <T v="h1" level={3} color={top ? c.cream : c.ink}>{t.name}</T><T v="h3" color={top ? c.white : c.ink}>{t.monthly ? `${money(t.monthly)} a month` : 'Free'}</T>
      <View style={{ gap: 8, marginVertical: 8 }}>{t.points.map((p) => <Check key={p} ok dark={top}>{p}</Check>)}</View>
      {onPick && web ? (current === id ? <T v="strong" color={top ? c.tan : c.ink}>Your plan now</T> : <Btn busy={busy} kind={top ? 'tan' : 'navy'} onPress={() => onPick(id)} style={{ alignSelf: 'stretch' }}>{`Switch to ${t.name}`}</Btn>) : current === id ? <T v="strong" color={top ? c.tan : c.ink}>Your plan now</T> : null}
    </View>); })}</View>;
}
