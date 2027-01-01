import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { c, font } from '../brand/theme';
import { useCart } from '../lib/cart';
import { useSession } from '../lib/session';
import { Btn, Go, Row, Sheet, T, useWide, Wrap } from './kit';

const logo = require('../../assets/logo-dark-bg.png');
const customer = [['/find', 'Find vendors'], ['/rentals', 'Rentals'], ['/print', 'Print shop'], ['/plan', 'My events'], ['/inbox', 'Inbox']] as const;
const business = [['/business/dashboard', 'Dashboard'], ['/business/leads', 'Requests'], ['/business/bookings', 'Bookings'], ['/business/items', 'Items'], ['/business/profile', 'Profile'], ['/business/membership', 'Membership']] as const;
export const onBusinessSide = (path: string) => business.some(([p]) => path.startsWith(p));

function Count({ n }: { n: number }) {
  if (!n) return null;
  // The key restarts the pop each time the number changes.
  return <Animated.View key={n} style={{ minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: c.tan, alignItems: 'center', justifyContent: 'center', animationName: { from: { transform: [{ scale: 0.4 }] }, '60%': { transform: [{ scale: 1.25 }] }, to: { transform: [{ scale: 1 }] } }, animationDuration: '320ms' }}><Text style={{ fontFamily: font.bold, fontSize: 12, color: c.navy }}>{n > 99 ? '99+' : n}</Text></Animated.View>;
}
export function Header() {
  const path = usePathname(), wide = useWide(), cart = useCart(), { user, business: mine } = useSession(), top = useSafeAreaInsets().top;
  const biz = onBusinessSide(path), links = biz ? business : customer;
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  return (
    <View role="banner" style={{ backgroundColor: c.navy, paddingTop: top, zIndex: 5, borderBottomWidth: 1, borderBottomColor: c.blue }}>
      <Wrap style={{ flexDirection: 'row', alignItems: 'center', height: wide ? 76 : 60, gap: 28 }}>
        <Go to={biz ? '/business/dashboard' : '/'} label="Venue 44 home"><Image source={logo} accessibilityLabel="Venue 44" style={{ height: wide ? 56 : 44, width: wide ? 71 : 56, resizeMode: 'contain' }} /></Go>
        {wide && <View role="navigation" style={{ flexDirection: 'row', gap: 4, flex: 1 }}>{links.map(([to, label]) => { const on = path.startsWith(to); return <Go key={to} to={to} aria-current={on ? 'page' : undefined} style={{ paddingHorizontal: 12, height: 44, justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: on ? c.tan : 'transparent' }}><Text style={{ fontFamily: font.medium, fontSize: 15, color: on ? c.cream : c.white }}>{label}</Text></Go>; })}</View>}
        {!wide && <View style={{ flex: 1 }} />}
        {!biz && <Go to="/cart" label={`Cart, ${cart.count} items`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 44 }}><Text style={{ fontFamily: font.medium, fontSize: 15, color: c.white }}>Cart</Text><Count n={cart.count} /></Go>}
        {wide ? (biz ? <Btn small kind="cream" to="/" style={{ alignSelf: 'center' }}>Customer side</Btn> : <Row gap={8}>{mine ? <Btn small kind="cream" to="/business/dashboard">My business</Btn> : <Btn small kind="cream" to="/business">List your business</Btn>}<Btn small to={user ? '/account' : '/sign-in'}>{user ? 'Account' : 'Sign in'}</Btn></Row>)
          : <Pressable role="button" accessibilityLabel="Menu" onPress={() => setOpen(true)} style={{ width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center' }}><Svg width={24} height={24} viewBox="0 0 24 24"><Path d="M3 7h18M3 12h18M3 17h18" stroke={c.white} strokeWidth={2.2} strokeLinecap="round" /></Svg></Pressable>}
      </Wrap>
      <Sheet open={open} onClose={() => setOpen(false)} title="Menu">
        <View>{([...links, ...(biz ? [['/', 'Customer side']] : [[mine ? '/business/dashboard' : '/business', mine ? 'My business' : 'List your business'], [user ? '/account' : '/sign-in', user ? 'Account' : 'Sign in']]), ...(user?.admin ? [['/admin', 'Staff']] : [])] as [string, string][]).map(([to, label]) => <Pressable key={to} role="link" onPress={() => { setOpen(false); setTimeout(() => import('../lib/nav').then((n) => n.go(to)), 0); }} style={{ minHeight: 54, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: c.line }}><T v="h3">{label}</T></Pressable>)}</View>
      </Sheet>
    </View>
  );
}
const icons: Record<string, string> = {
  '/': 'M5 21V11a7 7 0 0 1 14 0v10zM9.500 21v-6a2.500 2.500 0 0 1 5 0v6', '/find': 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.500 15.500L21 21', '/rentals': 'M7 3v10h10V3M5 13h14M7 13v8M17 13v8', '/plan': 'M4 6l2 2 3-4M4 13l2 2 3-4M4 20l2 2 3-4M12 6h8M12 13h8M12 20h8', '/inbox': 'M4 5h16v11H9l-5 4z',
  '/business/dashboard': 'M5 21V11a7 7 0 0 1 14 0v10z', '/business/leads': 'M4 5h16v11H9l-5 4z', '/business/bookings': 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', '/business/items': 'M7 3v10h10V3M5 13h14M7 13v8M17 13v8',
};
export function Tabs() {
  const path = usePathname(), wide = useWide(), bottom = useSafeAreaInsets().bottom;
  if (wide || path.startsWith('/sign-in')) return null;
  const tabs = onBusinessSide(path) ? [['/business/dashboard', 'Home'], ['/business/leads', 'Requests'], ['/business/bookings', 'Bookings'], ['/business/items', 'Items']] : [['/', 'Home'], ['/find', 'Find'], ['/rentals', 'Rentals'], ['/plan', 'Plan'], ['/inbox', 'Inbox']];
  return (
    <View role="navigation" style={{ flexDirection: 'row', backgroundColor: c.navy, paddingBottom: bottom, borderTopWidth: 1, borderTopColor: c.blue }}>
      {tabs.map(([to, label]) => { const on = to === '/' ? path === '/' : path.startsWith(to); return <Go key={to} to={to} label={label} aria-current={on ? 'page' : undefined} style={{ flex: 1, height: 58, alignItems: 'center', justifyContent: 'center', gap: 3 }}><Svg width={22} height={22} viewBox="0 0 24 24"><Path d={icons[to]} stroke={on ? c.tan : c.onNavy} strokeWidth={1.9} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg><Text style={{ fontFamily: font.medium, fontSize: 12, color: on ? c.tan : c.onNavy }}>{label}</Text></Go>; })}
    </View>
  );
}
export function Footer() {
  const wide = useWide();
  const col = (title: string, links: string[][]) => <View key={title} style={{ gap: 2, minWidth: 150 }}><T v="strong" color={c.cream} style={{ marginBottom: 6 }}>{title}</T>{links.map(([to, l]) => <Go key={to} to={to} style={{ minHeight: wide ? 34 : 44, justifyContent: 'center' }}><T color={c.white}>{l}</T></Go>)}</View>;
  return (
    <View role="contentinfo" style={{ backgroundColor: c.navy }}><Wrap style={{ paddingVertical: 56, flexDirection: wide ? 'row' : 'column', gap: 40, justifyContent: 'space-between' }}>
      <View style={{ gap: 14, maxWidth: 320 }}><Image source={logo} accessibilityLabel="Venue 44" style={{ width: 107, height: 84, resizeMode: 'contain' }} /><T color={c.onNavy}>Event spaces, rentals, vendors and printing for Frisco and North Texas.</T></View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 40 }}>
        {col('Plan', [['/find', 'Find vendors'], ['/rentals', 'Rentals'], ['/print', 'Print shop'], ['/plan', 'My events']])}
        {col('For business', [['/business', 'List your business'], ['/business/dashboard', 'Dashboard']])}
        {col('Venue 44', [['/account', 'Account'], ['/legal/terms', 'Terms'], ['/legal/privacy', 'Privacy']])}
      </View>
    </Wrap></View>
  );
}
