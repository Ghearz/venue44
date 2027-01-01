import { useEffect, useRef, useState } from 'react';
import { SEND_EVERY_SECONDS } from '../shared/live';
import { api } from './api';

export type ShareState = 'off' | 'starting' | 'on' | 'paused' | 'denied' | 'unavailable' | 'error';
type Fix = { lat: number; lng: number; accuracy: number; heading: number | null; speed: number | null };

/**
 * Sends the phone's position for one run while `on` is true and this page is in front.
 * A web page cannot share with the screen locked or while another app is open: the browser stops it.
 * So the screen is kept awake, and the page says plainly when sharing has paused.
 */
export function useShareLocation(runId: string, on: boolean) {
  const [state, setState] = useState<ShareState>('off'), [sentAt, setSentAt] = useState<number | null>(null);
  const fix = useRef<Fix | null>(null), fresh = useRef(false);
  useEffect(() => {
    if (!on) { setState('off'); return; }
    if (typeof navigator === 'undefined' || !navigator.geolocation) { setState('unavailable'); return; }
    setState('starting');
    let lock: { release: () => Promise<void> } | null = null, stopped = false;
    const awake = async () => { try { lock = await (navigator as any).wakeLock?.request('screen'); } catch { /* Not offered, or low battery. Sharing still works while the screen is on. */ } };
    const watch = navigator.geolocation.watchPosition(
      (p) => { fix.current = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, heading: Number.isFinite(p.coords.heading) ? p.coords.heading : null, speed: Number.isFinite(p.coords.speed) ? p.coords.speed : null }; fresh.current = true; setState((s) => (s === 'starting' || s === 'paused' || s === 'error' ? 'on' : s)); },
      (e) => setState(e.code === e.PERMISSION_DENIED ? 'denied' : 'error'),
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 30_000 },
    );
    const send = async () => {
      if (stopped || !fresh.current || !fix.current || document.visibilityState !== 'visible') return;
      fresh.current = false;
      try { await api(`/driver/runs/${runId}/position`, { body: fix.current }); setSentAt(Date.now()); } catch { /* No signal for a moment. The next fix goes out on its own. */ }
    };
    const tick = setInterval(send, SEND_EVERY_SECONDS * 1000);
    const seen = () => { if (document.visibilityState === 'visible') { void awake(); setState((s) => (s === 'paused' ? 'on' : s)); void send(); } else setState((s) => (s === 'on' ? 'paused' : s)); };
    document.addEventListener('visibilitychange', seen);
    void awake();
    return () => { stopped = true; navigator.geolocation.clearWatch(watch); clearInterval(tick); document.removeEventListener('visibilitychange', seen); void lock?.release().catch(() => {}); };
  }, [runId, on]);
  return { state, sentAt, background: false };
}
