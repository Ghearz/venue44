/* The design kit's building blocks (app.js helpers) as React elements for the website. Class names and markup match the kit one to one, so exp.css applies unchanged. */
import { router, type Href } from 'expo-router';
import type { ReactNode, MouseEvent, FormEvent } from 'react';

export const paths: Record<string, string> = {
  pin: 'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  arrow: 'M3 12h17m-7-7 7 7-7 7', left: 'M21 12H4m7-7-7 7 7 7', right: 'm9 6 6 6-6 6', prev: 'm15 6-6 6 6 6',
  pause: 'M8 5v14M16 5v14', play: 'M6 4v16l14-8Z', reset: 'M3 4v6h6M4 10a8.5 8.5 0 1 1 2 8',
  Host: 'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16m-11 5 2 2 4-4',
  Vendor: 'M3 10l2-7h14l2 7c0 4-6 4-6 0 0 4-6 4-6 0 0 4-6 4-6 0M5 13v8h14v-8M10 21v-5h4v5',
  Driver: 'M2 17V5h12v12H8m6-9h4l4 5v4h-2M4 17H2m12 0h2M8 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0m12 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  check: 'm4 12 5 5L20 6', mail: 'M2 5h20v14H2zM2 6l10 8L22 6', chair: 'M6 11V4h12v7M4 12h16v4H4zm2 4-1 5m13-5 1 5',
  quote: 'M3 4h18v13H10l-6 4v-4H3zM7 9h10m-10 4h6', sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  photo: 'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0', clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2', edit: 'M4 16 16 4l4 4-12 12H4zM14 6l4 4', plus: 'M4 12h16M12 4v16', circle: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
  // Not in the kit: the account button, drawn on the same 24 grid and stroke.
  person: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21a8 8 0 0 1 16 0',
};
export const Icon = ({ k, size = 20 }: { k: string; size?: number }) => <svg width={size} height={size} aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[k]} /></svg>;

/** In-app navigation that is still a real link: it opens in a new tab, and search engines can follow it. */
export const goTo = (to: string, how: 'push' | 'replace' = 'push') => router[how](to as Href);
const inApp = (to: string) => /^\/(?![/\\])/.test(to);
export function A({ to, className, children, label, replace, current }: { to: string; className?: string; children: ReactNode; label?: string; replace?: boolean; current?: boolean }) {
  const click = (e: MouseEvent<HTMLAnchorElement>) => { if (!inApp(to) || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); goTo(to, replace ? 'replace' : 'push'); };
  return <a href={to} className={className} onClick={click} aria-label={label} aria-current={current ? 'page' : undefined}>{children}</a>;
}

type Act = { to?: string; onClick?: () => void; busy?: boolean; disabled?: boolean; submit?: boolean };
/** The kit's button(): primary pill with an arrow, secondary outline, or an underlined link. */
export function Btn({ children, kind = 'primary', icon, ...a }: Act & { children: ReactNode; kind?: 'primary' | 'secondary' | 'link'; icon?: string | false }) {
  const i = icon === false ? '' : icon ?? (kind === 'primary' ? 'arrow' : '');
  const inner = <>{children}{i ? <Icon k={i} /> : null}</>;
  if (a.to && !a.disabled) return <A to={a.to} className={`btn ${kind}`}>{inner}</A>;
  return <button type={a.submit ? 'submit' : 'button'} className={kind} onClick={a.onClick} disabled={a.disabled || a.busy} aria-busy={a.busy || undefined}>{inner}</button>;
}
/** act(): the main action, and an optional quiet second one. */
export const Actions = ({ children }: { children: ReactNode }) => <div className="actions">{children}</div>;
export const Note = ({ children }: { children: ReactNode }) => <p className="note">{children}</p>;
export const Err = ({ children }: { children: ReactNode }) => children ? <p className="error" role="alert">{children}</p> : null;
export function BackBar({ to, num = '', onBack }: { to?: string; num?: string; onBack?: () => void }) {
  return <div className="bar">{to ? <A to={to} className="btn link"><Icon k="left" size={17} /> Back</A> : <button type="button" className="link" onClick={onBack}><Icon k="left" size={17} /> Back</button>}<span className="num">{num}</span></div>;
}
export const Title = ({ k, t, d }: { k: ReactNode; t: ReactNode; d?: ReactNode }) => <><div className="eyebrow">{k}</div><h1 id="title">{t}</h1>{d ? <p>{d}</p> : null}</>;
export function Item({ to, onClick, icon, t, d, className = '', pressed, time, dateTime, label }: { to?: string; onClick?: () => void; icon?: string; t: ReactNode; d: ReactNode; className?: string; pressed?: boolean; time?: string; dateTime?: string; label?: string }) {
  const inner = <>{time ? <time dateTime={dateTime}>{time}</time> : null}{icon ? <Icon k={icon} size={22} /> : null}<span><strong>{t}</strong><small>{d}</small></span>{pressed === undefined ? <Icon k="right" size={17} /> : null}</>;
  if (to) return <A to={to} className={`btn item ${className}`} label={label}>{inner}</A>;
  return <button type="button" className={`item ${className}`} onClick={onClick} aria-pressed={pressed} aria-label={label}>{inner}</button>;
}
export const Detail = ({ icon, img, t, d }: { icon?: string; img?: string; t: ReactNode; d: ReactNode }) => <div className="detail">{img ? <img src={img} alt="" /> : <Icon k={icon ?? 'circle'} size={22} />}<span><strong>{t}</strong><small>{d}</small></span></div>;
export const Facts = ({ rows }: { rows: [ReactNode, ReactNode][] }) => <div style={{ marginTop: 16 }}>{rows.map(([a, b], i) => <div key={i} className="spread"><span>{a}</span><b>{b}</b></div>)}</div>;
export const Stack = ({ children }: { children: ReactNode }) => <div className="stack">{children}</div>;
export const Grid = ({ children }: { children: ReactNode }) => <div className="grid">{children}</div>;
export const Stat = ({ a, b }: { a: ReactNode; b: ReactNode }) => <div className="stat">{a}<b>{b}</b></div>;

/** form(): fields in the kit's two-column grid, then the action row. */
export function Form({ onSubmit, children, action, busy, back, backText = 'Back', error, id = 'fields' }: { onSubmit: (v: Record<string, string>) => void; children: ReactNode; action: ReactNode; busy?: boolean; back?: string | (() => void); backText?: string; error?: string; id?: string }) {
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); onSubmit(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>); };
  return <form id={id} onSubmit={submit} noValidate={false}><div className="fields">{children}</div><Err>{error}</Err><div className="actions"><Btn submit busy={busy}>{action}</Btn>{back ? typeof back === 'string' ? <Btn kind="link" to={back}>{backText}</Btn> : <Btn kind="link" onClick={back}>{backText}</Btn> : null}</div></form>;
}
type In = { t: string; name: string; value?: string | number; full?: boolean; type?: string; min?: string | number; max?: string | number; maxLength?: number; pattern?: string; inputMode?: 'numeric' | 'email' | 'decimal' | 'text'; placeholder?: string; title?: string; required?: boolean; autoComplete?: string; autoFocus?: boolean };
export const Field = ({ t, name, value, full, required = true, ...p }: In) => <label className={full ? 'full' : ''}>{t}<input name={name} defaultValue={value === undefined ? undefined : String(value)} required={required} {...p} /></label>;
export const Select = ({ t, name, value, options, full = true }: { t: string; name: string; value: string; options: (string | [string, string])[]; full?: boolean }) => <label className={full ? 'full' : ''}>{t}<select name={name} defaultValue={value}>{options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return <option key={v} value={v}>{l}</option>; })}</select></label>;

export const money = (cents: number) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
/** The kit's fmt(): "Mar 13", or "Sat, Mar 13, 2027" in full. */
export const fmt = (d: string, full = false) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', full ? { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' } : { month: 'short', day: 'numeric' });
