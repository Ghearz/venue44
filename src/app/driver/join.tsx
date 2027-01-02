import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { c } from '../../brand/theme';
import { api, useAction } from '../../lib/api';
import { useSession } from '../../lib/session';
import { blankDriver, Checks, driverBody, DriverFields, DriverPapers, type DriverForm, type Me } from '../../ui/driver';
import { Btn, Empty, Notice, Page, Row, T, Wrap } from '../../ui/kit';
import { web as onWeb } from '../../brand/theme';
import { Join as KitJoin } from '../../exp/driver';

const SAY = { live: ['You’re ready to drive', 'Take your first run whenever one suits you.'], review: ['Almost there', 'A person checks your papers. We’ll email you when you can take runs.'], waitlist: ['You’re on the waiting list', 'We’re opening around Frisco first. Your details are saved for when we reach you.'] } as const;
function JoinDriver() {
  const { user, driver, ready, refresh, meta } = useSession(), a = useAction();
  const [d, setD] = useState<DriverForm>(blankDriver), [step, setStep] = useState(0), [res, setRes] = useState<{ status: keyof typeof SAY; checks: Me['checks'] } | null>(null);
  useEffect(() => { if (user) setD((o) => ({ ...o, name: o.name || user.name, phone: o.phone || user.phone })); }, [user]);
  const set = (x: Partial<DriverForm>) => { setD((o) => ({ ...o, ...x })); a.setError(''); };
  if (ready && !user) return <Page><Wrap><Empty title="First, sign in" text="Your runs and your pay belong to your account, so start there."><Btn to="/sign-in?next=/driver/join">Sign in or join</Btn></Empty></Wrap></Page>;
  if (res) return <Page key="done"><Wrap narrow style={{ paddingTop: 64, gap: 24 }}><T v="hero" level={1}>{SAY[res.status][0]}</T><T style={{ fontSize: 18 }}>{SAY[res.status][1]}</T><Checks list={res.checks} /><Btn to="/driver">{res.status === 'live' ? 'See open runs' : 'Go to my page'}</Btn></Wrap></Page>;
  if (driver) return <Page><Wrap><Empty title="You’re already signed up"><Btn to="/driver">See my runs</Btn></Empty></Wrap></Page>;
  const next = () => {
    if (step === 0) { if (d.name.trim().length < 2) return a.setError('Enter your name'); if (d.kind === 'company' && d.company.trim().length < 2) return a.setError('Enter your company name'); if (d.phone.replace(/\D/g, '').length < 10) return a.setError('Enter a phone number with the area code'); if (!/^\d{5}$/.test(d.zip)) return a.setError('Enter a five-digit ZIP'); if (!d.radiusMiles) return a.setError('How far will you drive? Enter at least 1 mile.'); return setStep(1); }
    void a.run(() => api('/driver', { body: driverBody(d) })).then((r) => { if (r) { setRes(r); void refresh(); } });
  };
  return <Page key={step}><Wrap narrow style={{ paddingTop: 56, gap: 32 }}>
    <View style={{ gap: 8 }}><T color={c.soft}>Step {step + 1} of 2</T><T v="h1">{step ? 'Your papers' : 'You and your vehicle'}</T></View>
    {step === 0 ? <DriverFields d={d} set={set} /> : <>{meta.testPayments && <Notice>Test mode: you can skip this and add your papers later.</Notice>}<DriverPapers d={d} set={set} /></>}
    {a.error ? <Notice tone="bad">{a.error}</Notice> : null}
    <Row gap={20}><Btn busy={a.busy} onPress={next}>{step ? 'Finish sign-up' : 'Next'}</Btn>{step > 0 && <Btn kind="quiet" onPress={() => setStep(0)}>Back</Btn>}</Row>
  </Wrap></Page>;
}

export default onWeb ? KitJoin : JoinDriver;
