import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { web } from '../brand/theme';
import { api, useAction } from '../lib/api';
import { Btn, Row, T } from './kit';
import { c } from '../brand/theme';

export async function choose(pdf: boolean, camera = false): Promise<(FormData & { uri?: string }) | null> {
  const form = new FormData();
  if (web) {
    const file = await new Promise<File | null>((done) => { const i = document.createElement('input'); i.type = 'file'; i.accept = `image/jpeg,image/png,image/webp${pdf ? ',application/pdf' : ''}`; if (camera) i.setAttribute('capture', 'environment'); i.onchange = () => done(i.files?.[0] ?? null); i.oncancel = () => done(null); i.click(); });
    if (!file) return null;
    form.set('file', file); return Object.assign(form, { uri: URL.createObjectURL(file) });
  }
  // No camera permission, or no camera: fall back to the photo library.
  const shoot = camera && (await ImagePicker.requestCameraPermissionsAsync()).granted;
  const r = await (shoot ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync)({ mediaTypes: ['images'], quality: 0.7 });
  const a = r.canceled ? null : r.assets[0];
  if (!a) return null;
  form.append('file', { uri: a.uri, name: a.fileName ?? 'photo.jpg', type: a.mimeType ?? 'image/jpeg' } as unknown as Blob);
  return Object.assign(form, { uri: a.uri });
}
export function Upload({ label, isPrivate, pdf, onDone, name, kind = 'line' }: { label: string; isPrivate?: boolean; pdf?: boolean; onDone: (f: { id: string; url: string; name: string }) => void; name?: string; kind?: 'line' | 'tan' }) {
  const a = useAction(), [last, setLast] = useState(name ?? '');
  const pick = () => a.run(async () => { const f = await choose(Boolean(pdf)); if (!f) return; if (isPrivate) f.append('private', '1'); const r = await api<{ id: string; url: string; name: string }>('/files', { body: f }); setLast(r.name); onDone(r); });
  return <Row><Btn small kind={kind} busy={a.busy} onPress={pick}>{label}</Btn>{a.error ? <T v="small" role="alert" color={c.bad}>{a.error}</T> : isPrivate && last ? <T v="small">{last}</T> : null}</Row>;
}
