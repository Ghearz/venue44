import { web as onWeb } from '../../brand/theme';
import { Join as KitJoin } from '../../exp/vendor';
import { useState } from 'react';
import { View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { c } from '../../brand/theme';
import { api, useAction } from '../../lib/api';
import { useSession } from '../../lib/session';
import type { SignupCheck } from '../../shared/rules';
import { Btn, Check, Empty, Notice, Page, Row, T, useWide, Wrap } from '../../ui/kit';
import { Basics, blank, Fit, Papers, Photos, type Draft } from '../../ui/profile';

const steps = ['Your business', 'Jobs you take', 'Photos', 'Paperwork'];
const SAY = { live: ['You’re live', 'Customers in Frisco can find you now.'], review: ['Almost there', 'A person needs to look at the items below. We’ll email you when you’re live. You can fix them from your profile at any time.'], waitlist: ['You’re on the waiting list', 'We’re opening around Frisco first, then the rest of DFW and North Texas. Your profile is saved for when we reach you.'] } as const;
function Join() {
  const { user, business, refresh } = useSession(), wide = useWide(), still = useReducedMotion(), a = useAction();
  const [d, setD] = useState<Draft>(blank), [step, setStep] = useState(0), [err, setErr] = useState(''), [res, setRes] = useState<{ status: keyof typeof SAY; slug: string; checks: SignupCheck[] } | null>(null);
  const set = (x: Partial<Draft>) => { setD((o) => ({ ...o, ...x })); setErr(''); };
  if (!user) return <Page><Wrap><Empty title="First, sign in" text="Your listing belongs to your account, so start there."><Btn to="/sign-in?next=/business/join">Sign in or join</Btn></Empty></Wrap></Page>;
  if (res) { const good = res.checks.filter((x) => x.result !== 'flag').length / res.checks.length; return (
    <Page key="result"><Wrap style={{ paddingTop: 48, flexDirection: wide ? 'row' : 'column', gap: 48, alignItems: wide ? 'flex-end' : 'stretch' }}>
      <View accessible accessibilityLabel={`${Math.round(good * 100)} percent of checks passed`} style={[{ borderTopLeftRadius: 110, borderTopRightRadius: 110 }, { width: 220, height: 300, backgroundColor: c.card, overflow: 'hidden', justifyContent: 'flex-end', alignSelf: wide ? undefined : 'center' }]}><Animated.View style={[{ height: `${good * 100}%`, backgroundColor: res.status === 'live' ? c.tan : c.cream }, still ? {} : { animationName: { from: { height: '0%' }, to: { height: `${good * 100}%` } }, animationDuration: '1100ms', animationTimingFunction: 'ease-out' }]} /><View style={{ position: 'absolute', left: 0, right: 0, bottom: 90 }}><T v="hero" center>44</T></View></View>
      <View style={{ flex: wide ? 1 : undefined, gap: 16 }}><T v="h1">{SAY[res.status][0]}</T><T>{SAY[res.status][1]}</T>{res.checks.map((x) => <Check key={x.kind} ok={x.result !== 'flag'}>{x.detail}</Check>)}<Row><Btn to="/business/dashboard">Open my dashboard</Btn>{res.status === 'live' && <Btn kind="line" to={`/b/${res.slug}`}>See my page</Btn>}</Row></View>
    </Wrap></Page>); }
  if (business) return <Page><Wrap><Empty title={`${business.name} is already here`}><Btn to="/business/dashboard">Open my dashboard</Btn></Empty></Wrap></Page>;
  const next = () => {
    if (step === 0 && (d.name.trim().length < 2 || !/^\d{5}$/.test(d.zip))) return setErr('Add your business name and five-digit ZIP');
    if (step === 1 && !d.radiusMiles) return setErr('How far do you travel? Enter at least 1 mile.');
    if (step < 3) return setStep(step + 1);
    void a.run(() => api('/business', { body: d })).then((r) => { if (r) { setRes(r); void refresh(); } });
  };
  return (
    <Page key={step}><Wrap narrow style={{ paddingTop: 40, gap: 24 }}>
      <View style={{ gap: 6 }}><T color={c.soft}>Step {step + 1} of 4</T><T v="h1">{steps[step]}</T></View>
      <View aria-hidden style={{ flexDirection: 'row', gap: 6 }}>{steps.map((_, i) => <View key={i} style={{ flex: 1, height: 4, backgroundColor: i <= step ? c.tan : c.line }} />)}</View>
      {step === 0 ? <Basics d={d} set={set} /> : step === 1 ? <Fit d={d} set={set} /> : step === 2 ? <Photos d={d} set={set} tier="listed" /> : <Papers d={d} set={set} />}
      {err || a.error ? <Notice tone="bad">{err || a.error}</Notice> : null}
      <Row><Btn busy={a.busy} onPress={next}>{step === 3 ? 'List my business' : 'Next'}</Btn>{step > 0 && <Btn kind="quiet" onPress={() => setStep(step - 1)}>Back</Btn>}</Row>
    </Wrap></Page>
  );
}

export default onWeb ? KitJoin : Join;
