import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { web } from '../brand/theme';
import { secret } from './store';

export const BASE = web ? '' : (process.env.EXPO_PUBLIC_API_URL || 'https://venue44.com').replace(/\/$/, '');
const PREFIX = process.env.EXPO_PUBLIC_ASSET_PREFIX ?? '';
export const media = (p: string) => (!p || /^(https?|data|blob|file|content):/.test(p) ? p : web && p.startsWith('/demo') ? PREFIX + p : BASE + p);

export class ApiError extends Error { constructor(message: string, public status: number, public field?: string) { super(message); } }
let token: string | null | undefined;
export const setToken = async (t: string | null) => { token = t; await secret.set(t); };
const auth = async (): Promise<Record<string, string>> => { if (token === undefined) token = await secret.get(); return token ? { authorization: `Bearer ${token}` } : {}; };

/** Private files need the sign-in token on phones, where there is no cookie. */
export const mediaSource = (p: string) => ({ uri: media(p), ...(!web && token && p.startsWith('/api/files') ? { headers: { authorization: `Bearer ${token}` } } : {}) });

export async function api<T = any>(path: string, o: { method?: string; body?: unknown } = {}): Promise<T> {
  const form = typeof FormData !== 'undefined' && o.body instanceof FormData;
  let waited = 0;
  let r!: Response;
  // While the server is still starting, the request never reached the API, so sending it again is safe.
  for (let wait = 1000; ; wait = Math.min(wait * 2, 4000)) {
    try {
      r = await fetch(`${BASE}/api${path}`, { method: o.method ?? (o.body ? 'POST' : 'GET'), credentials: web ? 'same-origin' : 'omit', headers: { 'x-venue44': web ? 'web' : 'native', ...(await auth()), ...(o.body && !form ? { 'content-type': 'application/json' } : {}) }, body: form ? (o.body as FormData) : o.body ? JSON.stringify(o.body) : undefined });
    } catch { throw new ApiError('We could not reach Venue 44. Check your connection and try again.', 0); }
    if (r.status !== 503 || r.headers.get('x-venue44-starting') !== '1' || (waited += wait) > 30_000) break;
    await new Promise((ok) => setTimeout(ok, wait));
  }
  const json = await r.json().catch(() => null);
  if (!r.ok) throw new ApiError(json?.error ?? 'Something went wrong. Try again in a minute.', r.status, json?.field);
  return json as T;
}

/** Loads on focus, so a screen you return to is never stale. Pass null to wait. */
export function useApi<T = any>(path: string | null) {
  const [state, set] = useState<{ path: string | null; data: T | null; error: ApiError | null }>({ path: null, data: null, error: null });
  const latest = useRef(0);
  const load = useCallback(async () => {
    if (!path) return;
    const turn = ++latest.current;
    try { const data = await api<T>(path); if (turn === latest.current) set({ path, data, error: null }); }
    catch (e) { if (turn === latest.current) set((s) => ({ path, data: s.path === path ? s.data : null, error: e as ApiError })); }
  }, [path]);
  useFocusEffect(useCallback(() => { void load(); return () => { latest.current++; }; }, [load]));
  // Results for the previous filter stay on screen while the next ones load.
  return { data: state.data, error: state.path === path ? state.error : null, loading: Boolean(path) && state.path !== path, reload: load };
}
/** One button, one request: tracks progress and the message to show when it fails. */
export function useAction() {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const run = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    setBusy(true); setError('');
    try { return await fn(); } catch (e) { setError((e as Error).message); return undefined; } finally { setBusy(false); }
  }, []);
  return { busy, error, run, setError };
}
