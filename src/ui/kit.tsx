import { Image } from 'expo-image';
import { Link, type Href } from 'expo-router';
import { createContext, useContext, useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { GLIMMER, c, font, MAX, web, WIDE } from '../brand/theme';
import { mediaSource, type ApiError } from '../lib/api';
import { go } from '../lib/nav';
import { Footer } from './shell';
import { Shimmer } from './shimmer';

export const useWide = () => useWindowDimensions().width >= WIDE;
export const usePad = () => { const w = useWindowDimensions().width; return w >= WIDE ? Math.min(64, w * 0.04) : 24; };
/** Where the page's text column starts, for bands that run to the edge of the screen. */
export const useEdge = () => { const w = useWindowDimensions().width, p = usePad(); return Math.max(p, (w - MAX) / 2); };
/** True while drawing on the sequin cloth. */
const OnCloth = createContext(false);

/* ---------- Text ---------- */
const sizes = { mega: [176, 160, font.title], hero: [104, 92, font.title], h1: [72, 66, font.title], h2: [40, 38, font.title], h3: [18, 25, font.bold], body: [16, 25, font.body], strong: [16, 25, font.bold], small: [14, 21, font.body] } as const;
/** Keeps small light text clear of the glints behind it. Invisible on plain navy. */
export const SHADE = !GLIMMER ? {} : web ? ({ textShadow: '0 0 3px #1b2438, 0 0 8px #1b2438, 0 0 16px #1b2438' } as object) : { textShadowColor: '#1b2438', textShadowRadius: 8 };
const EVEN = web ? ({ textWrap: 'balance' } as object) : {};
export function T({ v = 'body', color = c.ink, center, style, children, level, ...rest }: TextProps & { v?: keyof typeof sizes; color?: string; center?: boolean; level?: 1 | 2 | 3 }) {
  const wide = useWide(), [size, line, family] = sizes[v], k = wide ? 1 : v === 'mega' ? 0.9 : v === 'hero' ? 0.62 : v === 'h1' ? 0.74 : v === 'h2' ? 0.86 : 1;
  const cloth = useContext(OnCloth), pale = cloth && family !== font.title && (color === c.white || color === c.onNavy);
  const h = level ?? (v === 'hero' || v === 'h1' ? 1 : v === 'h2' ? 2 : v === 'h3' ? 3 : 0);
  return <Text {...rest} {...(h ? { role: 'heading', 'aria-level': h } as object : {})} style={[{ fontSize: size * k, lineHeight: line * k, fontFamily: family, letterSpacing: family === font.title ? size * k * 0.004 : undefined, textTransform: family === font.title ? 'uppercase' : undefined, color, textAlign: center ? 'center' : undefined, ...(pale ? SHADE : family === font.title ? EVEN : {}) }, style]}>{children}</Text>;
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
type Kind = 'tan' | 'navy' | 'line' | 'cream' | 'quiet' | 'glow' | 'danger';
const kinds: Record<Kind, [string, string, string]> = { tan: [c.tan, c.onTan, c.tan], navy: [c.deep, c.cream, c.rule], line: ['rgba(34,30,84,.35)', c.white, '#5A5F9A'], cream: ['transparent', c.white, c.dusk], glow: ['transparent', c.cream, 'transparent'], quiet: ['transparent', c.blue, 'transparent'], danger: ['transparent', c.bad, c.bad] };
export function Btn({ children, onPress, to, kind = 'tan', busy, disabled, small, style, label }: { children: string; onPress?: () => void; to?: string; kind?: Kind; busy?: boolean; disabled?: boolean; small?: boolean; style?: StyleProp<ViewStyle>; label?: string }) {
  const [bg, ink, edge] = kinds[kind], cloth = useContext(OnCloth), bare = kind === 'quiet' || kind === 'glow';
  const box: ViewStyle = { minHeight: web ? (small ? 44 : 46) : small ? 46 : 60, paddingHorizontal: bare ? 0 : web ? (small ? 18 : 22) : small ? 20 : 30, backgroundColor: bg, borderWidth: bare ? 0 : 2, borderColor: edge, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10, alignSelf: 'flex-start', opacity: disabled ? 0.45 : 1, borderRadius: 999, ...(kind === 'tan' && web ? ({ backgroundImage: 'linear-gradient(180deg,rgba(255,255,255,.45) 0%,rgba(255,255,255,.1) 46%,rgba(255,255,255,0) 54%,rgba(255,255,255,.15) 100%),linear-gradient(45deg,rgba(255,255,255,.55) 0%,transparent 16%,transparent 84%,rgba(255,255,255,.55) 100%),linear-gradient(135deg,#F1DDB5 0%,#E6C49A 48%,#DAAD83 100%)', borderWidth: 1, borderColor: 'rgba(32,41,64,.14)', boxShadow: 'inset 2px -2px 1px -1px rgba(255,255,255,.94), inset -2px 2px 1px -1px rgba(255,255,255,.9), inset 0 0 2px rgba(32,41,64,.3), 0 6px 16px -6px rgba(138,95,53,.4)' } as object) : {}) };
  const inside = <>{busy && <ActivityIndicator color={ink} size="small" />}<Text style={{ fontFamily: font.bold, fontSize: web ? 14 : small ? 15 : 17, color: ink, ...(cloth && kind === 'glow' ? SHADE : {}), textDecorationLine: kind === 'quiet' || kind === 'glow' ? 'underline' : 'none', textAlign: 'center' }}>{children}</Text></>;
  if (to) return <Go to={to} label={label} style={[box, style]}>{inside}</Go>;
  return <Pressable role="button" accessibilityLabel={label} accessibilityState={{ disabled: disabled || busy, busy }} disabled={disabled || busy} onPress={onPress} style={({ pressed }) => [box, anim as ViewStyle, pressed && { transform: [{ scale: 0.98 }] }, style]}>{inside}</Pressable>;
}
export const Chip = ({ on, children, onPress, dark }: { on?: boolean; children: string; onPress: () => void; dark?: boolean }) => (
  <Pressable role="button" aria-pressed={on} accessibilityState={{ selected: on }} onPress={onPress} style={[anim as ViewStyle, { minHeight: 46, paddingHorizontal: 18, borderWidth: 1.5, justifyContent: 'center', borderRadius: 999, borderColor: on ? c.cream : c.rule, backgroundColor: on ? c.cream : 'transparent' }]}>
    <Text style={{ fontFamily: font.medium, fontSize: 15, color: on ? c.onTan : c.ink }}>{children}</Text>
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
export function Page({ children, footer = true, bar, dark }: { children: ReactNode; footer?: boolean; bar?: ReactNode; dark?: boolean }) {
  const top = useSafeAreaInsets().top, wide = useWide();
  return (
    <View style={{ flex: 1, backgroundColor: dark ? c.deep : c.paper }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="never">
        {!wide && !web && <View style={{ height: top, backgroundColor: c.deep }} />}
        <View role="main" style={{ flexGrow: 1, paddingBottom: footer ? 120 : 48 }}>{children}</View>
        {footer && <Footer />}
      </ScrollView>
      {bar}
    </View>
  );
}
/** The sequin cloth, with room for a title on it. */
export const Stage = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[{ backgroundColor: c.deep, overflow: 'hidden' }, style]}>{GLIMMER && <Shimmer />}<OnCloth.Provider value={GLIMMER}>{children}</OnCloth.Provider></View>;
export function Head({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  const wide = useWide();
  return <Stage style={{ marginBottom: wide ? 64 : 40 }}><Wrap style={{ paddingTop: wide ? 88 : 48, paddingBottom: wide ? 64 : 36, gap: 18 }}><T v="hero" color={c.cream}>{title}</T>{text ? <T color={c.white} style={{ maxWidth: 560, fontSize: 18, lineHeight: 28 }}>{text}</T> : null}{children ? <View style={{ gap: 22, marginTop: wide ? 20 : 8 }}>{children}</View> : null}</Wrap></Stage>;
}
export const Row = ({ children, style, gap = 12 }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) => <View style={[{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap }, style]}>{children}</View>;
/** Side by side on wide screens, stacked on phones. */
export const Split = ({ children, side, gap = 88 }: { children: ReactNode; side: ReactNode; gap?: number }) => { const wide = useWide(); return <View style={{ flexDirection: wide ? 'row' : 'column', gap: wide ? gap : 44, alignItems: wide ? 'flex-start' : 'stretch' }}><View style={wide ? { flex: 1, minWidth: 0, gap: 44 } : { gap: 44 }}>{children}</View><View style={wide ? { width: 400 } : undefined}>{side}</View></View>; };
export function Grid({ children, min = 260, gap = 24 }: { children: ReactNode[]; min?: number; gap?: number }) {
  const [w, setW] = useState(0), n = Math.max(min < 200 ? 2 : 1, Math.floor((w + gap) / (min + gap)));
  return <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>{w > 0 && children.map((x, i) => <View key={i} style={{ width: Math.floor((w - gap * (n - 1)) / n) }}>{x}</View>)}</View>;
}
export const Panel = ({ children, style, dark }: { children: ReactNode; style?: StyleProp<ViewStyle>; dark?: boolean }) => <View style={[{ gap: 18 }, dark ? { backgroundColor: c.deep, padding: 28 } : { borderTopWidth: 2, borderTopColor: c.rule, paddingTop: 22 }, style]}>{children}</View>;
export const Line = () => <View style={{ height: 1, backgroundColor: c.line }} />;
export const Pair = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16 }}><T v={strong ? 'strong' : 'body'} style={{ flexShrink: 1 }}>{label}</T><T v={strong ? 'strong' : 'body'} style={{ fontVariant: ['tabular-nums'] }}>{value}</T></View>;

/** A cut-out (PNG) stands on champagne. Everything else fills its frame. */
export function Photo({ src, look, style, label = '', position }: { src?: string; look?: number; style?: StyleProp<ViewStyle>; label?: string; position?: string }) {
  const cut = Boolean(src && /\.png$/.test(src));
  return <View style={[{ overflow: 'hidden', backgroundColor: cut ? c.cream : c.line }, style]}>{src || look ? <Image source={look ?? mediaSource(src!)} accessibilityLabel={label} alt={label} contentFit={cut ? 'contain' : 'cover'} contentPosition={position ? { left: position.split(' ')[0] as '50%', top: position.split(' ')[1] as '50%' } : undefined} transition={240} style={cut ? { width: '78%', height: '86%', margin: 'auto' } : { width: '100%', height: '100%' }} /> : null}</View>;
}
export const Stars = ({ value, count, dark }: { value: number | null; count: number; dark?: boolean }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} accessible accessibilityLabel={value ? `${value} out of 5 from ${count} reviews` : 'No reviews yet'}>
    {value ? <><Svg width={16} height={16} viewBox="0 0 24 24"><Path fill={dark ? c.cream : c.ink} d="M12 2l3 6.6 7.2.8-5.4 4.8 1.5 7.1L12 17.7 5.7 21.3l1.5-7.1L1.8 9.4 9 8.6z" /></Svg><T v="small" color={dark ? c.white : c.ink}>{value.toFixed(1)} ({count})</T></> : <T v="small" color={dark ? c.onNavy : c.soft}>No reviews yet</T>}
  </View>
);
export const Tag = ({ children, tone = 'plain' }: { children: string; tone?: 'plain' | 'tan' | 'good' | 'bad' }) => { const [bg, ink] = { plain: [c.mist, c.ink], tan: [c.cream, c.onTan], good: ['rgba(111,214,163,.14)', c.good], bad: ['rgba(255,107,107,.14)', c.bad] }[tone]; return <View style={{ backgroundColor: bg, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, alignSelf: 'flex-start' }}><Text style={{ fontFamily: font.medium, fontSize: 13, lineHeight: 18, color: ink }}>{children}</Text></View>; };
export const Notice = ({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'bad' | 'good' }) => <View role={tone === 'bad' ? 'alert' : 'status'} style={{ padding: 18, gap: 10, backgroundColor: tone === 'bad' ? 'rgba(255,107,107,.14)' : tone === 'good' ? 'rgba(111,214,163,.14)' : c.mist }}>{typeof children === 'string' ? <T color={tone === 'bad' ? c.bad : c.ink}>{children}</T> : children}</View>;
export const Check = ({ ok, children, dark }: { ok: boolean; children: string; dark?: boolean }) => (
  <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }} accessible accessibilityLabel={`${ok ? 'Yes' : 'No'}: ${children}`}>
    <Svg width={20} height={20} viewBox="0 0 24 24" style={{ marginTop: 3 }}><Path d={ok ? 'M4 13l5 5L20 6' : 'M6 6l12 12M18 6L6 18'} stroke={dark ? c.tan : ok ? c.good : c.bad} strokeWidth={2.4} fill="none" /></Svg><T color={dark ? c.white : c.ink} style={{ flex: 1 }}>{children}</T>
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
      <T v="small" color={dark ? c.onNavy : c.ink} style={{ fontFamily: font.medium }}>{label}</T>
      <View style={{ flexDirection: 'row', alignItems: multiline ? 'flex-start' : 'center', borderBottomWidth: 2, borderBottomColor: error ? c.bad : on ? (dark ? c.tan : c.ink) : dark ? c.dusk : c.edge }}>
        {prefix ? <T color={dark ? c.white : c.ink} style={{ fontSize: 19 }}>{prefix}</T> : null}
        <TextInput {...rest} multiline={multiline} accessibilityLabel={label} accessibilityHint={hint} onFocus={(e) => { setOn(true); rest.onFocus?.(e); }} onBlur={(e) => { setOn(false); rest.onBlur?.(e); }} placeholderTextColor={dark ? '#AEB6C9' : '#6F7C93'} style={{ flex: 1, minWidth: 0, width: '100%', minHeight: multiline ? 120 : 48, paddingHorizontal: prefix ? 4 : 0, paddingVertical: multiline ? 10 : 0, fontFamily: font.medium, fontSize: 19, color: dark ? c.white : c.ink, outlineStyle: 'none' as never, textAlignVertical: multiline ? 'top' : 'center' } as TextStyle} />
      </View>
      {error ? <T v="small" color={c.bad}>{error}</T> : hint ? <T v="small" color={dark ? c.onNavy : c.soft}>{hint}</T> : null}
    </View>
  );
}
const Box = ({ label, value, onPress, dark, style, error }: { label: string; value: string; onPress: () => void; dark?: boolean; style?: StyleProp<ViewStyle>; error?: string }) => (
  <View style={[{ gap: 6, minWidth: 0 }, style]}>
    <T v="small" color={dark ? c.onNavy : c.ink} style={{ fontFamily: font.medium }}>{label}</T>
    <Pressable role="button" accessibilityLabel={`${label}: ${value}`} onPress={onPress} style={{ minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderBottomWidth: 2, borderBottomColor: error ? c.bad : dark ? c.dusk : c.edge }}><Text numberOfLines={1} style={{ fontFamily: font.medium, fontSize: 19, color: dark ? c.white : c.ink, flexShrink: 1 }}>{value}</Text><Svg width={14} height={14} viewBox="0 0 24 24"><Path d="M3 8l9 9 9-9" stroke={dark ? c.tan : c.ink} strokeWidth={2.6} fill="none" /></Svg></Pressable>
    {error ? <T v="small" color={c.bad}>{error}</T> : null}
  </View>
);
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const wide = useWide(), bottom = useSafeAreaInsets().bottom;
  return (
    <Modal visible={open} transparent animationType={wide ? 'fade' : 'slide'} onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: wide ? 'center' : 'flex-end', alignItems: 'center' }}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(18,24,40,.72)' }]} />
        <View style={{ width: '100%', maxWidth: 480, maxHeight: '88%', backgroundColor: c.paper, paddingBottom: bottom }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: 28, paddingBottom: 8 }}><T v="h2" style={{ flex: 1 }}>{title}</T><Btn kind="quiet" small onPress={onClose}>Close</Btn></View>
          <ScrollView contentContainerStyle={{ padding: 28, paddingTop: 12, gap: 20 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}
export function Choose({ label, value, options, onChange, dark, style, error }: { label: string; value: string; options: { id: string; label: string }[]; onChange: (id: string) => void; dark?: boolean; style?: StyleProp<ViewStyle>; error?: string }) {
  const [open, setOpen] = useState(false);
  return <><Box label={label} dark={dark} style={style} error={error} value={options.find((o) => o.id === value)?.label ?? 'Choose'} onPress={() => setOpen(true)} />
    <Sheet open={open} onClose={() => setOpen(false)} title={label}><View>{options.map((o) => <Pressable key={o.id} role="button" accessibilityState={{ selected: o.id === value }} onPress={() => { onChange(o.id); setOpen(false); }} style={{ minHeight: 54, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: c.line, backgroundColor: o.id === value ? c.card : 'transparent', paddingHorizontal: o.id === value ? 14 : 0 }}><T v={o.id === value ? 'strong' : 'body'} color={o.id === value ? c.cream : c.ink}>{o.label}</T></Pressable>)}</View></Sheet></>;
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
        {Array.from({ length: days }, (_, i) => { const d = iso(y, m, i + 1), off = Boolean(min && d < min), on = d === value || marked.includes(d); return <Pressable key={d} role="button" disabled={off} accessibilityState={{ selected: on, disabled: off }} accessibilityLabel={new Date(d + 'T12:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })} onPress={() => onPick(d)} style={{ width: `${100 / 7}%`, height: 46, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 40, height: 42, alignItems: 'center', justifyContent: 'center', borderTopLeftRadius: 20, borderTopRightRadius: 20, backgroundColor: on ? c.tan : 'transparent' }}><T v={on ? 'strong' : 'body'} color={off ? c.dusk : on ? c.onTan : c.ink}>{i + 1}</T></View></Pressable>; })}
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
    <View style={{ width: 26, height: 26, borderWidth: 1.5, borderColor: on ? c.tan : c.rule, backgroundColor: on ? c.tan : 'transparent', borderTopLeftRadius: 13, borderTopRightRadius: 13, alignItems: 'center', justifyContent: 'center' }}>{on && <Svg width={16} height={16} viewBox="0 0 24 24"><Path d="M4 13l5 5L20 6" stroke={c.onTan} strokeWidth={3.5} fill="none" /></Svg>}</View><T style={{ flexShrink: 1 }}>{label}</T>
  </Pressable>
);
export function Stepper({ value, onChange, max = 2000, label, step = 1 }: { value: number; onChange: (n: number) => void; max?: number; label: string; step?: number }) {
  const Side = ({ d, l }: { d: number; l: string }) => <Pressable role="button" accessibilityLabel={l} disabled={d < 0 ? value < 1 : value >= max} onPress={() => onChange(Math.min(max, Math.max(0, value + d)))} style={{ width: 46, height: 52, alignItems: 'center', justifyContent: 'center' }}><Svg width={18} height={18} viewBox="0 0 18 18"><Path d={d > 0 ? 'M9 1v16M1 9h16' : 'M1 9h16'} stroke={c.ink} strokeWidth={2} /></Svg></Pressable>;
  return <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start' }}><Side d={-step} l={`Fewer ${label}`} /><TextInput accessibilityLabel={`How many ${label}`} inputMode="numeric" value={String(value)} onChangeText={(t) => onChange(Math.min(max, Number(t.replace(/\D/g, '')) || 0))} style={{ width: 84, height: 52, textAlign: 'center', fontFamily: font.title, fontSize: 36, color: c.ink, padding: 0 }} /><Side d={step} l={`More ${label}`} /></View>;
}
export const dollars = (cents: number | null | undefined) => (cents ? String(cents / 100) : '');
export const cents = (t: string) => Math.round((Number(t.replace(/[^0-9.]/g, '')) || 0) * 100);
