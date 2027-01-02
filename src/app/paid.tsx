import { web as onWeb } from '../brand/theme';
import { Paid as KitPaid } from '../exp/order';
import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { useCart } from '../lib/cart';
import { go } from '../lib/nav';
import { useSession } from '../lib/session';
import { Empty, Page, Wrap } from '../ui/kit';

/** Stripe returns here. In the phone app this opens in a small browser that is not signed in, so it only says what happened. */
function Paid() {
  const { order } = useLocalSearchParams<{ order?: string }>(), { user, ready } = useSession(), cart = useCart();
  useEffect(() => { if (ready && user && order) { cart.clear(); go(`/orders/${order}`, 'replace'); } }, [ready, user, order]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Page><Wrap><Empty title="Payment received" text="You can close this page and go back to the app. Your order is under Account." /></Wrap></Page>;
}

export default onWeb ? KitPaid : Paid;
