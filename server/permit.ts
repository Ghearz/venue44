import type { PermitLookup } from '../src/shared/rules';

/** Texas Comptroller public sales tax lookup. Without a key, or when it is down, a person checks the permit instead. */
export const lookupPermit = (key: string) => async (id: string): Promise<PermitLookup> => {
  if (!key) return 'unavailable';
  try {
    const r = await fetch(`https://api.comptroller.texas.gov/public-data/v1/public/sales-tax-payer/${encodeURIComponent(id)}`, { headers: { 'x-api-key': key }, signal: AbortSignal.timeout(6000) });
    if (r.status === 404) return { found: false, active: false, name: '' };
    if (!r.ok) return 'unavailable';
    const body = (await r.json()) as { data?: Record<string, string> | Record<string, string>[] };
    const d = Array.isArray(body.data) ? body.data[0] : body.data;
    if (!d) return { found: false, active: false, name: '' };
    return { found: true, active: d.STATUS?.toUpperCase() === 'ACTIVE', name: d.BUSINESS_NAME || [d.FIRST_NAME, d.LAST_NAME].filter(Boolean).join(' ') };
  } catch (e) { console.error('permit lookup', e); return 'unavailable'; }
};
