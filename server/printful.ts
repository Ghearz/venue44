// Venue 44's own Printful account. Orders go in as drafts: nothing prints until a person confirms it on printful.com.

export type Variant = { id: number; label: string; color: string; size: string; costCents: number; inStock: boolean; image: string };
export type Recipient = { name: string; address1: string; city: string; state_code: string; country_code: string; zip: string; email: string; phone?: string };
export type PrintfulItem = { variant_id: number; product_template_id: number; quantity: number };

export interface Printful {
  /** True when the Embedded Designer token is set, so hosts can design. */
  canDesign: boolean;
  /** True when the store token is set, so staff can check costs and send drafts. */
  canOrder: boolean;
  nonce(externalProductId: string): Promise<{ nonce: string; templateId: number | null; expiresAt: number }>;
  variants(productId: number): Promise<Variant[]>;
  estimate(o: { recipient: Recipient; items: PrintfulItem[] }): Promise<{ costCents: number; shippingCents: number; taxCents: number; totalCents: number }>;
  draftOrder(o: { externalId: string; recipient: Recipient; items: PrintfulItem[] }): Promise<{ id: string }>;
  /** Printful's own mockups of the saved design: the proof the host approves. Designs made in the embedded designer don't show on printful.com. */
  mockups(o: { productId: number; templateId: number; variantIds: number[] }): Promise<string[]>;
}

const cents = (v: unknown) => Math.round(Number(v ?? 0) * 100);

export function printfulApi(o: { storeToken: string; designToken: string; storeId?: string; base?: string; fetch?: typeof fetch; wait?: number }): Printful {
  const base = (o.base ?? 'https://api.printful.com').replace(/\/$/, ''), f = o.fetch ?? fetch;
  const call = async (path: string, token: string, body?: unknown) => {
    const r = await f(base + path, { method: body ? 'POST' : 'GET', headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(o.storeId ? { 'x-pf-store-id': o.storeId } : {}), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20_000) });
    const j = (await r.json().catch(() => null)) as { result?: any; error?: { message?: string } } | null;
    if (!r.ok || !j) throw new Error(`Printful ${r.status}: ${j?.error?.message ?? 'no answer'}`);
    return j.result;
  };
  const cache = new Map<number, { at: number; list: Variant[] }>();
  return {
    canDesign: !!o.designToken, canOrder: !!o.storeToken,
    async nonce(externalProductId) {
      const r = await call('/embedded-designer/nonces', o.designToken, { external_product_id: externalProductId });
      return { nonce: String(r.nonce), templateId: r.template_id ?? null, expiresAt: Number(r.expires_at) };
    },
    async variants(productId) {
      const hit = cache.get(productId);
      if (hit && Date.now() - hit.at < 6 * 3_600_000) return hit.list;
      // The catalog is public, so this works before any token is set.
      const r = await call(`/products/${productId}`, '');
      const list: Variant[] = (r.variants ?? []).map((v: any) => ({ id: v.id, label: [v.color, v.size].filter(Boolean).join(', ') || v.name, color: v.color ?? '', size: v.size ?? '', costCents: cents(v.price), inStock: v.in_stock !== false, image: typeof v.image === 'string' && v.image.startsWith('https://files.cdn.printful.com/') ? v.image : '' }));
      cache.set(productId, { at: Date.now(), list });
      return list;
    },
    async estimate({ recipient, items }) {
      const r = await call('/orders/estimate-costs', o.storeToken, { recipient, items });
      const c = r.costs ?? {};
      return { costCents: cents(c.subtotal), shippingCents: cents(c.shipping), taxCents: cents(c.tax) + cents(c.vat), totalCents: cents(c.total) };
    },
    async draftOrder({ externalId, recipient, items }) {
      // No confirm=true: Printful keeps it as a draft until staff confirm it on printful.com.
      const r = await call('/orders', o.storeToken, { external_id: externalId, recipient, items });
      return { id: String(r.id) };
    },
    async mockups({ productId, templateId, variantIds }) {
      const task = await call(`/mockup-generator/create-task/${productId}`, o.storeToken, { variant_ids: variantIds.slice(0, 10), format: 'jpg', product_template_id: templateId });
      for (let i = 0; i < 15; i++) {
        await new Promise((ok) => setTimeout(ok, o.wait ?? 3000));
        const r = await call(`/mockup-generator/task?task_key=${encodeURIComponent(task.task_key)}`, o.storeToken);
        if (r.status === 'completed') return (r.mockups ?? []).map((m: any) => String(m.mockup_url ?? m.url ?? '')).filter((u: string) => u.startsWith('https://'));
        if (r.status === 'failed') throw new Error(`Printful mockups: ${r.error ?? 'failed'}`);
      }
      throw new Error('Printful is still making the mockups. Try again in a minute.');
    },
  };
}
