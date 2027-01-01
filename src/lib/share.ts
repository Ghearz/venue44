import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { SEND_EVERY_SECONDS } from '../shared/live';
import { api } from './api';

export type ShareState = 'off' | 'starting' | 'on' | 'paused' | 'denied' | 'unavailable' | 'error';

/**
 * The phone apps. This shares while the app is open, the same as the website.
 * Sharing with the screen locked needs the background location step in docs/live-map.md, which is not switched on yet.
 */
export function useShareLocation(runId: string, on: boolean) {
  const [state, setState] = useState<ShareState>('off'), [sentAt, setSentAt] = useState<number | null>(null);
  useEffect(() => {
    if (!on) { setState('off'); return; }
    let sub: Location.LocationSubscription | null = null, stopped = false, last = 0;
    setState('starting');
    void (async () => {
      const p = await Location.requestForegroundPermissionsAsync();
      if (stopped) return;
      if (p.status !== 'granted') { setState('denied'); return; }
      sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: SEND_EVERY_SECONDS * 1000, distanceInterval: 15 }, (x) => {
        setState('on');
        if (Date.now() - last < (SEND_EVERY_SECONDS - 1) * 1000) return;
        last = Date.now();
        void api(`/driver/runs/${runId}/position`, { body: { lat: x.coords.latitude, lng: x.coords.longitude, accuracy: x.coords.accuracy ?? 50, heading: x.coords.heading != null && x.coords.heading >= 0 ? x.coords.heading : null, speed: x.coords.speed != null && x.coords.speed >= 0 ? x.coords.speed : null } }).then(() => setSentAt(Date.now()), () => {});
      });
      if (stopped) sub.remove();
    })().catch(() => setState('error'));
    const s = AppState.addEventListener('change', (a) => setState((x) => (a === 'active' ? (x === 'paused' ? 'on' : x) : x === 'on' ? 'paused' : x)));
    return () => { stopped = true; sub?.remove(); s.remove(); };
  }, [runId, on]);
  return { state, sentAt, background: false };
}
