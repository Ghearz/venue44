import { useState } from 'react';
import { api, useAction } from '../lib/api';
import { useSession } from '../lib/session';
import { Btn, Field, Notice, Sheet, T } from './kit';

export function Report({ kind, id, label = 'Report' }: { kind: 'business' | 'item' | 'review' | 'message'; id: string; label?: string }) {
  const { user } = useSession(), [open, setOpen] = useState(false), [reason, setReason] = useState(''), [sent, setSent] = useState(false), a = useAction();
  return <>
    <Btn small kind="quiet" {...(user ? { onPress: () => setOpen(true) } : { to: '/sign-in' })}>{label}</Btn>
    <Sheet open={open} onClose={() => setOpen(false)} title="Report a problem">
      {sent ? <Notice tone="good">Thanks. A person at Venue 44 will look at this.</Notice> : <><T>Tell us if something is false, unsafe or offensive.</T><Field label="What is wrong?" multiline value={reason} onChangeText={setReason} error={a.error} /><Btn busy={a.busy} onPress={() => a.run(() => api('/reports', { body: { kind, targetId: id, reason } })).then((r) => r && setSent(true))}>Send report</Btn></>}
    </Sheet></>;
}
