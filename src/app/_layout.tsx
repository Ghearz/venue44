import '../global.css';
import { SmoochSans_900Black } from '@expo-google-fonts/smooch-sans/900Black';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { c, web } from '../brand/theme';
import { CartProvider } from '../lib/cart';
import { SessionProvider } from '../lib/session';
import { Header, Tabs } from '../ui/shell';

if (!web) void SplashScreen.preventAutoHideAsync();
export default function Layout() {
  const [loaded, failed] = useFonts({ SmoochSans_900Black, Inter_400Regular, Inter_500Medium, Inter_600SemiBold });
  const ready = loaded || Boolean(failed);
  useEffect(() => { if (ready && !web) void SplashScreen.hideAsync(); }, [ready]);
  if (!ready) return <View style={{ flex: 1, backgroundColor: c.deep }} />;
  return (
    <SafeAreaProvider><SessionProvider><CartProvider>
      <StatusBar style="light" />
      <View style={{ flex: 1, backgroundColor: c.deep }}>
        <Header />
        <View style={{ flex: 1 }}><Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.paper }, animation: web ? 'none' : 'default', title: 'Venue 44' }} /></View>
        <Tabs />
      </View>
    </CartProvider></SessionProvider></SafeAreaProvider>
  );
}
