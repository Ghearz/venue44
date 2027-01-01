import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { c, web } from '../brand/theme';
import { api, useAction } from '../lib/api';
import { useShareLocation } from '../lib/share';
import { store } from '../lib/store';
import { LIVE_KEEP_HOURS, SHARE_EARLY_MINUTES, type Live } from '../shared/live';
import { Btn, Notice, Row, Sheet, T } from './kit';

/** The driver's yes, asked once, in words a driver can check against what happens. */
export function ConsentSheet({ open, onClose, shop, onYes }: { open: boolean; onClose: () => void; shop: string; onYes: () => void }) {
  const a = useAction();
  return <Sheet open={open} onClose={onClose} title="Share your location on runs?">
    <T>While you are on a run, {shop} and the host can watch you come on a map, so they stop calling to ask where you are.</T>
    <View style={{ gap: 8 }}>
      <T>• Only during a run you took: from {SHARE_EARLY_MINUTES} minutes before your first stop until you finish, give it up, or it is called off.</T>
      <T>• {shop} sees you for the whole trip. The host sees you only while you are on the way to them or with them.</T>
      <T>• You can pause on any run. Pausing deletes what was shared for that run.</T>
      <T>• Positions are deleted when the run ends, and never kept longer than {LIVE_KEEP_HOURS} hours. They are not sold or used for anything else.</T>
      {web ? <T>• On the website it shares only while this page is open with the screen on. Locking the phone pauses it.</T> : null}
    </View>
    {a.error ? <Notice tone="bad">{a.error}</Notice> : null}
    <Row><Btn busy={a.busy} onPress={() => a.run(() => api('/driver/location/consent', { body: { yes: true } })).then((x) => { if (x) { onClose(); onYes(); } })}>Yes, share during my runs</Btn><Btn kind="quiet" onPress={onClose}>Not now</Btn></Row>
  </Sheet>;
}

/** The sharing switch on an active run. */
export function ShareBar({ live, shop, reload, sun }: { live: Live; shop: string; reload: () => void; sun?: boolean }) {
  const key = `pause-${live.runId}`, [paused, setPaused] = useState<boolean | null>(null), [ask, setAsk] = useState(false), a = useAction();
  useEffect(() => { void store.get<boolean>(key).then((v) => setPaused(Boolean(v))); }, [key]);
  const on = live.consent && live.canShare && paused === false, share = useShareLocation(live.runId, on);
  const ink = sun ? c.navy : c.ink, quiet = sun ? '#566079' : c.soft, kind = sun ? 'line' : 'cream';
  const pause = async (v: boolean) => { setPaused(v); await store.set(key, v); if (v) await a.run(() => api(`/driver/runs/${live.runId}/position`, { method: 'DELETE' })); reload(); };
  const who = live.leg === 'out' ? `${shop}, and the host once you are loaded` : `the host and ${shop}`;
  let line: string;
  if (!live.consent) line = 'Let the shop and the host watch you come on a map. Only during this run.';
  else if (!live.canShare) line = `Sharing starts ${SHARE_EARLY_MINUTES} minutes before your first stop.`;
  else if (paused) line = 'Paused. Nobody sees where you are.';
  else line = { off: '', starting: 'Finding you…', on: `Sharing with ${who}.`, paused: 'Paused while this page is hidden. Open it again to keep sharing.', denied: 'Location is blocked for Venue 44. Allow it in your phone or browser settings.', unavailable: 'This phone or browser cannot share its location.', error: 'Your phone could not find you. Try near a window or outdoors.' }[share.state];
  return <View style={{ gap: 10, paddingTop: 14 }}>
    <Row style={{ justifyContent: 'space-between' }}>
      <T v="strong" color={ink} style={{ flex: 1, minWidth: 180 }} aria-live="polite">{line}</T>
      {!live.consent ? <Btn small kind={kind} onPress={() => setAsk(true)}>Share my location</Btn>
        : live.canShare ? <Btn small kind={kind} busy={a.busy} onPress={() => void pause(!paused)}>{paused ? 'Share again' : 'Pause'}</Btn> : null}
    </Row>
    {web && on && share.state !== 'denied' ? <T color={quiet}>Keep this page open with the screen on. Locking the phone or opening another app pauses sharing.</T> : null}
    {live.consent ? <Btn small kind="quiet" busy={a.busy} onPress={() => void a.run(() => api('/driver/location/consent', { body: { yes: false } })).then(reload)} style={{ alignSelf: 'flex-start' }}>Turn sharing off for all my runs</Btn> : null}
    {a.error ? <Notice tone="bad">{a.error}</Notice> : null}
    <ConsentSheet open={ask} onClose={() => setAsk(false)} shop={shop} onYes={() => { setPaused(false); void store.set(key, false); reload(); }} />
  </View>;
}
