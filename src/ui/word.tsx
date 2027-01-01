import { Image as Photo } from 'expo-image';
import { useId, useState } from 'react';
import { Image, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import Svg, { ClipPath, Defs, G, Image as SvgImage, Path } from 'react-native-svg';
import { LETTER_BOX, LETTER_RATIO, LETTERS } from '../brand/letters';
import { wordFor } from '../brand/look';

const brush = require('../../assets/look/brush-44.png');
/** The logo at full size: the real letters with an event inside them, and the 44 painted on once. */
export function Word({ type, width }: { type: string; width: number }) {
  const id = `w${useId().replace(/\W/g, '')}`, still = useReducedMotion(), h = width / LETTER_RATIO, w = width * 1.01, [painted, setPainted] = useState(false);
  const src = wordFor(type), uri = Image.resolveAssetSource ? Image.resolveAssetSource(src) : src;
  return (
    <View accessible role="img" aria-label="Venue 44" style={{ width, height: h * 1.17 }}>
      <Svg width={width} height={h} viewBox={LETTER_BOX}><Defs><ClipPath id={id}>{LETTERS.map((d, i) => <Path key={i} d={d} />)}</ClipPath></Defs><G clipPath={`url(#${id})`}><SvgImage key={type} x={298} y={235} width={3009} height={2217} preserveAspectRatio="xMidYMid slice" href={uri} /></G></Svg>
      <Animated.View onLayout={() => setPainted(true)} style={[{ position: 'absolute', left: width * 0.12, top: h * 0.48, height: w * 0.504, overflow: 'hidden', width: w }, still || painted === false ? {} : { animationName: { from: { width: 0 }, to: { width: w } }, animationDuration: '900ms', animationDelay: '250ms', animationFillMode: 'backwards', animationTimingFunction: 'ease-out' }]}><Photo source={brush} style={{ width: w, height: w * 0.504 }} contentFit="contain" /></Animated.View>
    </View>
  );
}
