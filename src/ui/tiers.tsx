import { View } from 'react-native';
import { c, web } from '../brand/theme';
import { TIERS, tierIds, type TierId } from '../shared/catalog';
import { money } from '../shared/rules';
import { Btn, Check, T, useWide } from './kit';

export function Tiers({ current, onPick, busy }: { current?: TierId; onPick?: (t: TierId) => void; busy?: boolean }) {
  const wide = useWide();
  return <View style={{ flexDirection: wide ? 'row' : 'column', gap: wide ? 0 : 16, alignItems: wide ? 'flex-end' : 'stretch' }}>{tierIds.map((id, i) => { const t = TIERS[id], top = id === 'premium'; return (
    <View key={id} style={{ flex: wide ? 1 : undefined, backgroundColor: top ? c.navy : i ? c.cream : c.mist, padding: 28, paddingTop: wide ? 56 + i * 28 : 36, borderTopLeftRadius: 160, borderTopRightRadius: 160, gap: 12 }}>
      <T v="h2" center color={top ? c.cream : c.navy}>{t.name}</T><T center v="h3" color={top ? c.white : c.navy}>{t.monthly ? `${money(t.monthly)} a month` : 'Free'}</T>
      <View style={{ gap: 8, marginVertical: 8 }}>{t.points.map((p) => (top ? <T key={p} color={c.white}>{p}</T> : <Check key={p} ok>{p}</Check>))}</View>
      {onPick && web ? (current === id ? <T v="strong" center color={top ? c.tan : c.navy}>Your plan now</T> : <Btn busy={busy} kind={top ? 'tan' : 'navy'} onPress={() => onPick(id)} style={{ alignSelf: 'stretch' }}>{`Switch to ${t.name}`}</Btn>) : current === id ? <T v="strong" center color={top ? c.tan : c.navy}>Your plan now</T> : null}
    </View>); })}</View>;
}
