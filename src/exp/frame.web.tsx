/* The design kit's page frame for the website: header with the role selector, the glass panel over a photo, and the footer.
   The motion is the kit's app.js, value for value: a FLIP of the glass shell only (text keeps its natural size),
   the rows rising in on a stagger, the 0.46 s role pill, the 1.55 s photo settle, and the kit's once-per-visit paint sweep over the logo's brush. The logo itself is the
   supplied artwork, unchanged; its boxed 44 never draws itself in, it fades in once the brush is down. */
import { gsap } from 'gsap';
import { usePathname, useGlobalSearchParams, useIsFocused } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useSession } from '../lib/session';
import { useCart } from '../lib/cart';
import logo from './logo';
import { A, Icon, goTo } from './ui.web';
import './exp.css';
import './additions.css';

export type Role = 'Host' | 'Vendor' | 'Driver';
export const roleOf = (path: string): Role => (path.startsWith('/business') ? 'Vendor' : path.startsWith('/driver') ? 'Driver' : 'Host');
export const PHOTOS = ['cake', 'wedding', 'lights'] as const;
export type Photo = (typeof PHOTOS)[number];
/** The kit's story() for an event type: kids party, wedding and birthday have their own scene. */
export const photoFor = (type?: string): Photo => (type === 'wedding' ? 'wedding' : type === 'birthday' ? 'lights' : 'cake');

type Screen = { key: string; ready: boolean; kind: string; signature: boolean; quiet: boolean };
type FrameApi = { sun: boolean; setSun: (v: boolean) => void; ready: (s: { kind: string; ready: boolean; signature?: boolean }) => void; photo: (p: Photo) => void; still: boolean; gallery: HTMLElement | null; status: (t: string) => void; bump: () => void };
const Ctx = createContext<FrameApi>(null as never);
export const useFrame = () => useContext(Ctx);
/** The one easing used by every move: quick to start, long soft landing. */
const EASE = 'power3.out';
const media = (n: string) => `/exp/media/${n}.webp`;

/** Each screen says what it is and when its data is in. The frame animates once it is ready, and holds the old glass until then. */
export function useScreen(kind: string, ready = true, signature = false, active = true) {
  const f = useFrame(), focused = useIsFocused();
  /* Only the screen on show reports. Screens kept mounted behind it would otherwise fight over the frame, render after render. */
  useLayoutEffect(() => { if (active && focused) f.ready({ kind, ready, signature }); });
  return f;
}
export function usePhoto(p: Photo | undefined) { const f = useFrame(); useEffect(() => { if (p) f.photo(p); }, [p]); }
export const Gallery = ({ children }: { children: ReactNode }) => { const g = useFrame().gallery; return g ? createPortal(children, g) : null; };

export function Frame({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  const path = usePathname(), params = useGlobalSearchParams(), { user, business, driver, meta } = useSession();
  const key = path + '?' + new URLSearchParams(Object.entries(params).filter(([k]) => !k.startsWith('__')).map(([k, v]) => [k, String(v)])).toString();
  const role = roleOf(path), start = path === '/', cart = useCart();
  const root = useRef<HTMLDivElement>(null), panel = useRef<HTMLElement>(null), lens = useRef<HTMLDivElement>(null), scene = useRef<HTMLDivElement>(null), sel = useRef<HTMLSpanElement>(null), nav = useRef<HTMLElement>(null);
  const [gallery, setGallery] = useState<HTMLElement | null>(null);
  const reduced = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const [still, setStill] = useState(() => Boolean(reduced?.matches));
  const [screen, setScreen] = useState<Screen>({ key, ready: false, kind: '', signature: false, quiet: false });
  const [statusText, setStatus] = useState('');
  const [sun, setSunState] = useState(() => { try { return localStorage.getItem('v44-sun') === '1'; } catch { return false; } });
  const setSun = (v: boolean) => { setSunState(v); try { localStorage.setItem('v44-sun', v ? '1' : '0'); } catch { /* private mode */ } };
  const anim = useRef<gsap.core.Timeline | null>(null), art = useRef<gsap.core.Tween | null>(null);
  const shown = useRef({ key: '', kind: '', first: true }), hero = useRef(''), stillRef = useRef(still), pending = useRef(false), [slow, setSlow] = useState(false);
  stillRef.current = still;

  const place = useCallback(() => { const p = panel.current, l = lens.current; if (!p || !l || (pending.current && !slow)) return; Object.assign(l.style, { left: p.offsetLeft + 'px', top: p.offsetTop + 'px', width: p.offsetWidth + 'px', height: p.offsetHeight + 'px' }); }, [slow]);
  const align = useCallback(() => { const t = nav.current?.querySelector<HTMLElement>('[aria-pressed=true]'); if (t && sel.current) gsap.to(sel.current, { x: t.offsetLeft, width: t.offsetWidth, duration: stillRef.current ? 0 : 0.46, ease: EASE, overwrite: true }); }, []);

  // The kit's updatePhoto(): the next scene fades in over the last one while it settles from 104.5%.
  const photo = useCallback((n: Photo) => {
    if (n === hero.current || !scene.current) return;
    hero.current = n; const sc = scene.current, im = document.createElement('img'); im.src = media(n); im.alt = ''; sc.append(im);
    art.current?.kill(); while (sc.children.length > 2) sc.firstChild!.remove();
    if (!stillRef.current) art.current = gsap.fromTo(im, { opacity: sc.children.length > 1 ? 0 : 1, scale: 1.045 }, { opacity: 1, scale: 1, duration: 1.55, ease: EASE, onComplete: () => { while (sc.children.length > 1) sc.firstChild!.remove(); } });
    else sc.replaceChildren(im);
  }, []);

  const ready = useCallback((s: { kind: string; ready: boolean; signature?: boolean }) => {
    setScreen((o) => (o.key === key && o.ready === s.ready && o.kind === s.kind ? o : { key, ready: s.ready, kind: s.kind, signature: Boolean(s.signature), quiet: o.key === key && o.ready }));
  }, [key]);
  // A change inside the same screen (a ticked task) keeps still, like the kit's quiet show().
  const bump = useCallback(() => requestAnimationFrame(place), [place]);

  // The kit's brush reveal: one paint stroke sweeps the brush on, once per visit (1.55 s, power2.inOut, as in app.js).
  // The 44 waits, then fades in whole, so nothing traces itself like a drawing.
  useEffect(() => {
    const r = root.current, ink = r?.querySelector<SVGPathElement>('#ink'); if (!r || !ink) return;
    let painted = false; try { painted = sessionStorage.getItem('v44-painted') === 'yes'; sessionStorage.setItem('v44-painted', 'yes'); } catch { /* private mode */ }
    if (painted || stillRef.current) return;
    const marks = r.querySelectorAll('.logo .cls-3, .logo .cls-4');
    const tl = gsap.timeline();
    tl.set(marks, { opacity: 0 }).fromTo(ink, { strokeDasharray: 6600, strokeDashoffset: 6600 }, { strokeDashoffset: 0, duration: 1.55, delay: 0.12, ease: 'power2.inOut' })
      .to(marks, { opacity: 1, duration: 0.45, ease: EASE, clearProps: 'opacity' }, '-=0.35');
    return () => { tl.progress(1).kill(); };
  }, []);
  useEffect(() => { document.documentElement.classList.add('v44-doc'); return () => document.documentElement.classList.remove('v44-doc'); }, []);
  useLayoutEffect(() => { align(); }, [role, align]);

  // show(): runs once per screen, when its content is in.
  useLayoutEffect(() => {
    const l = lens.current, p = panel.current; if (!l || !p || wide) return;
    if (screen.key !== key || !screen.ready) { pending.current = shown.current.key !== '' && !shown.current.first ? true : pending.current; return; }
    if (shown.current.key === key && shown.current.kind === screen.kind) { place(); return; }
    const first = shown.current.first, from = shown.current.kind;
    const box = () => ({ left: l.offsetLeft, top: l.offsetTop, width: l.offsetWidth, height: l.offsetHeight }), before = box();
    anim.current?.progress(1).kill();
    pending.current = false; setSlow(false);
    shown.current = { key, kind: screen.kind, first: false };
    if (!first) { window.scrollTo(0, 0); p.focus({ preventScroll: true }); }
    place(); const after = box();
    setStatus('');
    if (stillRef.current) return;
    const signature = screen.signature && ['home', 'edit'].includes(from);
    const d = signature ? 0.9 : role === 'Host' ? 0.7 : 0.36;
    // One easing family for every move, so the glass, the rows, the pill and the photo all settle the same way.
    const tl = gsap.timeline({ defaults: { ease: EASE } });
    // The glass moves to its new place and size. Its real edges move (not a stretched copy), so the corners stay round the whole way.
    if (!first && before.width) { l.classList.add('moving'); tl.fromTo(l, { left: before.left, top: before.top, width: before.width, height: before.height }, { left: after.left, top: after.top, width: after.width, height: after.height, duration: d, onComplete: () => l.classList.remove('moving') }, 0); }
    else tl.from(l, { opacity: 0, y: 14, duration: 1.1, clearProps: 'transform,opacity' }, 0);
    const nodes = [...p.children].flatMap((x) => (x.classList.contains('stack') ? [...x.children] : [x]));
    tl.from(nodes, { opacity: 0, y: role !== 'Host' ? 6 : signature ? 14 : 12, stagger: first ? 0.12 : signature ? 0.075 : 0.035, duration: first ? 1.04 : signature ? 0.65 : role === 'Host' ? 0.5 : 0.28, clearProps: 'opacity,transform' }, first ? 0.1 : signature ? 0.12 : 0.06);
    anim.current = tl;
  }, [screen, key, role, place]);

  // A slow load: after half a second the glass follows the loading note instead of holding the old shape.
  useEffect(() => { if (screen.ready || shown.current.first) return; const t = setTimeout(() => setSlow(true), 500); return () => clearTimeout(t); }, [screen.ready, key]);

  useEffect(() => {
    const p = panel.current; if (!p) return;
    const ro = new ResizeObserver(() => place()); ro.observe(p);
    const rs = () => { anim.current?.progress(1); place(); align(); };
    window.addEventListener('resize', rs); void document.fonts?.ready.then(() => { place(); align(); });
    return () => { ro.disconnect(); window.removeEventListener('resize', rs); };
  }, [place, align]);

  useEffect(() => { const f = () => setStill(Boolean(reduced?.matches)); reduced?.addEventListener('change', f); return () => reduced?.removeEventListener('change', f); }, [reduced]);
  useEffect(() => { if (still) { anim.current?.progress(1); art.current?.progress(1); align(); } }, [still, align]);

  const sides: [Role, string][] = [['Host', user ? '/plan' : '/'], ['Vendor', business ? '/business/dashboard' : '/business'], ['Driver', '/driver']];
  const api: FrameApi = { sun, setSun, ready, photo, still, gallery, status: setStatus, bump };
  return (
    <Ctx.Provider value={api}>
      <div ref={root} className={`v44${wide ? ' has-page' : ''}${start ? ' start' : ''}${still ? ' still' : ''}${sun && role === 'Driver' ? ' sun' : ''}`} data-role={role}>
        <header>
          <A to="/" className="btn logo" label="Venue 44 home"><span dangerouslySetInnerHTML={{ __html: logo }} style={{ display: 'contents' }} /></A>
          <nav ref={nav} aria-label="Choose a side"><span id="selector" ref={sel} />{sides.map(([r, to]) => <button key={r} type="button" aria-pressed={r === role} data-role={r} onClick={() => goTo(to)}><Icon k={r} size={18} />{r}</button>)}</nav>
          <div className="tools">
            {meta.testPayments ? <span className="demo">Demo</span> : <span className="demo">Pilot</span>}
            <button id="motion" type="button" className="iconbtn" title={still ? 'Enable motion' : 'Reduce motion'} aria-label={still ? 'Enable motion' : 'Reduce motion'} onClick={() => setStill(!still)}><Icon k={still ? 'play' : 'pause'} size={18} /></button>
            <A to={user ? '/account' : '/sign-in'} className="btn iconbtn" label={user ? 'Your account' : 'Sign in'}><Icon k="person" size={18} /></A>
          </div>
        </header>
        {wide ? <nav className="sub" aria-label="This side">{(SUB[role] ?? []).filter(([to]) => to !== '/merch' || meta.merchOn).map(([to, label]) => <A key={to} to={to} current={path === to || (to !== '/' && path.startsWith(to + '/'))}>{label}{to === '/cart' && cart.count ? <b className="count">{cart.count}</b> : null}</A>)}</nav> : null}
        {wide ? null : <main>
          <div id="scene" ref={scene} aria-hidden="true" />
          <div id="lens" ref={lens} />
          <section id="panel" ref={panel} tabIndex={-1} aria-labelledby="title" aria-busy={!screen.ready || undefined} data-pending={!screen.ready && !slow && !shown.current.first ? '' : undefined}>{children}</section>
          <div id="gallery" ref={setGallery} />
        </main>}
        {wide ? null : <footer><span id="status" role="status">{statusText || 'Venue 44 · Frisco, Texas'}</span><span className="links">{meta.paymentsOn ? null : <span>Online payments aren’t switched on yet</span>}{role === 'Host' && !wide ? <><A to="/rentals">Rentals</A><A to="/find">Find vendors</A><A to="/print">Print</A></> : null}<A to="/legal/terms">Terms</A><A to="/legal/privacy">Privacy</A></span></footer>}
      </div>
      {/* Pages not yet rebuilt sit outside the kit's stylesheet, so its element rules can't reach them. */}
      {wide ? <div className="v44-page">{children}</div> : null}
    </Ctx.Provider>
  );
}

/** Each side's own pages, as a second row under the header on pages not yet rebuilt in the kit's look. */
const SUB: Record<Role, [string, string][]> = {
  Host: [['/plan', 'My plans'], ['/find', 'Find vendors'], ['/rentals', 'Rentals'], ['/print', 'Print'], ['/merch', 'Merch'], ['/orders', 'Orders'], ['/inbox', 'Inbox'], ['/cart', 'Cart']],
  Vendor: [['/business/dashboard', 'Desk'], ['/business/leads', 'Requests'], ['/business/bookings', 'Bookings'], ['/business/items', 'Inventory'], ['/business/profile', 'Profile'], ['/inbox', 'Inbox']],
  Driver: [['/driver', 'Runs'], ['/driver/pay', 'Pay'], ['/driver/profile', 'Profile']],
};
/** The pages that use the kit's look so far. The rest keep their earlier look until they are rebuilt. */
const KIT = [/^\/$/, /^\/plan(\/.*)?$/, /^\/find$/, /^\/quote$/, /^\/print(\/[^/]+)?$/, /^\/account$/, /^\/b\/[^/]+$/, /^\/rentals(\/[^/]+)?$/, /^\/cart$/, /^\/start$/, /^\/merch(\/(?!design\/)[^/]+)?$/, /^\/insurance$/, /^\/legal\/[^/]+$/, /^\/paid$/, /^\/orders\/[^/]+$/, /^\/arrival\/[^/]+$/, /^\/sign-in$/, /^\/inbox(\/[^/]+)?$/, /^\/driver(\/join|\/pay|\/profile|\/run\/[^/]+)?$/, /^\/business(\/join|\/dashboard|\/bookings|\/items|\/membership|\/profile|\/leads(\/[^/]+)?)?$/];
export const isKitPath = (path: string) => KIT.some((r) => r.test(path));
