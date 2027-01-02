import { web as onWeb } from '../../brand/theme';
import { Order as KitOrder } from '../../exp/order';
import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { c } from '../../brand/theme';
import { useApi } from '../../lib/api';
import { useSession } from '../../lib/session';
import { money, prettyWhen } from '../../shared/rules';
import { Btn, Loading, Notice, Page, Pair, Panel, Problem, Split, T, Wrap } from '../../ui/kit';
import { OrderView, type Order } from '../../ui/order';

function OrderPage() {
  const { id } = useLocalSearchParams<{ id: string }>(), { meta } = useSession();
  const { data: o, error, reload } = useApi<Order>(id ? `/orders/${id}` : null);
  // Stripe confirms a payment a moment after the customer comes back.
  useEffect(() => { if (o?.status !== 'pending') return; const t = setInterval(reload, 3000), end = setTimeout(() => clearInterval(t), 60_000); return () => { clearInterval(t); clearTimeout(end); }; }, [o?.status, reload]);
  if (error && !o) return <Page><Problem error={error} retry={reload} /></Page>;
  if (!o) return <Page footer={false}><Loading tall /></Page>;
  return (
    <Page><Wrap style={{ paddingTop: 64, gap: 32 }}>
      <T v="h1">{o.status === 'paid' ? `Order ${o.number} is in` : o.status === 'pending' ? 'Confirming your payment' : 'This order was not paid'}</T>
      {o.isTest && <Notice>This is a test order. No card was charged.</Notice>}
      {o.status === 'expired' && <><T>The items went back on the shelf and you were not charged.</T><Btn to="/cart">Back to your cart</Btn></>}
      <Split side={<Panel><Pair label="Placed" value={prettyWhen(o.createdAt)} /><Pair label="Sales tax" value={money(o.taxCents)} /><Pair label="Delivery and shipping" value={money(o.deliveryCents)} /><Pair strong label="Total" value={money(o.totalCents)} />
        {meta.insuranceUrl ? <><T v="h3">Event insurance</T><T color={c.soft}>Your venue may ask for a one-day liability policy.</T><Btn small kind="line" to="/insurance">See options</Btn></> : null}<Btn small kind="line" to="/plan">Back to my events</Btn></Panel>}>
        <OrderView o={o} reload={reload} />
      </Split>
    </Wrap></Page>
  );
}

export default onWeb ? KitOrder : OrderPage;
