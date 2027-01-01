import { View } from 'react-native';
import { c } from '../brand/theme';
import { T } from './kit';

/** Draws the printed piece itself from its real proportions, so the shop needs no stock photos. */
export function Piece({ shape, ratio, name, size = 190 }: { shape: string; ratio: number; name: string; size?: number }) {
  const w = Math.min(size, size * ratio), h = w / ratio, tint = { card: c.white, fold: c.white, banner: c.navy, sign: c.white, round: c.navy, box: c.tan }[shape] ?? c.white, ink = tint === c.navy ? c.cream : c.navy;
  const word = { invitations: 'You’re invited', 'welcome-signs': 'Welcome' }[name] ?? '';
  return (
    <View aria-hidden style={{ height: size + 80, backgroundColor: c.cream, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <View style={{ width: w, height: h, backgroundColor: tint, borderRadius: shape === 'round' ? 999 : 0, boxShadow: '10px 16px 22px rgba(120,86,40,.28)', alignItems: 'center', justifyContent: 'center', padding: 8, borderRightWidth: shape === 'fold' || shape === 'box' ? 10 : 0, borderRightColor: c.tan }}>
        <View style={{ position: 'absolute', top: 8, bottom: 8, left: 8, right: 8, borderWidth: 1, borderColor: c.tan, borderRadius: shape === 'round' ? 999 : 0 }} />
        <T v="h2" center color={ink} style={{ fontSize: Math.min(30, h / 3, w / 4.5), lineHeight: Math.min(36, h / 2.6, w / 3.8) }}>{word || '44'}</T>
      </View>
      {shape === 'banner' && <View style={{ position: 'absolute', top: (size + 80 - h) / 2 - 3, width: w + 8, height: 3, backgroundColor: c.navy }} />}
    </View>
  );
}
