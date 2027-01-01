import { useEffect, useRef } from 'react';
import { FRAG, lampAt, VERT } from '../brand/shimmer';

const still = require('../../assets/look/shimmer-tall-1.jpg') as { uri?: string } | string;
const poster = typeof still === 'string' ? still : still.uri ?? '';
type Kit = { canvas: HTMLCanvasElement; draw: (w: number, h: number, dpr: number, t: number, lamp: [number, number]) => void };
let kit: Kit | null | undefined;
/** One drawing surface for the whole site. Each panel copies its picture from here, so pages never run out of graphics contexts. */
function make(): Kit | null {
  const canvas = document.createElement('canvas'), g = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!g) return null;
  const p = g.createProgram()!;
  for (const [kind, code] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, FRAG]] as const) { const s = g.createShader(kind)!; g.shaderSource(s, code); g.compileShader(s); g.attachShader(p, s); }
  g.linkProgram(p);
  if (!g.getProgramParameter(p, g.LINK_STATUS)) return null;
  g.useProgram(p); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  const at = g.getAttribLocation(p, 'p'); g.enableVertexAttribArray(at); g.vertexAttribPointer(at, 2, g.FLOAT, false, 0, 0);
  const u = Object.fromEntries(['size', 't', 'lamp', 'dpr'].map((n) => [n, g.getUniformLocation(p, n)]));
  canvas.addEventListener('webglcontextlost', () => { kit = null; });
  return { canvas, draw: (w, h, dpr, t, lamp) => {
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    g.viewport(0, 0, W, H); g.uniform2f(u.size, w, h); g.uniform1f(u.dpr, dpr); g.uniform1f(u.t, t); g.uniform2f(u.lamp, lamp[0], lamp[1]); g.drawArrays(g.TRIANGLES, 0, 3);
  } };
}
/** Navy sequin cloth, drawn live. The lamp drifts on its own and leans toward the pointer. */
export function Shimmer() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current!, box = el.parentElement!, pen = el.getContext('2d');
    if (kit === undefined) { try { kit = make(); } catch { kit = null; } }
    if (!kit || !pen) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0, seen = false, last = 0, slow = 0, shown = 0, lamp = lampAt(4), hand: [number, number] | null = null;
    const paint = (t: number) => {
      const w = box.clientWidth, h = box.clientHeight; if (!kit || !w || !h) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(2_400_000 / (w * h))), began = performance.now();
      kit.draw(w, h, dpr, t, lamp);
      if (el.width !== kit.canvas.width || el.height !== kit.canvas.height) { el.width = kit.canvas.width; el.height = kit.canvas.height; }
      pen.drawImage(kit.canvas, 0, 0); el.style.opacity = '1';
      // A computer without a graphics chip keeps the first frame instead of struggling.
      if (shown++ < 12 && performance.now() - began > 30) slow++;
    };
    const tick = (ms: number) => {
      if (!seen || slow > 3) return;
      frame = requestAnimationFrame(tick);
      if (ms - last < 32) return; last = ms;
      const s = ms / 1000 + 4, [x, y] = lampAt(s), to: [number, number] = hand ? [x * 0.35 + hand[0] * 0.65, y * 0.35 + hand[1] * 0.65] : [x, y];
      lamp = [lamp[0] + (to[0] - lamp[0]) * 0.05, lamp[1] + (to[1] - lamp[1]) * 0.05];
      paint(s);
    };
    const eye = new IntersectionObserver(([e]) => { const was = seen; seen = e.isIntersecting; if (seen && !was) { if (calm) paint(4); else { cancelAnimationFrame(frame); frame = requestAnimationFrame(tick); } } });
    const size = new ResizeObserver(() => seen && (calm || slow > 3) && paint(4));
    const move = (e: PointerEvent) => { const r = box.getBoundingClientRect(); hand = e.pointerType === 'mouse' && e.clientY < r.bottom && e.clientY > r.top ? [(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height] : null; };
    eye.observe(el); size.observe(box); if (!calm) window.addEventListener('pointermove', move, { passive: true });
    return () => { seen = false; cancelAnimationFrame(frame); eye.disconnect(); size.disconnect(); window.removeEventListener('pointermove', move); };
  }, []);
  return <div aria-hidden style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none', background: `#1b2438 url(${poster}) center / cover` }}><canvas ref={ref} style={{ display: 'block', width: '100%', height: '100%', opacity: 0, transition: 'opacity .5s' }} /></div>;
}
