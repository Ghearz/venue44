import { Image } from 'expo-image';
import { Link, type Href } from 'expo-router';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { arch, c, font, MAX, web, WIDE } from '../brand/theme';
import { mediaSource, type ApiError } from '../lib/api';
import { go } from '../lib/nav';
import { Footer } from './shell';

export const useWide = () => useWindowDimensions().width >= WIDE;
export const usePad = () => { const w = useWindowDimensions().width; return w >= WIDE ? 40 : 20; };

/* ---------- Text ---------- */
const sizes = { hero: [68, 74, font.title], h1: [44, 52, font.title], h2: [30, 38, font.title], h3: [18, 25, font.bold], body: [16, 25, font.body], strong: [16, 25, font.bold], small: [14, 21, font.body] } as const;
export function T({ v = 'body', color = c.navy, center, style, children, level, ...rest }: TextProps & { v?: keyof typeof sizes; color?: string; center?: boolean; level?: 1 | 2 | 3 }) {
  const wide = useWide(), [size, line, family] = sizes[v], k = !wide && (v === 'hero' || v === 'h1') ? 0.74 : 1;
  const h = level ?? (v === 'hero' || v === 'h1' ? 1 : v === 'h2' ? 2 : v === 'h3' ? 3 : 0);
  return <Text {...rest} {...(h ? { role: 'heading', 'aria-level': h } as object : {})} style={[{ fontSize: size * k, lineHeight: line * k, fontFamily: family, color, textAlign: center ? 'center' : undefined }, style]}>{children}</Text>;
}

/* ---------- Links and buttons ---------- */
const anim = web ? ({ transitionProperty: 'background-color, border-color, opacity, transform', transitionDuration: '160ms' } as object) : {};
/** A real link on the web, so it can be opened in a new tab and read by search engines. */
export function Go({ to, children, style, label, ...rest }: { to: string; children: ReactNode; style?: StyleProp<ViewStyle>; label?: string } & Omit<ComponentProps<typeof Pressable>, 'style' | 'children'>) {
  const press = (e: { preventDefault: () => void }) => {
    const k = e as MouseEvent;
    if (web && (k.metaKey || k.ctrlKey || k.shiftKey || k.button === 1)) return;
    e.preventDefault(); go(to);
  };
  return <Link href={to as Href} asChild onPress={press}><Pressable {...rest} accessibilityLabel={label} style={StyleSheet.flatten([anim, style])}>{children}</Pressable></Link>;
}
type Kind = 'tan' | 'navy' | 'line' | 'cream' | 'quiet' | 'danger';
const kinds: Record<Kind, [string, string, string]> = { tan: [c.tan, c.navy, c.tan], navy: [c.navy, c.white, c.navy], line: ['transparent', c.navy, c.blue], cream: ['transparent', c.cream, c.cream], quiet: ['transparent', c.blue, 'transparent'], danger: ['transparent', c.bad, c.bad] };
export function Btn({ children, onPress, to, kind = 'tan', busy, disabled, small, style, label }: { children: string; onPress?: () => void; to?: string; kind?: Kind; busy?: boolean; disabled?: boolean; small?: boolean; style?: StyleProp<ViewStyle>; label?: string }) {
  const [bg, ink, edge] = kinds[kind];
  const box: ViewStyle = { minHeight: small ? 44 : 52, paddingHorizontal: kind === 'quiet' ? 8 : small ? 18 : 26, borderRadius: 6, backgroundColor: bg, borderWidth: 1.5, borderColor: edge, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10, alignSelf: 'flex-start', opacity: disabled ? 0.45 : 1 };
  const inside = <>{busy && <ActivityIndicator color={ink} size="small" />}<Text style={{ fontFamily: font.bold, fontSize: small ? 15 : 16, color: ink, textDecorationLine: kind === 'quiet' ? 'underline' : 'none', textAlign: 'center' }}>{children}</Text></>;
  if (to) return <Go to={to} label={label} style={[box, style]}>{inside}</Go>;
  return <Pressable role="button" accessibilityLabel={label} accessibilityState={{ disabled: disabled || busy, busy }} disabled={disabled || busy} onPress={onPress} style={({ pressed }) => [box, anim as ViewStyle, pressed && { transform: [{ scale: 0.98 }] }, style]}>{inside}</Pressable>;
}
export const Chip = ({ on, children, onPress, dark }: { on?: boolean; children: string; onPress: () => void; dark?: boolean }) => (
  <Pressable role="button" aria-pressed={on} accessibilityState={{ selected: on }} onPress={onPress} style={[anim as ViewStyle, { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1.5, justifyContent: 'center', borderColor: on ? c.tan : dark ? c.blue : c.line, backgroundColor: on ? c.tan : 'transparent' }]}>
    <Text style={{ fontFamily: font.medium, fontSize: 15, color: on ? c.navy : dark ? c.white : c.navy }}>{children}</Text>
  </Pressable>
);
export const Chips = ({ options, value, onChange, dark }: { options: { id: string; label: string }[]; value: string; onChange: (id: string) => void; dark?: boolean }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{options.map((o) => <Chip key={o.id} dark={dark} on={o.id === value} onPress={() => onChange(o.id)}>{o.label}</Chip>)}</View>;

/* ---------- Layout ---------- */
/** Wraps on wide screens. Swipes sideways on phones. */
export function ChipRow({ children }: { children: ReactNode }) {
  const wide = useWide(), pad = usePad();
  return wide ? <Wrap style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 36 }}>{children}</Wrap> : <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginTop: -12, marginBottom: 28 }} contentContainerStyle={{ gap: 8, paddingHorizontal: pad }}>{children}</ScrollView>;
}
export const Wrap = ({ children, style, narrow }: { children: ReactNode; style?: StyleProp<ViewStyle>; narrow?: boolean }) => { const p = usePad(); return <View style={[{ width: '100%', maxWidth: (narrow ? 720 : MAX) + p * 2, alignSelf: 'center', paddingHorizontal: p }, style]}>{children}</View>; };
export function Page({ children, footer = true, bar }: { children: ReactNode; footer?: boolean; bar?: ReactNode }) {
  const top = useSafeAreaInsets().top, wide = useWide();
  return (
    <View style={{ flex: 1, backgroundColor: c.white }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="never">
        {!wide && !web && <View style={{ height: top, backgroundColor: c.navy }} />}
        <View role="main" style={{ flexGrow: 1, paddingBottom: footer ? 72 : 32 }}>{children}</View>
        {footer && <Footer />}
      </ScrollView>
      {bar}
    </View>
  );
}
export const Head = ({ title, text, children }: { title: string; text?: string; children?: ReactNode }) => (
  <View style={{ backgroundColor: c.navy, marginBottom: 36 }}><Wrap style={{ paddingTop: 44, paddingBottom: 36, gap: 14 }}><T v="h1" color={c.cream}>{title}</T>{text ? <T color={c.onNavy} style={{ maxWidth: 620 }}>{text}</T> : null}{children}</Wrap></View>
);
export const Row = ({ children, style, gap = 12 }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) => <View style={[{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap }, style]}>{children}</View>;
/** Side by side on wide screens, stacked on phones. */
export const Split = ({ children, side, gap = 48 }: { children: ReactNode; side: ReactNode; gap?: number }) => { const wide = useWide(); return <View style={{ flexDirection: wide ? 'row' : 'column', gap: wide ? gap : 32, alignItems: wide ? 'flex-start' : 'stretch' }}><View style={wide ? { flex: 1, minWidth: 0, gap: 32 } : { gap: 32 }}>{children}</View><View style={wide ? { width: 370 } : undefined}>{side}</View></View>; };
export function Grid({ children, min = 260, gap = 24 }: { children: ReactNode[]; min?: number; gap?: number }) {
  const [w, setW] = useState(0), n = Math.max(min < 200 ? 2 : 1, Math.floor((w + gap) / (min + gap)));
  return <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>{w > 0 && children.map((x, i) => <View key={i} style={{ width: Math.floor((w - gap * (n - 1)) / n) }}>{x}</View>)}</View>;
}
export const Panel = ({ children, style, dark }: { children: ReactNode; style?: StyleProp<ViewStyle>; dark?: boolean }) => <View style={[{ backgroundColor: dark ? c.navy : c.mist, padding: 24, borderRadius: 10, gap: 16 }, style]}>{children}</View>;
export const Line = () => <View style={{ height: 1, backgroundColor: c.line }} />;
export const Pair = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16 }}><T v={strong ? 'strong' : 'body'} style={{ flexShrink: 1 }}>{label}</T><T v={strong ? 'strong' : 'body'} style={{ fontVariant: ['tabular-nums'] }}>{value}</T></View>;

export function Photo({ src, style, shape = 'plain', label = '', rise }: { src: string; style?: StyleProp<ViewStyle>; shape?: 'arch' | 'plain'; label?: string; rise?: boolean }) {
  return <View {...(rise && web ? { dataSet: { rise: '1' } } as object : {})} style={[{ overflow: 'hidden', backgroundColor: c.mist }, shape === 'arch' ? arch : { borderRadius: 8 }, style]}>{src ? <Image source={mediaSource(src)} accessibilityLabel={label} alt={label} contentFit="cover" transition={200} style={{ width: '100%', height: '100%' }} /> : null}</View>;
}
export const Stars = ({ value, count, dark }: { value: number | null; count: number; dark?: boolean }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} accessible accessibilityLabel={value ? `${value} out of 5 from ${count} reviews` : 'No reviews yet'}>
    {value ? <><Svg width={16} height={16} viewBox="0 0 24 24"><Path fill={dark ? c.cream : '#B77B45'} d="M12 2l3 6.6 7.2.8-5.4 4.8 1.5 7.1L12 17.7 5.7 21.3l1.5-7.1L1.8 9.4 9 8.6z" /></Svg><T v="small" color={dark ? c.white : c.navy}>{value.toFixed(1)} ({count})</T></> : <T v="small" color={dark ? c.onNavy : c.soft}>No reviews yet</T>}
  </View>
);
export const Tag = ({ children, tone = 'plain' }: { children: string; tone?: 'plain' | 'tan' | 'good' | 'bad' }) => { const [bg, ink] = { plain: [c.mist, c.navy], tan: [c.cream, c.navy], good: ['#DDEFE6', c.good], bad: ['#F8E3E0', c.bad] }[tone]; return <View style={{ backgroundColor: bg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 4, alignSelf: 'flex-start' }}><Text style={{ fontFamily: font.medium, fontSize: 13, lineHeight: 18, color: ink }}>{children}</Text></View>; };
export const Notice = ({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'bad' | 'good' }) => <View role={tone === 'bad' ? 'alert' : 'status'} style={{ padding: 16, borderRadius: 8, gap: 10, backgroundColor: tone === 'bad' ? '#F8E3E0' : tone === 'good' ? '#DDEFE6' : c.mist }}>{typeof children === 'string' ? <T color={tone === 'bad' ? c.bad : c.navy}>{children}</T> : children}</View>;
export const Check = ({ ok, children, dark }: { ok: boolean; children: string; dark?: boolean }) => (
  <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }} accessible accessibilityLabel={`${ok ? 'Yes' : 'No'}: ${children}`}>
    <Svg width={20} height={20} viewBox="0 0 24 24" style={{ marginTop: 3 }}><Path d={ok ? 'M4 13l5 5L20 6' : 'M6 6l12 12M18 6L6 18'} stroke={dark ? c.tan : ok ? c.good : c.bad} strokeWidth={3} fill="none" strokeLinecap="round" /></Svg><T color={dark ? c.white : c.navy} style={{ flex: 1 }}>{children}</T>
  </View>
);
export function Loading({ tall }: { tall?: boolean }) { return <View style={{ minHeight: tall ? 420 : 160, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={c.blue} accessibilityLabel="Loading" /></View>; }
export const Empty = ({ title, text, children }: { title: string; text?: string; children?: ReactNode }) => <View style={{ paddingVertical: 48, gap: 12, alignItems: 'flex-start', maxWidth: 560 }}><T v="h2">{title}</T>{text ? <T color={c.soft}>{text}</T> : null}{children}</View>;
export function Problem({ error, retry }: { error: ApiError; retry: () => void }) {
  if (error.status === 401) return <Wrap><Empty title="Sign in to see this" text="We email you a six-digit code. No password needed."><Btn to={`/sign-in?next=${encodeURIComponent(web ? location.pathname + location.search : '/')}`}>Sign in</Btn></Empty></Wrap>;
  return <Wrap><Empty title={error.status === 404 ? 'We could not find that' : 'That did not load'} text={error.message}>{error.status === 404 ? <Btn to="/find">Browse businesses</Btn> : <Btn onPress={retry}>Try again</Btn>}</Empty></Wrap>;
}

/* ---------- Forms ---------- */
export function Field({ label, hint, error, dark, style, multiline, prefix, ...rest }: ComponentProps<typeof TextInput> & { label: string; hint?: string; error?: string; dark?: boolean; prefix?: string }) {
  const [on, setOn] = useState(false);
  return (
    <View style={[{ gap: 6, minWidth: 0 }, style as ViewStyle]}>
      <T v="small" color={dark ? c.onNavy : c.navy} style={{ fontFamily: font.medium }}>{label}</T>
      <View style={{ flexDirection: 'row', alignItems: multiline ? 'flex-start' : 'center', backgroundColor: c.white, borderWidth: 1.5, borderColor: error ? c.bad : on ? c.blue : '#9AA7BC', borderRadius: 6 }}>
        {prefix ? <T style={{ paddingLeft: 14 }}>{prefix}</T> : null}
        <TextInput {...rest} multiline={multiline} accessibilityLabel={label} accessibilityHint={hint} onFocus={(e) => { setOn(true); rest.onFocus?.(e); }} onBlur={(e) => { setOn(false); rest.onBlur?.(e); }} placeholderTextColor="#6F7C93" style={{ flex: 1, minWidth: 0, width: '100%', minHeight: multiline ? 120 : 48, paddingHorizontal: prefix ? 6 : 14, paddingVertical: multiline ? 12 : 0, fontFamily: font.body, fontSize: 16, color: c.navy, textAlignVertical: multiline ? 'top' : 'center' } as TextStyle} />
      </View>
      {error ? <T v="small" color={c.bad}>{error}</T> : hint ? <T v="small" color={dark ? c.onNavy : c.soft}>{hint}</T> : null}
    </View>
  );
}
const Box = ({ label, value, onPress, dark, style, error }: { label: string; value: string; onPress: () => void; dark?: boolean; style?: StyleProp<ViewStyle>; error?: string }) => (
  <View style={[{ gap: 6, minWidth: 0 }, style]}>
    <T v="small" color={dark ? c.onNavy : c.navy} style={{ fontFamily: font.medium }}>{label}</T>
    <Pressable role="button" accessibilityLabel={`${label}: ${value}`} onPress={onPress} style={{ minHeight: 51, justifyContent: 'center', paddingHorizontal: 14, backgroundColor: c.white, borderWidth: 1.5, borderColor: error ? c.bad : '#9AA7BC', borderRadius: 6 }}><T numberOfLines={1}>{value}</T></Pressable>
    {error ? <T v="small" color={c.bad}>{error}</T> : null}
  </View>
);
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const wide = useWide(), bottom = useSafeAreaInsets().bottom;
  return (
    <Modal visible={open} transparent animationType={wide ? 'fade' : 'slide'} onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: wide ? 'center' : 'flex-end', alignItems: 'center' }}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(32,41,64,.66)' }]} />
        <View style={{ width: '100%', maxWidth: 480, maxHeight: '88%', backgroundColor: c.white, borderRadius: 12, borderBottomLeftRadius: wide ? 12 : 0, borderBottomRightRadius: wide ? 12 : 0, paddingBottom: bottom }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: 20, paddingBottom: 8 }}><T v="h2" style={{ flex: 1 }}>{title}</T><Btn kind="quiet" small onPress={onClose}>Close</Btn></View>
          <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 8, gap: 16 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}
export function Choose({ label, value, options, onChange, dark, style, error }: { label: string; value: string; options: { id: string; label: string }[]; onChange: (id: string) => void; dark?: boolean; style?: StyleProp<ViewStyle>; error?: string }) {
  const [open, setOpen] = useState(false);
  return <><Box label={label} dark={dark} style={style} error={error} value={options.find((o) => o.id === value)?.label ?? 'Choose'} onPress={() => setOpen(true)} />
    <Sheet open={open} onClose={() => setOpen(false)} title={label}><View>{options.map((o) => <Pressable key={o.id} role="button" accessibilityState={{ selected: o.id === value }} onPress={() => { onChange(o.id); setOpen(false); }} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 6, backgroundColor: o.id === value ? c.cream : 'transparent' }}><T v={o.id === value ? 'strong' : 'body'}>{o.label}</T></Pressable>)}</View></Sheet></>;
}
const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
export function Calendar({ value, onPick, min, marked = [] }: { value: string; onPick: (d: string) => void; min?: string; marked?: string[] }) {
  const start = value || min || new Date().toISOString().slice(0, 10), [ym, setYm] = useState([+start.slice(0, 4), +start.slice(5, 7) - 1]), [y, m] = ym;
  const first = new Date(Date.UTC(y, m, 1)).getUTCDay(), days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const move = (n: number) => { const d = new Date(Date.UTC(y, m + n, 1)); setYm([d.getUTCFullYear(), d.getUTCMonth()]); };
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Btn small kind="quiet" onPress={() => move(-1)} label="Previous month">Back</Btn><T v="h3">{new Date(Date.UTC(y, m, 1)).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</T><Btn small kind="quiet" onPress={() => move(1)} label="Next month">Next</Btn></View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <View key={i} style={{ width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 6 }}><T v="small" color={c.soft}>{d}</T></View>)}
        {Array.from({ length: first }, (_, i) => <View key={'b' + i} style={{ width: `${100 / 7}%` }} />)}
        {Array.from({ length: days }, (_, i) => { const d = iso(y, m, i + 1), off = Boolean(min && d < min), on = d === value || marked.includes(d); return <Pressable key={d} role="button" disabled={off} accessibilityState={{ selected: on, disabled: off }} accessibilityLabel={new Date(d + 'T12:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })} onPress={() => onPick(d)} style={{ width: `${100 / 7}%`, height: 46, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 40, height: 42, alignItems: 'center', justifyContent: 'center', borderTopLeftRadius: 20, borderTopRightRadius: 20, borderRadius: 4, backgroundColor: on ? c.tan : 'transparent' }}><T v={on ? 'strong' : 'body'} color={off ? '#A9B3C4' : c.navy}>{i + 1}</T></View></Pressable>; })}
      </View>
    </View>
  );
}
export function DateField({ label, value, onChange, min, dark, style, error }: { label: string; value: string; onChange: (d: string) => void; min?: string; dark?: boolean; style?: StyleProp<ViewStyle>; error?: string }) {
  const [open, setOpen] = useState(false);
  return <><Box label={label} dark={dark} style={style} error={error} value={value ? new Date(value + 'T12:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : 'Pick a date'} onPress={() => setOpen(true)} /><Sheet open={open} onClose={() => setOpen(false)} title={label}><Calendar value={value} min={min} onPick={(d) => { onChange(d); setOpen(false); }} /></Sheet></>;
}
export const TIMES = Array.from({ length: 36 }, (_, i) => { const h = 6 + Math.floor(i / 2), m = i % 2 ? '30' : '00'; return { id: `${String(h).padStart(2, '0')}:${m}`, label: `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}` }; });
export const Toggle = ({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) => (
  <Pressable role="checkbox" aria-checked={on} accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={() => onChange(!on)} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 44 }}>
    <View style={{ width: 26, height: 26, borderWidth: 1.5, borderColor: on ? c.navy : '#9AA7BC', backgroundColor: on ? c.navy : c.white, borderRadius: 4, borderTopLeftRadius: 13, borderTopRightRadius: 13, alignItems: 'center', justifyContent: 'center' }}>{on && <Svg width={16} height={16} viewBox="0 0 24 24"><Path d="M4 13l5 5L20 6" stroke={c.cream} strokeWidth={3.5} fill="none" /></Svg>}</View><T style={{ flexShrink: 1 }}>{label}</T>
  </Pressable>
);
export function Stepper({ value, onChange, max = 2000, label }: { value: number; onChange: (n: number) => void; max?: number; label: string }) {
  const Side = ({ d, l }: { d: number; l: string }) => <Pressable role="button" accessibilityLabel={l} disabled={value + d < 0 || value + d > max} onPress={() => onChange(value + d)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 22, color: c.navy, fontFamily: font.medium }}>{d > 0 ? '+' : '−'}</Text></Pressable>;
  return <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderColor: '#9AA7BC', borderRadius: 6, alignSelf: 'flex-start', backgroundColor: c.white }}><Side d={-1} l={`Fewer ${label}`} /><TextInput accessibilityLabel={`How many ${label}`} inputMode="numeric" value={String(value)} onChangeText={(t) => onChange(Math.min(max, Number(t.replace(/\D/g, '')) || 0))} style={{ width: 56, height: 44, textAlign: 'center', fontFamily: font.bold, fontSize: 16, color: c.navy }} /><Side d={1} l={`More ${label}`} /></View>;
}
export const dollars = (cents: number | null | undefined) => (cents ? String(cents / 100) : '');
export const cents = (t: string) => Math.round((Number(t.replace(/[^0-9.]/g, '')) || 0) * 100);
