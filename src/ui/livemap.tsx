import { View } from 'react-native';
import Svg, { Circle, Line, Text as SvgText } from 'react-native-svg';
import { c } from '../brand/theme';
import { STALE_SECONDS, type Live } from '../shared/live';

/**
 * The phone apps, until a native map is added (see docs/live-map.md): the two stops and the driver drawn to scale,
 * so the dot still moves between them. The website shows the full street map.
 */
export function LiveMap({ live, height = 320 }: { live: Live; height?: number }) {
  const pts = [...live.stops, ...(live.driver ? [live.driver] : [])];
  const lat = pts.map((p) => p.lat), lng = pts.map((p) => p.lng), pad = 48, w = 390;
  const [a, b, x0, x1] = [Math.min(...lat), Math.max(...lat), Math.min(...lng), Math.max(...lng)], span = Math.max(b - a, x1 - x0, 0.01);
  const at = (p: { lat: number; lng: number }) => ({ x: pad + ((p.lng - x0) / span) * (w - pad * 2), y: height - pad - ((p.lat - a) / span) * (height - pad * 2) });
  const [s1, s2] = live.stops.map(at), d = live.driver ? at(live.driver) : null, stale = live.driver ? Date.now() - Date.parse(live.driver.at) > STALE_SECONDS * 1000 : false;
  return <View accessibilityLabel={live.driver ? 'Your driver, between the two stops' : 'The two stops of this trip'} style={{ height, backgroundColor: c.deep }}>
    <Svg width="100%" height={height} viewBox={`0 0 ${w} ${height}`}>
      <Line x1={s1.x} y1={s1.y} x2={s2.x} y2={s2.y} stroke={c.cream} strokeOpacity={0.5} strokeWidth={2} strokeDasharray="6 8" />
      {[s1, s2].map((p, i) => <Circle key={i} cx={p.x} cy={p.y} r={16} fill={c.tan} stroke={c.cream} strokeWidth={3} />)}
      {[s1, s2].map((p, i) => <SvgText key={`t${i}`} x={p.x} y={p.y + 5} fontSize={15} fontWeight="700" fill={c.navy} textAnchor="middle">{i + 1}</SvgText>)}
      {d && <Circle cx={d.x} cy={d.y} r={11} fill={stale ? '#8A93A8' : c.cream} stroke={c.navy} strokeWidth={4} />}
    </Svg>
  </View>;
}
