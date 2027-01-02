import { web as onWeb } from '../brand/theme';
import { Account as KitAccount } from '../exp/shop';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { c } from '../brand/theme';
import { api, setToken, useAction, useApi } from '../lib/api';
import { go } from '../lib/nav';
import { useSession } from '../lib/session';
import { money, prettyDate } from '../shared/rules';
import { BizCard, type Biz } from '../ui/cards';
import { Btn, Empty, Field, Go, Grid, Loading, Notice, Page, Panel, Row, Sheet, Split, T, Wrap } from '../ui/kit';
import type { Order } from '../ui/order';

function Account() {
  const { user, ready, favorites, business, signOut, refresh } = useSession(), a = useAction();
  const orders = useApi<{ orders: Order[] }>(user ? '/orders' : null), saved = useApi<{ businesses: Biz[] }>(user && favorites.length ? `/businesses?ids=${favorites.join(',')}` : null);
  const [name, setName] = useState(''), [phone, setPhone] = useState(''), [ok, setOk] = useState(false), [bye, setBye] = useState(false);
  useEffect(() => { if (user) { setName(user.name); setPhone(user.phone); } }, [user]);
  if (!ready) return <Page footer={false}><Loading tall /></Page>;
  if (!user) return <Page><Wrap><Empty title="Your account" text="Sign in to see your orders, events and saved businesses."><Btn to="/sign-in?next=/account">Sign in</Btn></Empty></Wrap></Page>;
  return (
    <Page><Wrap style={{ paddingTop: 40, gap: 32 }}><T v="h1">{user.name ? `Hi, ${user.name.split(' ')[0]}` : 'Your account'}</T>
      <Split side={<Panel><T v="h2">Your details</T><T>{user.email}</T><Field label="Name" autoComplete="name" value={name} onChangeText={(t) => { setName(t); setOk(false); }} /><Field label="Phone" inputMode="tel" autoComplete="tel" value={phone} onChangeText={(t) => { setPhone(t); setOk(false); }} />{a.error && !bye ? <Notice tone="bad">{a.error}</Notice> : ok ? <Notice tone="good">Saved</Notice> : null}
        <Btn small busy={a.busy} onPress={() => a.run(() => api('/me', { method: 'PATCH', body: { name, phone } })).then((r) => { if (r) { setOk(true); void refresh(); } })}>Save details</Btn>
        <Btn small kind="line" onPress={() => signOut().then(() => go('/', 'replace'))}>Sign out</Btn>{user.admin && <Btn small kind="line" to="/admin">Staff page</Btn>}<Btn small kind="quiet" onPress={() => setBye(true)}>Delete my account</Btn></Panel>}>
        <View style={{ gap: 12 }}><T v="h2">Orders</T>{!orders.data ? <Loading /> : orders.data.orders.length ? orders.data.orders.map((o) => <Go key={o.id} to={`/orders/${o.id}`} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: c.line }}><View style={{ flex: 1 }}><T v="strong">{[...o.bookings.map((b) => b.business), ...o.prints.map((p) => p.name)].join(', ')}</T><T v="small" color={c.soft}>Order {o.number}, {prettyDate(o.createdAt.slice(0, 10))}</T></View><T v="strong">{money(o.totalCents)}</T></Go>) : <T color={c.soft}>Nothing ordered yet.</T>}</View>
        <View style={{ gap: 16 }}><T v="h2">Saved businesses</T>{favorites.length && saved.data ? <Grid min={220}>{saved.data.businesses.map((b) => <BizCard key={b.id} b={b} pick />)}</Grid> : <T color={c.soft}>Tap “Save” on a business to keep it here.</T>}</View>
        <Row><Btn small kind="line" to="/plan">My events</Btn><Btn small kind="line" to={business ? '/business/dashboard' : '/business'}>{business ? 'My business' : 'List your business'}</Btn></Row>
      </Split>
    </Wrap>
      <Sheet open={bye} onClose={() => setBye(false)} title="Delete your account?"><T>This removes your profile, events, checklists, messages and files{business ? `, and takes ${business.name} off Venue 44` : ''}. Order records stay without your name, address or phone, because tax law requires them. This can’t be undone.</T>{a.error ? <Notice tone="bad">{a.error}</Notice> : null}<Row><Btn kind="danger" busy={a.busy} onPress={() => a.run(() => api('/me', { method: 'DELETE' })).then(async (r) => { if (r) { await setToken(null); await refresh(); go('/', 'replace'); } })}>Delete my account</Btn><Btn kind="quiet" onPress={() => setBye(false)}>Keep it</Btn></Row></Sheet>
    </Page>
  );
}

export default onWeb ? KitAccount : Account;
