import { HTTPException } from 'hono/http-exception';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

export const fail = (status: ContentfulStatusCode, message: string): never => { throw new HTTPException(status, { message }); };
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, '0')).join('');
export const sha256 = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
export const token = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export const sixDigits = () => { let n: number; do { n = crypto.getRandomValues(new Uint32Array(1))[0]; } while (n >= 4_294_000_000); return String(n % 1_000_000).padStart(6, '0'); };
export const same = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
export const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'business';
export const hoursFromNow = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

/** Counts hits per key in memory. One server process is enough for launch; move to the database when there are two. */
export function limiter(max: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (key: string) => {
    const now = Date.now();
    if (hits.size > 20_000) hits.clear();
    const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (list.length >= max) return false;
    list.push(now); hits.set(key, list);
    return true;
  };
}
const SIGNS: [string, number[]][] = [['image/jpeg', [0xff, 0xd8, 0xff]], ['image/png', [0x89, 0x50, 0x4e, 0x47]], ['application/pdf', [0x25, 0x50, 0x44, 0x46]]];
export function sniff(b: Uint8Array): string | null {
  for (const [mime, sig] of SIGNS) if (sig.every((x, i) => b[i] === x)) return mime;
  const s = String.fromCharCode(...b.slice(0, 12));
  return s.startsWith('RIFF') && s.slice(8) === 'WEBP' ? 'image/webp' : null;
}
