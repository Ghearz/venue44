import '../global.css';
import { SmoochSans_900Black } from '@expo-google-fonts/smooch-sans/900Black';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { useFonts } from 'expo-font';
import { Slot, Stack, usePathname, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { c, web } from '../brand/theme';
import { CartProvider } from '../lib/cart';
import { SessionProvider } from '../lib/session';
import { Frame, isKitPath } from '../exp/frame';
import { Header, Tabs } from '../ui/shell';

if (!web) void SplashScreen.preventAutoHideAsync();
export default function Layout() {
  const [loaded, failed] = useFonts({ SmoochSans_900Black, Inter_400Regular, Inter_500Medium, Inter_600SemiBold });
  const ready = loaded || Boolean(failed), segments = useSegments() as string[], kit = isKitPath(usePathname()) || segments[0] === '+not-found';
  useEffect(() => { if (ready && !web) void SplashScreen.hideAsync(); }, [ready]);
  // The kit's pages bring their own fonts, so they don't wait for the app's.
  if (!ready && !(web && kit)) return <View style={{ flex: 1, backgroundColor: c.deep }} />;
  return (
    <SafeAreaProvider><SessionProvider><CartProvider>
      {web ? <Frame wide={!kit}>{kit ? <Slot /> : <View style={{ flex: 1 }}><Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.paper }, animation: 'none', title: 'Venue 44' }} /></View>}</Frame> : <>
      <StatusBar style="light" />
      <View style={{ flex: 1, backgroundColor: c.deep }}>
        <Header />
        <View style={{ flex: 1 }}><Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.paper }, animation: web ? 'none' : 'default', title: 'Venue 44' }} /></View>
        <Tabs />
      </View></>}
    </CartProvider></SessionProvider></SafeAreaProvider>
  );
}
