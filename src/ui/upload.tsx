import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { web } from '../brand/theme';
import { api, useAction } from '../lib/api';
import { Btn, Row, T } from './kit';
import { c } from '../brand/theme';

async function choose(pdf: boolean): Promise<FormData | null> {
  const form = new FormData();
  if (web) {
    const file = await new Promise<File | null>((done) => { const i = document.createElement('input'); i.type = 'file'; i.accept = `image/jpeg,image/png,image/webp${pdf ? ',application/pdf' : ''}`; i.onchange = () => done(i.files?.[0] ?? null); i.oncancel = () => done(null); i.click(); });
    if (!file) return null;
    form.set('file', file); return form;
  }
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
  const a = r.canceled ? null : r.assets[0];
  if (!a) return null;
  form.append('file', { uri: a.uri, name: a.fileName ?? 'photo.jpg', type: a.mimeType ?? 'image/jpeg' } as unknown as Blob);
  return form;
}
export function Upload({ label, isPrivate, pdf, onDone, name, kind = 'line' }: { label: string; isPrivate?: boolean; pdf?: boolean; onDone: (f: { id: string; url: string; name: string }) => void; name?: string; kind?: 'line' | 'tan' }) {
  const a = useAction(), [last, setLast] = useState(name ?? '');
  const pick = () => a.run(async () => { const f = await choose(Boolean(pdf)); if (!f) return; if (isPrivate) f.append('private', '1'); const r = await api<{ id: string; url: string; name: string }>('/files', { body: f }); setLast(r.name); onDone(r); });
  return <Row><Btn small kind={kind} busy={a.busy} onPress={pick}>{label}</Btn>{a.error ? <T v="small" role="alert" color={c.bad}>{a.error}</T> : isPrivate && last ? <T v="small">{last}</T> : null}</Row>;
}
