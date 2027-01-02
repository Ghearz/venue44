import { web as onWeb } from '../../brand/theme';
import { Plans as KitPlans } from '../../exp/vendor';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { c, web } from '../../brand/theme';
import { api, useAction } from '../../lib/api';
import { useSession } from '../../lib/session';
import { TIERS, type TierId } from '../../shared/catalog';
import { money } from '../../shared/rules';
import { WithBusiness, type Mine } from '../../ui/business';
import { Btn, Notice, Page, Row, Sheet, T, Wrap } from '../../ui/kit';
import { Tiers } from '../../ui/tiers';

function Plans({ b, reload }: { b: Mine; reload: () => Promise<void> }) {
  const a = useAction(), { meta } = useSession(), { done } = useLocalSearchParams<{ done?: string }>(), [to, setTo] = useState<TierId | null>(null), t = to ? TIERS[to] : null;
  useEffect(() => { if (!done) return; const x = setInterval(reload, 3000), end = setTimeout(() => clearInterval(x), 30_000); return () => { clearInterval(x); clearTimeout(end); }; }, [done, reload]);
  const change = () => a.run(() => api<{ url: string | null }>('/business/membership', { body: { tier: to } })).then((r) => { if (!r) return; setTo(null); if (r.url) location.assign(r.url); else { void reload(); setTimeout(reload, 2500); } });
  return <Page footer={false}><Wrap style={{ paddingTop: 40, gap: 28 }}><View style={{ gap: 8 }}><T v="h1">Membership</T><T color={c.soft}>{web ? 'New fees apply to bookings made after you switch.' : `You’re on ${TIERS[b.tier].name}.`}</T></View>{done ? <Notice tone="good">Thanks. Your plan updates here as soon as the payment is confirmed.</Notice> : null}{a.error ? <Notice tone="bad">{a.error}</Notice> : null}
    {/* Phones only show the current plan. Selling memberships in the app would bring App Store billing rules. */}
    {web ? <Tiers current={b.tier} busy={a.busy} onPick={(x) => { a.setError(''); setTo(x); }} /> : null}
    <Sheet open={Boolean(t)} onClose={() => setTo(null)} title={`Switch to ${t?.name}?`}>{t && <><T>{t.monthly ? `${money(t.monthly)} a month, and ${Math.round(t.feeRate * 100)}% of each paid booking. Cancel whenever you like.` : 'Your paid plan ends with the current billing period, and bookings after that have a 15% fee. Extra items, photos and categories stay, but you can’t add more.'}</T>{meta.testPayments ? <Notice>Test mode: nothing is charged.</Notice> : null}{a.error ? <Notice tone="bad">{a.error}</Notice> : null}<Row><Btn busy={a.busy} onPress={change}>{t.monthly && !b.hasSubscription && !meta.testPayments ? 'Go to payment' : `Switch to ${t.name}`}</Btn><Btn kind="quiet" onPress={() => setTo(null)}>{`Stay on ${TIERS[b.tier].name}`}</Btn></Row></>}</Sheet>
  </Wrap></Page>;
}
function Membership() { return <WithBusiness>{(b, reload) => <Plans b={b} reload={reload} />}</WithBusiness>; }

export default onWeb ? KitPlans : Membership;
