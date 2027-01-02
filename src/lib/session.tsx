import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, setToken } from './api';

export type Person = { id: string; email: string; name: string; phone: string; admin: boolean };
type Me = { user: Person | null; business: { id: string; name: string; slug: string; status: string } | null; driver: { id: string; status: string } | null; favorites: string[]; meta: { testPayments: boolean; paymentsOn: boolean; payoutsOn: boolean; insuranceUrl: string } };
const empty: Me = { user: null, business: null, driver: null, favorites: [], meta: { testPayments: false, paymentsOn: true, payoutsOn: true, insuranceUrl: '' } };
const Ctx = createContext<Me & { ready: boolean; refresh: () => Promise<void>; signOut: () => Promise<void>; toggleFavorite: (id: string) => void }>(null as never);
export const useSession = () => useContext(Ctx);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me>(empty), [ready, setReady] = useState(false);
  const refresh = useCallback(async () => { try { setMe(await api<Me>('/me')); } catch { /* browsing works signed out */ } setReady(true); }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const value = useMemo(() => ({
    ...me, ready, refresh,
    signOut: async () => { try { await api('/auth/signout', { method: 'POST' }); } finally { await setToken(null); setMe({ ...empty, meta: me.meta }); } },
    toggleFavorite: (id: string) => { const has = me.favorites.includes(id); setMe({ ...me, favorites: has ? me.favorites.filter((f) => f !== id) : [...me.favorites, id] }); api(`/favorites/${id}`, { method: has ? 'DELETE' : 'PUT' }).catch(refresh); },
  }), [me, ready, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
