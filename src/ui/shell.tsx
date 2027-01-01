import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { c, font } from '../brand/theme';
import { useCart } from '../lib/cart';
import { useSession } from '../lib/session';
import { Go, SHADE, Sheet, T, useWide, Wrap } from './kit';

const logo = require('../../assets/logo-dark-bg.png');
const customer = [['/find', 'Vendors'], ['/rentals', 'Rentals'], ['/print', 'Print'], ['/plan', 'My events'], ['/inbox', 'Inbox']] as const;
const business = [['/business/dashboard', 'Schedule'], ['/business/leads', 'Requests'], ['/business/bookings', 'Bookings'], ['/business/items', 'Items'], ['/business/profile', 'Profile'], ['/business/membership', 'Plan']] as const;
const driving = [['/driver', 'Runs'], ['/driver/pay', 'Pay'], ['/driver/profile', 'Profile']] as const;
type Side = 'customer' | 'business' | 'driver';
export const onBusinessSide = (path: string) => business.some(([p]) => path.startsWith(p));
const sideOf = (path: string): Side => (onBusinessSide(path) ? 'business' : path.startsWith('/driver') ? 'driver' : 'customer');
const active = (to: string, path: string) => (to === '/' ? path === '/' : to === '/driver' ? path === '/driver' || path.startsWith('/driver/run') : path.startsWith(to));

function Count({ n }: { n: number }) {
  if (!n) return null;
  // The key restarts the pop each time the number changes.
  return <Animated.View key={n} style={{ minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: c.tan, alignItems: 'center', justifyContent: 'center', animationName: { from: { transform: [{ scale: 0.4 }] }, '60%': { transform: [{ scale: 1.25 }] }, to: { transform: [{ scale: 1 }] } }, animationDuration: '320ms' }}><Text style={{ fontFamily: font.bold, fontSize: 12, color: c.onTan }}>{n > 99 ? '99+' : n}</Text></Animated.View>;
}
/** One header for all three sides. On the home page it lies on the sequin cloth and the big letters stand in for the logo. */
export function Header({ over }: { over?: boolean }) {
  const path = usePathname(), wide = useWide(), cart = useCart(), { user, business: mine, driver, meta } = useSession(), top = useSafeAreaInsets().top;
  const side = sideOf(path), links = side === 'business' ? business : side === 'driver' ? (driver ? driving : []) : customer;
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  if (path === '/' && !over) return null;
  // The two sides you are not on.
  const others: [string, string][] = [...(side !== 'customer' ? [['/', 'Plan an event'] as [string, string]] : []), ...(side !== 'business' ? [[mine ? '/business/dashboard' : '/business', mine ? 'My business' : 'For vendors'] as [string, string]] : []), ...(side !== 'driver' ? [['/driver', driver ? 'My runs' : 'For drivers'] as [string, string]] : [])];
  const word = (to: string, label: string, quiet = false) => { const on = active(to, path); return <Go key={to} to={to} aria-current={on ? 'page' : undefined} style={{ height: 46, justifyContent: 'center' }}><Text style={{ fontFamily: font.medium, fontSize: 16, color: on ? c.tan : quiet ? c.onNavy : c.white, ...(over ? SHADE : {}) }}>{label}</Text></Go>; };
  return (
    <View role="banner" style={{ backgroundColor: over ? 'transparent' : c.deep, paddingTop: top, zIndex: 5 }}>
      {meta.testPayments && !path.startsWith('/driver/run') && <View style={{ backgroundColor: '#161D2E', paddingVertical: 7, paddingHorizontal: 16 }}><Text style={{ fontFamily: font.medium, fontSize: 13, lineHeight: 19, color: c.onNavy, textAlign: 'center' }}>Venue 44 is in testing. Listings are samples.</Text></View>}
      <Wrap style={{ maxWidth: over ? 1600 : undefined, flexDirection: 'row', alignItems: 'center', height: wide ? 84 : 64, gap: 34 }}>
        {!over && <Go to={side === 'business' ? '/business/dashboard' : side === 'driver' ? '/driver' : '/'} label="Venue 44 home"><Image source={logo} accessibilityLabel="Venue 44" style={{ height: wide ? 58 : 46, width: wide ? 74 : 58, resizeMode: 'contain' }} /></Go>}
        {wide && <View role="navigation" aria-label="Main" style={{ flexDirection: 'row', gap: 34 }}>{links.map(([to, label]) => word(to, label))}</View>}
        <View style={{ flex: 1 }} />
        {wide && others.map(([to, label]) => word(to, label, true))}
        {side === 'customer' && (cart.count > 0 || !wide) && <Go to="/cart" label={`Cart, ${cart.count} items`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 46 }}><Text style={{ fontFamily: font.medium, fontSize: 16, color: c.white }}>Cart</Text><Count n={cart.count} /></Go>}
        {wide ? word(user ? '/account' : '/sign-in', user ? 'Account' : 'Sign in')
          : <Pressable role="button" accessibilityLabel="Menu" onPress={() => setOpen(true)} style={{ width: 46, height: 46, alignItems: 'flex-end', justifyContent: 'center' }}><Svg width={26} height={26} viewBox="0 0 24 24"><Path d="M2 8h20M2 16h20" stroke={c.white} strokeWidth={2} /></Svg></Pressable>}
      </Wrap>
      <Sheet open={open} onClose={() => setOpen(false)} title="Menu">
        <View>{([...links, ...others, [user ? '/account' : '/sign-in', user ? 'Account' : 'Sign in'], ...(user?.admin ? [['/admin', 'Staff']] : [])] as [string, string][]).map(([to, label]) => <Pressable key={to} role="link" onPress={() => { setOpen(false); setTimeout(() => import('../lib/nav').then((n) => n.go(to)), 0); }} style={{ minHeight: 60, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: c.line }}><T v="h2">{label}</T></Pressable>)}</View>
      </Sheet>
    </View>
  );
}
const icons: Record<string, string> = {
  '/': 'M5 21V11a7 7 0 0 1 14 0v10zM9.500 21v-6a2.500 2.500 0 0 1 5 0v6', '/find': 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.500 15.500L21 21', '/rentals': 'M7 3v10h10V3M5 13h14M7 13v8M17 13v8', '/plan': 'M4 6l2 2 3-4M4 13l2 2 3-4M4 20l2 2 3-4M12 6h8M12 13h8M12 20h8', '/inbox': 'M4 5h16v11H9l-5 4z',
  '/business/dashboard': 'M5 21V11a7 7 0 0 1 14 0v10z', '/business/leads': 'M4 5h16v11H9l-5 4z', '/business/bookings': 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', '/business/items': 'M7 3v10h10V3M5 13h14M7 13v8M17 13v8',
  '/driver': 'M2 6h12v11H2zM14 10h4l4 4v3h-8zM6 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', '/driver/pay': 'M12 2v20M17 6.500C16 5 14.500 4.500 12 4.500c-3 0-5 1.300-5 3.500 0 5 10 2.500 10 7.500 0 2.200-2 3.500-5 3.500-2.500 0-4.500-.8-5.500-2.500', '/driver/profile': 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
};
export function Tabs() {
  const path = usePathname(), wide = useWide(), bottom = useSafeAreaInsets().bottom;
  const { driver } = useSession(), side = sideOf(path);
  // A run fills the whole phone: the one button at the bottom is the only thing to hit.
  if (wide || path.startsWith('/sign-in') || path.startsWith('/driver/run') || (side === 'driver' && !driver)) return null;
  const tabs = side === 'driver' ? driving : side === 'business' ? [['/business/dashboard', 'Schedule'], ['/business/leads', 'Requests'], ['/business/bookings', 'Bookings'], ['/business/items', 'Items']] : [['/', 'Home'], ['/find', 'Find'], ['/rentals', 'Rentals'], ['/plan', 'Plan'], ['/inbox', 'Inbox']];
  return (
    <View role="navigation" style={{ flexDirection: 'row', backgroundColor: c.deep, paddingBottom: bottom, borderTopWidth: 1, borderTopColor: c.night }}>
      {tabs.map(([to, label]) => { const on = active(to, path); return <Go key={to} to={to} label={label} aria-current={on ? 'page' : undefined} style={{ flex: 1, height: 62, alignItems: 'center', justifyContent: 'center', gap: 4 }}><Svg width={22} height={22} viewBox="0 0 24 24"><Path d={icons[to]} stroke={on ? c.tan : c.onNavy} strokeWidth={1.9} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg><Text style={{ fontFamily: font.medium, fontSize: 12, color: on ? c.tan : c.onNavy }}>{label}</Text></Go>; })}
    </View>
  );
}
export function Footer() {
  const wide = useWide();
  const col = (title: string, links: string[][]) => <View key={title} style={{ minWidth: wide ? 150 : '40%' as never }}><T color={c.onNavy} style={{ marginBottom: 8 }}>{title}</T>{links.map(([to, l]) => <Go key={to} to={to} style={{ minHeight: wide ? 36 : 46, justifyContent: 'center' }}><T v="strong" color={c.white}>{l}</T></Go>)}</View>;
  return (
    <View role="contentinfo" style={{ backgroundColor: c.deep }}><Wrap style={{ paddingVertical: wide ? 88 : 56, flexDirection: wide ? 'row' : 'column', gap: 48, justifyContent: 'space-between' }}>
      <View style={{ gap: 20, maxWidth: 320 }}><Image source={logo} accessibilityLabel="Venue 44" style={{ width: 152, height: 120, resizeMode: 'contain' }} /><T color={c.onNavy}>Spaces, vendors, rentals and printing for events in Frisco and North Texas.</T></View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: wide ? 72 : 24, rowGap: 36 }}>
        {col('Plan', [['/find', 'Vendors'], ['/rentals', 'Rentals'], ['/print', 'Print'], ['/plan', 'My events']])}
        {col('Work with us', [['/business', 'For vendors'], ['/driver', 'For drivers']])}
        {col('Venue 44', [['/account', 'Account'], ['/legal/terms', 'Terms'], ['/legal/privacy', 'Privacy']])}
      </View>
    </Wrap></View>
  );
}
