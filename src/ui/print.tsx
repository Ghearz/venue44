import { View } from 'react-native';
import { c } from '../brand/theme';
import { T } from './kit';

/** Draws the printed piece itself from its real proportions, so the shop needs no stock photos. */
export function Piece({ shape, ratio, name, size = 190 }: { shape: string; ratio: number; name: string; size?: number }) {
  const w = Math.min(size, size * ratio), h = w / ratio, tint = { card: c.cream, fold: c.cream, banner: c.tan, sign: c.white, round: c.tan, box: c.cream }[shape] ?? c.cream;
  const word = { invitations: 'You’re invited', 'welcome-signs': 'Welcome' }[name] ?? '';
  return (
    <View aria-hidden style={{ height: size + 50, backgroundColor: c.navy, borderRadius: 8, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <View style={{ position: 'absolute', bottom: 0, width: '62%', height: '84%', backgroundColor: c.blue, borderTopLeftRadius: 999, borderTopRightRadius: 999 }} />
      <View style={{ width: w, height: h, backgroundColor: tint, borderRadius: shape === 'round' ? 999 : 3, alignItems: 'center', justifyContent: 'center', padding: 8, borderRightWidth: shape === 'fold' || shape === 'box' ? 10 : 0, borderRightColor: c.tan }}>
        <View style={{ position: 'absolute', top: 8, bottom: 8, left: 8, right: 8, borderWidth: 1, borderColor: c.blue, borderRadius: shape === 'round' ? 999 : 0, borderTopLeftRadius: shape === 'sign' || shape === 'card' || shape === 'round' ? 999 : 0, borderTopRightRadius: shape === 'sign' || shape === 'card' || shape === 'round' ? 999 : 0 }} />
        <T v="h2" center style={{ fontSize: Math.min(30, h / 3, w / 4.5), lineHeight: Math.min(36, h / 2.6, w / 3.8) }}>{word || '44'}</T>
      </View>
      {shape === 'banner' && <View style={{ position: 'absolute', top: (size + 50 - h) / 2 - 3, width: w + 8, height: 3, backgroundColor: c.onNavy }} />}
    </View>
  );
}
