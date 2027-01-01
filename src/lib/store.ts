import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { web } from '../brand/theme';

// Some browsers block storage in private windows. The app still works, it just forgets.
export const store = {
  get: async <T,>(k: string): Promise<T | null> => { try { const v = await AsyncStorage.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; } },
  set: async (k: string, v: unknown) => { try { await AsyncStorage.setItem(k, JSON.stringify(v)); } catch { /* kept in memory only */ } },
};
/** The sign-in token lives in the phone's keychain. On the web it is an httpOnly cookie that scripts cannot read. */
export const secret = {
  get: async () => (web ? null : SecureStore.getItemAsync('token')),
  set: async (v: string | null) => { if (web) return; if (v) await SecureStore.setItemAsync('token', v); else await SecureStore.deleteItemAsync('token'); },
};
