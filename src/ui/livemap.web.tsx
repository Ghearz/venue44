import 'maplibre-gl/dist/maplibre-gl.css';
import type { GeoJSONSource, Map as MapT, Marker as MarkerT } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { c, font } from '../brand/theme';
import { STALE_SECONDS, type Live } from '../shared/live';

/** OpenFreeMap: free OpenStreetMap tiles with no key, no account and no cookies. Its dark style sits on the HQ navy. */
const STYLE = 'https://tiles.openfreemap.org/styles/dark';

const pin = (n: number, label: string, done: boolean) => {
  const el = document.createElement('div');
  el.setAttribute('role', 'img'); el.setAttribute('aria-label', `Stop ${n}: ${label}`);
  el.style.cssText = `display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:none`;
  el.innerHTML = `<div style="width:34px;height:34px;border-radius:17px 17px 17px 0;transform:rotate(-45deg);background:${done ? c.card : c.tan};border:3px solid ${c.cream};box-shadow:0 2px 8px rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center"><span style="transform:rotate(45deg);font:700 15px ${font.bold},Inter,sans-serif;color:${done ? c.cream : c.navy}">${n}</span></div>`
    + `<div style="margin-top:6px;padding:3px 8px;background:${c.deep};color:${c.cream};font:600 12px Inter,sans-serif;white-space:nowrap;max-width:180px;overflow:hidden;text-overflow:ellipsis">${label.replace(/[<>&"]/g, '')}</div>`;
  return el;
};
const dot = () => {
  const el = document.createElement('div');
  el.setAttribute('role', 'img'); el.setAttribute('aria-label', 'Your driver');
  el.innerHTML = `<div class="v44-ring"></div><div class="v44-dot"></div>`;
  el.style.cssText = 'position:relative;width:26px;height:26px';
  return el;
};
let styled = false;
const css = () => {
  if (styled) return; styled = true;
  const s = document.createElement('style');
  s.textContent = `.v44-dot{position:absolute;inset:4px;border-radius:50%;background:${c.cream};border:4px solid ${c.navy};box-shadow:0 0 0 2px ${c.cream}}
.v44-ring{position:absolute;inset:-10px;border-radius:50%;background:rgba(218,173,131,.35);animation:v44p 2s ease-out infinite}
.v44-stale .v44-dot{background:#8A93A8}.v44-stale .v44-ring{display:none}
@keyframes v44p{0%{transform:scale(.5);opacity:1}100%{transform:scale(1.6);opacity:0}}
@media (prefers-reduced-motion: reduce){.v44-ring{animation:none;opacity:.5}}
.maplibregl-ctrl-attrib{font:11px Inter,sans-serif}`;
  document.head.appendChild(s);
};

/** The live map on the website: both stops, the driver's dot, and for the shop the trail behind it. */
export function LiveMap({ live, height = 320 }: { live: Live; height?: number }) {
  const box = useRef<HTMLDivElement>(null), map = useRef<MapT | null>(null), me = useRef<MarkerT | null>(null), stops = useRef<MarkerT[]>([]), lib = useRef<typeof import('maplibre-gl') | null>(null);
  const [ready, setReady] = useState(false), [failed, setFailed] = useState(false), moved = useRef(false);

  useEffect(() => {
    let gone = false;
    css();
    void import('maplibre-gl').then((m) => {
      if (gone || !box.current) return;
      lib.current = m;
      m.setWorkerUrl(`${window.location.origin}/maplibre-worker.mjs`);
      const first = live.stops[0];
      const x = new m.Map({ container: box.current, style: STYLE, center: [first.lng, first.lat], zoom: 11, attributionControl: { compact: true }, cooperativeGestures: true, dragRotate: false, pitchWithRotate: false });
      x.touchZoomRotate.disableRotation();
      x.addControl(new m.NavigationControl({ showCompass: false }), 'bottom-right');
      x.on('dragstart', () => { moved.current = true; });
      x.on('error', (e) => { if (String((e as any)?.error?.message ?? '').includes('style')) setFailed(true); });
      x.on('load', () => {
        // The credit line stays one tap away, folded into the (i) button, so it does not cover the map.
        box.current?.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
        x.addSource('trail', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [] } } });
        x.addLayer({ id: 'trail', type: 'line', source: 'trail', paint: { 'line-color': c.tan, 'line-width': 4, 'line-opacity': 0.75 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
        x.addSource('legs', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [] } } });
        x.addLayer({ id: 'legs', type: 'line', source: 'legs', paint: { 'line-color': c.cream, 'line-width': 2, 'line-dasharray': [2, 3], 'line-opacity': 0.6 } }, 'trail');
        setReady(true);
      });
      map.current = x;
    }).catch(() => setFailed(true));
    return () => { gone = true; map.current?.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const x = map.current, m = lib.current;
    if (!ready || !x || !m) return;
    stops.current.forEach((s) => s.remove());
    stops.current = live.stops.map((s, i) => new m.Marker({ element: pin(i + 1, s.label, false), anchor: 'bottom' }).setLngLat([s.lng, s.lat]).addTo(x));
    const d = live.driver, line = [...(d ? [[d.lng, d.lat]] : []), ...live.stops.map((s) => [s.lng, s.lat])];
    (x.getSource('legs') as GeoJSONSource).setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } });
    (x.getSource('trail') as GeoJSONSource).setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: d?.trail ?? [] } });
    if (d) {
      if (!me.current) me.current = new m.Marker({ element: dot() }).setLngLat([d.lng, d.lat]).addTo(x); else me.current.setLngLat([d.lng, d.lat]);
      me.current.getElement().classList.toggle('v44-stale', Date.now() - Date.parse(d.at) > STALE_SECONDS * 1000);
    } else { me.current?.remove(); me.current = null; }
    if (!moved.current) {
      const b = new m.LngLatBounds(); line.forEach((p) => b.extend(p as [number, number]));
      x.fitBounds(b, { padding: { top: 100, bottom: 70, left: 56, right: 56 }, maxZoom: 14, duration: 600 });
    }
  }, [ready, live]);

  if (failed) return <div role="img" aria-label="The map did not load" style={{ height, background: c.card, display: 'flex', alignItems: 'center', justifyContent: 'center', color: c.soft, font: '15px Inter, sans-serif', padding: 24, textAlign: 'center' }}>The map did not load. The times and the call button still work.</div>;
  return <div style={{ position: 'relative', height, background: c.deep }}>
    <div ref={box} style={{ position: 'absolute', inset: 0 }} />
    {ready && <button type="button" onClick={() => { moved.current = false; const x = map.current, m = lib.current; if (!x || !m) return; const b = new m.LngLatBounds(); [...(live.driver ? [[live.driver.lng, live.driver.lat]] : []), ...live.stops.map((s) => [s.lng, s.lat])].forEach((p) => b.extend(p as [number, number])); x.fitBounds(b, { padding: 60, maxZoom: 14 }); }}
      style={{ position: 'absolute', left: 12, bottom: 12, minHeight: 44, padding: '0 16px', background: c.navy, color: c.cream, border: `1px solid ${c.rule}`, font: '600 14px Inter, sans-serif', cursor: 'pointer' }}>Show the whole trip</button>}
  </div>;
}
