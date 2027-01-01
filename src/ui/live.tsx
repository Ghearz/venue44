import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { c } from '../brand/theme';
import { useApi } from '../lib/api';
import { isActive, nextStopKind, SEND_EVERY_SECONDS, STALE_SECONDS, type Live } from '../shared/live';
import { LiveMap } from './livemap';
import { T } from './kit';

/** Reads the live trip and keeps it fresh while the run is on. */
export function useLive(runId: string | null | undefined) {
  const q = useApi<Live>(runId ? `/live/${runId}` : null), on = q.data ? isActive(q.data.status) : true;
  useEffect(() => { if (!runId || !on) return; const t = setInterval(q.reload, SEND_EVERY_SECONDS * 1000); return () => clearInterval(t); }, [runId, on, q.reload]);
  return q;
}
const ago = (iso: string, now: number) => { const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000)); return s < 45 ? 'just now' : s < 90 ? 'a minute ago' : s < 3600 ? `${Math.round(s / 60)} minutes ago` : 'over an hour ago'; };
const useNow = () => { const [n, set] = useState(Date.now()); useEffect(() => { const t = setInterval(() => set(Date.now()), 15_000); return () => clearInterval(t); }, []); return n; };

/** What the shop or the host reads under the map. Said plainly, because the dot alone can mislead. */
export function liveLine(l: Live, who: string, now = Date.now()) {
  if (!l.visible) return l.why;
  if (!l.driver) return `${who} is not sharing their location right now. The time above still holds, and you can call them.`;
  const next = l.stops.find((s) => s.kind === nextStopKind(l.leg, l.status))!, to = next.kind === 'host' && l.viewer === 'host' ? 'you' : next.label;
  if (now - Date.parse(l.driver.at) > STALE_SECONDS * 1000) return `Last seen ${ago(l.driver.at, now)}. Their phone may have lost signal or closed the app.`;
  if (l.status === 'arrived') return `${who} is there now.`;
  const m = l.milesLeft ?? 0;
  return m < 0.2 ? `${who} is almost at ${to}.` : `${who} is about ${m < 10 ? m.toFixed(1) : Math.round(m)} miles from ${to}, as the crow flies. Updated ${ago(l.driver.at, now)}.`;
}

/** The map and one line about it. Shown to the shop, the host and the driver. */
export function LivePanel({ live, who, height }: { live: Live; who: string; height?: number }) {
  const now = useNow();
  return <View style={{ gap: 12 }}>
    <LiveMap live={live} height={height} />
    <T aria-live="polite" color={c.ink} style={{ fontSize: 17, lineHeight: 26 }}>{liveLine(live, who, now)}</T>
    {live.stops.some((s) => !s.exact && !(live.viewer === 'host' && s.kind === 'shop')) ? <T color={c.soft} style={{ fontSize: 14 }}>A stop without a street match sits at the middle of its ZIP code.</T> : null}
  </View>;
}
