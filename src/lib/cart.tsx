import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { store } from './store';

export type When = { date: string; time: string; endDate: string; endTime: string };
export type CartPrint = { key: string; slug: string; name: string; optionId: string; optionLabel: string; design: 'upload' | 'wild'; artworkId: string | null; artworkName: string; brief: string };
export type CartState = { window: When | null; rentals: { itemId: string; quantity: number }[]; how: Record<string, 'pickup' | 'delivery'>; prints: CartPrint[] };
const empty: CartState = { window: null, rentals: [], how: {}, prints: [] };
type Api = CartState & { count: number; compare: { id: string; name: string; category: string }[]; setWindow: (w: When) => void; setQuantity: (itemId: string, q: number, add?: boolean) => void; setHow: (id: string, h: 'pickup' | 'delivery') => void; addPrint: (p: Omit<CartPrint, 'key'>) => void; removePrint: (key: string) => void; clear: () => void; toggleCompare: (b: { id: string; name: string; category: string }) => void; clearCompare: () => void; body: () => object };
const Ctx = createContext<Api>(null as never);
export const useCart = () => useContext(Ctx);

export function CartProvider({ children }: { children: ReactNode }) {
  const [s, set] = useState<CartState>(empty), [loaded, setLoaded] = useState(false), [compare, setCompare] = useState<Api['compare']>([]);
  useEffect(() => { void store.get<CartState>('cart').then((v) => { if (v) set((now) => (now === empty ? { ...empty, ...v } : now)); setLoaded(true); }); }, []);
  useEffect(() => { if (loaded) void store.set('cart', s); }, [s, loaded]);
  const api = useMemo<Api>(() => ({
    ...s, compare, count: s.rentals.reduce((a, r) => a + r.quantity, 0) + s.prints.length,
    setWindow: (window) => set((x) => ({ ...x, window })),
    setQuantity: (itemId, q, add) => set((x) => { const old = x.rentals.find((r) => r.itemId === itemId)?.quantity ?? 0, n = Math.min(2000, add ? old + q : q); return { ...x, rentals: n < 1 ? x.rentals.filter((r) => r.itemId !== itemId) : old ? x.rentals.map((r) => (r.itemId === itemId ? { ...r, quantity: n } : r)) : [...x.rentals, { itemId, quantity: n }] }; }),
    setHow: (id, h) => set((x) => ({ ...x, how: { ...x.how, [id]: h } })),
    addPrint: (p) => set((x) => ({ ...x, prints: [...x.prints, { ...p, key: `${p.slug}-${Date.now()}` }] })),
    removePrint: (key) => set((x) => ({ ...x, prints: x.prints.filter((p) => p.key !== key) })),
    clear: () => set((x) => ({ ...empty, window: x.window })),
    // A request goes to one kind of business, so picking a new kind starts the list over.
    toggleCompare: (b) => setCompare((l) => (l.some((x) => x.id === b.id) ? l.filter((x) => x.id !== b.id) : l[0] && l[0].category !== b.category ? [b] : l.length >= 4 ? l : [...l, b])),
    clearCompare: () => setCompare([]),
    body: () => ({ window: s.rentals.length ? s.window : null, rentals: s.rentals, how: s.how, prints: s.prints.map(({ slug, optionId, design, artworkId, brief }) => ({ slug, optionId, design, artworkId, brief })) }),
  }), [s, compare]);
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
