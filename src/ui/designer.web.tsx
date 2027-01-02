import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { c, font } from '../brand/theme';
import { api } from '../lib/api';
import { Btn, Loading, Notice, Row, T, useWide } from './kit';
import type { DesignStatus } from './designer';
export type { DesignStatus } from './designer';

const SCRIPT = 'https://files.cdn.printful.com/embed/embed.js';
type Maker = { sendMessage: (m: { event: string }) => void; removeEventListeners?: () => void };
declare global { interface Window { PFDesignMaker?: new (o: object) => Maker } }

let loading: Promise<void> | null = null;
const loadScript = () => (loading ??= new Promise<void>((ok, no) => {
  if (window.PFDesignMaker) return ok();
  const el = document.createElement('script');
  el.src = SCRIPT; el.async = true; el.onload = () => ok(); el.onerror = () => { loading = null; no(new Error('Printful’s designer didn’t load. Check your connection and try again.')); };
  document.head.appendChild(el);
}));

/** Printful's Embedded Design Maker, opened with a one-time pass our server asks Printful for. */
export function Designer({ designId, onSaved, onStatus }: { designId: string; onSaved: () => void; onStatus: (s: DesignStatus) => void }) {
  const wide = useWide(), maker = useRef<Maker | null>(null), box = `pf-designer-${designId}`;
  const [state, setState] = useState<'loading' | 'ready' | 'saving' | 'saved'>('loading'), [err, setErr] = useState(''), [shown, setShown] = useState(false), [valid, setValid] = useState(false), [round, setRound] = useState(0);
  const saved = useRef(onSaved), status = useRef(onStatus);
  saved.current = onSaved; status.current = onStatus;
  useEffect(() => {
    let gone = false;
    setState('loading'); setErr(''); setShown(false);
    (async () => {
      try {
        const [n] = await Promise.all([api<{ nonce: string; externalProductId: string; initProduct: { productId: number; technique: string } | null }>(`/merch/designs/${designId}/nonce`, { method: 'POST', body: {} }), loadScript()]);
        if (gone) return;
        const el = document.getElementById(box); if (el) el.innerHTML = '';
        maker.current = new window.PFDesignMaker!({
          elemId: box, nonce: n.nonce, externalProductId: n.externalProductId, ...(n.initProduct ? { initProduct: n.initProduct } : {}), iframeClassName: 'v44-pf-frame',
          style: { navigation: { background: c.navy }, variants: { primaryColor: c.tan } },
          featureConfig: { text_layers: true, file_layers: true, clipart_layers: true },
          onIframeLoaded: () => { if (!gone) { setState('ready'); setShown(true); } },
          onDesignStatusUpdate: (e: { designValid?: boolean; selectedVariantIds?: number[] }) => { setValid(!!e.designValid); status.current({ valid: !!e.designValid, variantIds: e.selectedVariantIds ?? [] }); },
          onTemplateSaved: async (templateId: number) => {
            try { await api(`/merch/designs/${designId}/saved`, { body: { templateId: Number(templateId) } }); setState('saved'); saved.current(); }
            catch (e) { setErr((e as Error).message); setState('ready'); }
          },
          onError: (e: unknown) => { console.error('printful designer', e); setErr('Printful’s designer hit a problem. Reload it and try again; your last save is kept.'); setState('ready'); },
        });
      } catch (e) { if (!gone) { setErr((e as Error).message); setState('ready'); } }
    })();
    return () => { gone = true; maker.current?.removeEventListeners?.(); maker.current = null; };
  }, [designId, round]);
  // Saving uses up the pass, so the designer reopens with a fresh one for further changes.
  const save = () => { setErr(''); setState('saving'); maker.current?.sendMessage({ event: 'saveDesign' }); };
  return <View style={{ gap: 14 }}>
    <style>{`.v44-pf-frame{width:100%;height:100%;border:0;display:block;background:#fff}`}</style>
    {/* An empty white frame reads as broken, so it closes when the designer couldn't open. */}
    <View style={{ height: err && !shown ? 0 : wide ? 760 : 640, overflow: 'hidden', backgroundColor: '#fff', borderWidth: err && !shown ? 0 : 1, borderColor: c.line }}>
      <div id={box} style={{ width: '100%', height: '100%' }} />
      {state === 'loading' && <View style={{ position: 'absolute', inset: 0, backgroundColor: '#fff' } as object}><Loading tall /></View>}
    </View>
    {err ? <Notice tone="bad"><T>{err}</T><Btn small kind="line" onPress={() => setRound((r) => r + 1)}>Reload the designer</Btn></Notice> : null}
    <Row>
      <Btn onPress={save} busy={state === 'saving'} disabled={state === 'loading' || !shown || !valid}>{state === 'saved' ? 'Save my changes' : 'Save my design'}</Btn>
      {!valid && state !== 'loading' ? <T v="small" color={c.soft} style={{ fontFamily: font.body }}>Add your art or words, and pick at least one color and size, to save.</T> : null}
      {state === 'saved' ? <T color={c.soft}>Saved. Choose sizes below.</T> : null}
    </Row>
  </View>;
}
