import { useState, type ReactNode } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import { LOOK } from '../brand/look';
import { c, font } from '../brand/theme';
import { go } from '../lib/nav';
import { EVENT_TYPES, eventType, LAUNCH_ZIP } from '../shared/catalog';
import { addDays, prettyDate, todayCentral, zipCity } from '../shared/rules';
import { Big } from '../ui/day';
import { Btn, Calendar, Chips, Field, Go, Page, Photo, Row, Sheet, Stage, T, usePad, useWide } from '../ui/kit';
import { Header } from '../ui/shell';
import { Word } from '../ui/word';
import { web as onWeb } from '../brand/theme';
import { Home as KitHome } from '../exp/host';

const SAY: Record<string, string> = { wedding: 'wedding', birthday: 'birthday', kids: 'kids’ party', baby: 'baby shower', reunion: 'family reunion', holiday: 'holiday party', other: 'get-together' };
/** A word in the headline that you can change. */
const Pick = ({ children, label, onPress }: { children: string; label: string; onPress: () => void }) => <Text role="button" accessibilityLabel={`${label}: ${children}. Change`} onPress={onPress} {...({ tabIndex: 0, onKeyDown: (e: { key: string; preventDefault: () => void }) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPress(); } } } as object)} style={{ color: c.cream, textDecorationLine: 'underline', textDecorationColor: c.tan, ...({ textUnderlineOffset: '0.18em', textDecorationThickness: 2 } as object) }}>{children}</Text>;
const Tall = ({ look, h, title, text, to, position, label }: { look: keyof typeof LOOK; h: number; title: string; text: string; to: string; position: string; label: string }) => { const wide = useWide(); return <Go to={to} label={title} style={{ flex: wide ? 1 : undefined, gap: 20 }}><Photo look={LOOK[look]} label={label} position={position} style={{ height: wide ? h : 420 }} /><View style={{ gap: 6 }}><T v="h2" level={3} style={wide ? { fontSize: 42, lineHeight: 50 } : undefined}>{title}</T><T color={c.soft} style={{ maxWidth: 340 }}>{text}</T></View></Go>; };
const Part = ({ who, title, text, to }: { who: string; title: string; text: string; to: string }) => { const wide = useWide(); return <Go to={to} label={`${who}: ${title}`} style={{ flex: wide ? 1 : undefined, borderTopWidth: 2, borderTopColor: c.cream, paddingTop: 22, gap: 10 }}><T color={c.onNavy}>{who}</T><T v="h2" level={3} color={c.white}>{title}</T><T color={c.onNavy} style={{ maxWidth: 320 }}>{text}</T></Go>; };

function Home() {
  const wide = useWide(), pad = usePad(), w = useWindowDimensions().width, inner = Math.min(w, 1600) - pad * 2;
  const [type, setType] = useState('wedding'), [date, setDate] = useState(addDays(todayCentral(), 71)), [guests, setGuests] = useState('120'), [zip, setZip] = useState(LAUNCH_ZIP), [edit, setEdit] = useState<'' | 'type' | 'guests' | 'date' | 'zip'>('');
  const city = zipCity(zip), q = new URLSearchParams({ type, date, guests, zip });
  const wrap = (children: ReactNode, style?: object) => <View style={[{ width: '100%', maxWidth: 1600, alignSelf: 'center', paddingHorizontal: pad }, style]}>{children}</View>;
  const headline = Math.min(wide ? 60 : 50, Math.max(40, w * (wide ? 0.041 : 0.125)));
  const close = () => setEdit('');
  return (
    <Page>
      <Stage style={{ paddingBottom: wide ? 88 : 40, minHeight: wide ? 780 : undefined }}>
        <Header over />
        {wrap(<>
          <Word type={type} width={wide ? Math.min(800, inner * 0.57) : Math.min(inner * 0.9, 420)} />
          <View style={{ flex: wide ? 1 : undefined, gap: wide ? 36 : 28, maxWidth: 560 }}>
            <Text role="heading" {...({ 'aria-level': 1 } as object)} style={{ fontFamily: font.title, fontSize: headline, lineHeight: headline * 1.24, letterSpacing: -headline * 0.01, color: c.white }}>We’re planning a <Pick label="Kind of event" onPress={() => setEdit('type')}>{SAY[type]}</Pick> for <Pick label="Guests" onPress={() => setEdit('guests')}>{guests || '120'}</Pick> on <Pick label="Date" onPress={() => setEdit('date')}>{prettyDate(date, { month: 'long', day: 'numeric' })}</Pick> in <Pick label="Place" onPress={() => setEdit('zip')}>{city ?? 'Frisco'}</Pick>.</Text>
            <View style={{ gap: 18, alignItems: 'flex-start' }}><Btn to={`/find?${q}`} style={{ minWidth: 230, alignSelf: wide ? 'flex-start' : 'stretch' }}>See who’s free</Btn><T color={c.white} style={{ maxWidth: 360 }}>Tap an underlined word to change it. We show the spaces, vendors and rentals open on your date.</T><Row><Btn small kind="glow" to={`/plan/new?${q}`}>Or start with a checklist</Btn><Btn small kind="glow" to={`/start?${q}`}>Or tell us, and we’ll plan it with you</Btn></Row></View>
          </View>
        </>, { flexDirection: wide ? 'row' : 'column', alignItems: wide ? 'flex-end' : 'stretch', justifyContent: 'space-between', gap: wide ? Math.min(150, w * 0.08) : 40, paddingTop: wide ? 36 : 20 })}
      </Stage>

      {wrap(<>
        <Tall look="votive" h={620} position="70% 60%" title="Weddings" text="Ceremony, reception, and the forty small things between them." to="/plan/new?type=wedding" label="Glass candle holders hanging beside gilt chairs" />
        <Tall look="kids" h={460} position="50% 40%" title="Kids’ parties" text="The bounce house, the cake, and someone to take it all down." to="/plan/new?type=kids" label="A child in a hoodie looking into an inflatable castle" />
        <Tall look="birthday" h={540} position="72% 60%" title="Milestones" text="Light-up numbers, balloons, and a room that fits everyone." to="/plan/new?type=birthday" label="Light-up number 50 beside blue and gold balloons" />
      </>, { flexDirection: wide ? 'row' : 'column', alignItems: wide ? 'flex-end' : 'stretch', gap: wide ? 32 : 56, paddingVertical: wide ? 128 : 72 })}

      <View style={{ backgroundColor: c.card, flexDirection: wide ? 'row' : 'column', alignItems: 'center' }}>
        <Photo src="/demo/chair-cut.png" label="White folding chair" style={{ width: wide ? '50%' : '100%', height: wide ? 720 : 420 }} />
        <View style={{ flex: wide ? 1 : undefined, width: wide ? undefined : '100%', gap: 28, paddingHorizontal: pad, paddingBottom: wide ? 72 : 64, paddingTop: wide ? 72 : 8, paddingRight: wide ? w * 0.07 : pad }}>
          <T v="hero" level={2}>120 chairs, set before anyone arrives</T>
          <T style={{ fontSize: 19, lineHeight: 30, maxWidth: 520 }}>Pick the day, the drop-off and the pickup. Pay once. A driver brings it all, sends you a photo when it’s in place, and collects it when you said.</T>
          <Btn kind="navy" to="/rentals">Browse rentals</Btn>
        </View>
      </View>

      <Stage style={{ paddingVertical: wide ? 112 : 64 }}>{wrap(<>
        <View style={{ flexDirection: wide ? 'row' : 'column', alignItems: wide ? 'flex-end' : 'flex-start', justifyContent: 'space-between', gap: 24 }}><T v="hero" level={2} color={c.white} style={{ maxWidth: wide ? 440 : undefined }}>Everyone works from your timeline</T><Big size={Math.min(480, wide ? w * 0.31 : w * 0.47)}>8:42</Big></View>
        <View style={{ flexDirection: wide ? 'row' : 'column', gap: wide ? 32 : 40, marginTop: wide ? 56 : 28 }}>
          <Part who="You" title="Your chairs arrive." text="The next stop is yours. Nothing you need to do." to="/plan" />
          <Part who="Your vendor" title="120 chairs, out." text="Back in the shop that night, ready for the next party." to="/business" />
          <Part who="Your driver" title="The venue, back gate." text="Gate code, load list and who to call, on one screen." to="/driver" />
        </View></>)}</Stage>

      <View style={{ backgroundColor: c.deep }}>
        <Photo look={LOOK.holiday} label="Light-up letters on a lawn at night" position="50% 62%" style={{ height: wide ? Math.min(640, w * 0.4) : 300 }} />
        {wrap(([['Invitations to banners, printed and at your door', 'Open the print shop', '/print'], [`Fill your Saturdays with bookings that fit`, 'List your business', '/business'], ['See the pay, miles and time before you take a run', 'Drive with Venue 44', '/driver']] as const).map(([t, b, to], i) => <View key={to} style={{ flex: wide ? 1 : undefined, gap: 32, justifyContent: 'space-between', alignItems: 'flex-start' }}><T v="h1" level={2} color={c.cream} style={wide ? { fontSize: 50, lineHeight: 60, maxWidth: 400 } : undefined}>{t}</T><Btn kind={i === 0 ? 'tan' : 'cream'} to={to}>{b}</Btn></View>), { flexDirection: wide ? 'row' : 'column', gap: wide ? 64 : 64, paddingTop: wide ? 88 : 56, paddingBottom: 8 })}
      </View>
      <View style={{ height: 120, marginBottom: -120, backgroundColor: c.deep }} />

      <Sheet open={edit === 'type'} onClose={close} title="What are you planning?"><Chips value={type} onChange={(t) => { setType(t); setGuests(String(eventType(t).guests)); close(); }} options={EVENT_TYPES.map((e) => ({ id: e.id, label: e.label }))} /></Sheet>
      <Sheet open={edit === 'guests'} onClose={close} title="How many guests?"><Field label="Guests" autoFocus inputMode="numeric" maxLength={4} value={guests} onChangeText={(t) => setGuests(t.replace(/\D/g, ''))} onSubmitEditing={close} /><Btn disabled={!Number(guests)} onPress={close}>Done</Btn></Sheet>
      <Sheet open={edit === 'date'} onClose={close} title="When is it?"><Calendar value={date} min={addDays(todayCentral(), 1)} onPick={(d) => { setDate(d); close(); }} /></Sheet>
      <Sheet open={edit === 'zip'} onClose={close} title="Where is it?"><Field label="ZIP" autoFocus inputMode="numeric" maxLength={5} value={zip} onChangeText={(t) => setZip(t.replace(/\D/g, ''))} onSubmitEditing={() => city && close()} hint={city ? `${city}, Texas` : zip.length === 5 ? 'We only cover North Texas for now. Try a ZIP near Frisco.' : undefined} /><Btn disabled={!city} onPress={close}>Done</Btn></Sheet>
    </Page>
  );
}

export default onWeb ? KitHome : Home;
