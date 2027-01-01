import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

const A = require('../../assets/look/shimmer-tall-1.jpg'), B = require('../../assets/look/shimmer-tall-2.jpg'), C = require('../../assets/look/shimmer-tall-3.jpg');
const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;
/** Navy sequin cloth. Phones fade between three lamp positions, so the glints seem to move across it. */
export function Shimmer() {
  const still = useReducedMotion();
  const layer = (src: number, seconds: number) => <Animated.View style={[StyleSheet.absoluteFill, { opacity: 0 }, still ? {} : { animationName: { from: { opacity: 0 }, to: { opacity: 1 } }, animationDuration: `${seconds}s`, animationIterationCount: 'infinite', animationDirection: 'alternate', animationTimingFunction: 'ease-in-out' }]}><Image source={src} contentFit="cover" style={fill} /></Animated.View>;
  return <View aria-hidden pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}><Image source={A} contentFit="cover" style={fill} />{layer(B, 4.5)}{layer(C, 7)}</View>;
}
