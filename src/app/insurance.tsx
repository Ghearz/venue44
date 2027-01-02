import { web as onWeb } from '../brand/theme';
import { Insurance as KitInsurance } from '../exp/more';
import { Linking } from 'react-native';
import { c } from '../brand/theme';
import { useSession } from '../lib/session';
import { Btn, Head, Page, T, Wrap } from '../ui/kit';

function Insurance() {
  const { meta } = useSession();
  return <Page><Head title="Event insurance" text="Your venue may ask you for a one-day liability policy, in case a guest is hurt or something is damaged." /><Wrap narrow style={{ gap: 20 }}>
    <T v="h2">Before you buy</T><T>Ask your venue how much liability cover it needs, whether it must be named on the policy, and if alcohol has to be included. Ask how far ahead they need the certificate, too.</T>
    {meta.insuranceUrl ? <Btn onPress={() => Linking.openURL(meta.insuranceUrl)}>Get a quote from our partner</Btn> : <T color={c.soft}>We’re choosing an insurance partner. Until then, ask your own home insurer or agent for a special event policy.</T>}
    <T v="small" color={c.soft}>Venue 44 does not sell or give advice on insurance. The insurer sets the price and terms.</T>
  </Wrap></Page>;
}

export default onWeb ? KitInsurance : Insurance;
