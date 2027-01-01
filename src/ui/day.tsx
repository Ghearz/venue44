import { Text, View, type StyleProp, type TextStyle } from 'react-native';
import { c, font } from '../brand/theme';
import { todayCentral, ZONE } from '../shared/rules';
import { T } from './kit';

const at = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleString('en-US', { timeZone: ZONE, ...o });
/** "8:42", without AM or PM: the line above it says which part of the day. */
export const hm = (iso: string) => at(iso, { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M/, '');
export const hmFull = (iso: string) => at(iso, { hour: 'numeric', minute: '2-digit' });
export const dayOf = (iso: string) => todayCentral(new Date(iso));
export const weekday = (iso: string) => at(iso, { weekday: 'long' });
export const dayName = (iso: string) => { const n = Math.round((Date.parse(dayOf(iso)) - Date.parse(todayCentral())) / 86_400_000); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n > 1 && n < 7 ? weekday(iso) : at(iso, { weekday: 'short', month: 'short', day: 'numeric' }); };
/** The part of the day in words: "Saturday morning". */
export const partOfDay = (iso: string) => { const h = Number(at(iso, { hour: 'numeric', hourCycle: 'h23' })); const part = h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 21 ? 'evening' : 'night', near = dayName(iso); return near.includes(',') ? `${weekday(iso)} ${part}, ${at(iso, { month: 'short', day: 'numeric' })}` : `${near} ${part}`; };

/** The one fact a screen is about, as large as the screen allows. */
export const Big = ({ children, size, color = c.cream, style }: { children: string; size: number; color?: string; style?: StyleProp<TextStyle> }) => <Text numberOfLines={1} style={[{ fontFamily: font.title, fontSize: size, lineHeight: size * 1.16, letterSpacing: -size * 0.025, color, fontVariant: ['tabular-nums'] }, style]}>{children}</Text>;

export type Stop = { time: string; title: string; text: string; done: boolean };
/** The day as a line of arches, filled in as each part is finished. */
export const Stops = ({ stops }: { stops: Stop[] }) => <View>{stops.map((s, i) => { const last = i === stops.length - 1; return (
  <View key={i} style={{ flexDirection: 'row', gap: 18, paddingBottom: last ? 0 : 30 }}>
    {!last && <View style={{ position: 'absolute', left: 10, top: 24, bottom: -3, width: 2, backgroundColor: s.done && stops[i + 1].done ? c.navy : '#C9CFDC' }} />}
    <View style={{ width: 22, height: 25, borderTopLeftRadius: 11, borderTopRightRadius: 11, borderWidth: 2, borderColor: s.done ? c.navy : c.edge, backgroundColor: s.done ? c.navy : c.white }} />
    <View style={{ flex: 1, gap: 2, marginTop: -1 }}><T v="strong">{s.title}</T>{s.text ? <T v="small" color={c.soft}>{s.text}</T> : null}</View><T style={{ fontFamily: font.medium }}>{s.time}</T>
  </View>); })}</View>;
