import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { LOOK } from '../brand/look';
import { c } from '../brand/theme';
import { api, setToken, useAction } from '../lib/api';
import { go } from '../lib/nav';
import { useSession } from '../lib/session';
import { Btn, Field, Notice, Page, Photo, Row, T, useWide, Wrap } from '../ui/kit';
import { web as onWeb } from '../brand/theme';
import { SignIn as KitSignIn } from '../exp/host';

function SignIn() {
  const { next } = useLocalSearchParams<{ next?: string }>(), { refresh } = useSession(), wide = useWide(), a = useAction();
  const [email, setEmail] = useState(''), [name, setName] = useState(''), [code, setCode] = useState(''), [sent, setSent] = useState(false), [shown, setShown] = useState('');
  // Only paths inside the app, so a crafted link cannot send someone elsewhere after signing in.
  const to = next && /^\/(?![/\\])/.test(next) ? next : '/plan';
  const ask = () => a.run(async () => { const r = await api<{ code?: string }>('/auth/code', { body: { email } }); setShown(r.code ?? ''); setSent(true); });
  const verify = () => a.run(async () => { const r = await api<{ token?: string }>('/auth/verify', { body: { email, code, ...(name.trim() ? { name } : {}) } }); if (r.token) await setToken(r.token); await refresh(); go(to, 'replace'); });
  return (
    <Page footer={false}><Wrap style={{ paddingTop: wide ? 64 : 32, flexDirection: 'row', gap: 72 }}>
      <View style={{ flex: 1, gap: 20, maxWidth: 440 }}>
        <T v="h1">{sent ? 'Check your email' : 'Sign in or join'}</T>
        {!sent ? <><T color={c.soft}>We email you a six-digit code. There’s no password to remember.</T>
          <Field label="Email" inputMode="email" autoCapitalize="none" autoComplete="email" value={email} onChangeText={setEmail} onSubmitEditing={ask} />
          <Field label="Your name" autoComplete="name" value={name} onChangeText={setName} hint="If you’re new here" onSubmitEditing={ask} />
          {a.error ? <Notice tone="bad">{a.error}</Notice> : null}<Btn busy={a.busy} onPress={ask}>Email me a code</Btn><T v="small" color={c.soft}>By continuing you agree to our terms and privacy policy.</T><Row gap={4}><Btn small kind="quiet" to="/legal/terms">Terms</Btn><Btn small kind="quiet" to="/legal/privacy">Privacy</Btn></Row></>
          : <><T color={c.soft}>We sent a code to {email}. It works for 15 minutes.</T>{shown ? <Notice>{`Demo mode: no email was sent. Your code is ${shown}.`}</Notice> : null}
            <Field label="Six-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={code} onChangeText={setCode} onSubmitEditing={verify} />
            {a.error ? <Notice tone="bad">{a.error}</Notice> : null}<Btn busy={a.busy} disabled={code.length < 6} onPress={verify}>Sign in</Btn><Btn kind="quiet" small onPress={() => { setSent(false); setCode(''); a.setError(''); }}>Use another email or get a new code</Btn></>}
      </View>
      {wide && <Photo look={LOOK.votive} position="70% 60%" style={{ flex: 1, height: 680 }} />}
    </Wrap></Page>
  );
}

export default onWeb ? KitSignIn : SignIn;
