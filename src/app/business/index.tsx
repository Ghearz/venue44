import { web as onWeb } from '../../brand/theme';
import { Intro as KitIntro } from '../../exp/vendor';
import { useState } from 'react';
import { View } from 'react-native';
import { LOOK } from '../../brand/look';
import { c } from '../../brand/theme';
import { useSession } from '../../lib/session';
import { TIERS } from '../../shared/catalog';
import { money } from '../../shared/rules';
import { Btn, cents, Field, Page, Panel, Photo, Split, Stage, T, useEdge, useWide, Wrap } from '../../ui/kit';
import { Tiers } from '../../ui/tiers';

function ForBusiness() {
  const wide = useWide(), pad = useEdge(), { business } = useSession(), [sales, setSales] = useState('1000'), s = cents(sales);
  // Premium pays its own card costs: 2.9% plus 30 cents a booking, here on bookings of about $300.
  const keep = { listed: s - s * TIERS.listed.feeRate, pro: s - s * TIERS.pro.feeRate - TIERS.pro.monthly, premium: s - s * 0.029 - Math.ceil(s / 30000) * 30 - TIERS.premium.monthly };
  const best = s ? (Object.entries(keep).sort((a, b) => b[1] - a[1])[0][0] as keyof typeof keep) : 'listed';
  return (
    <Page>
      <Stage><View style={{ flexDirection: wide ? 'row' : 'column' }}>
        <View style={{ flex: wide ? 1 : undefined, gap: 26, paddingHorizontal: pad, paddingTop: wide ? 96 : 48, paddingBottom: wide ? 88 : 44, justifyContent: 'flex-end' }}><T v="hero" color={c.cream}>Get asked only for jobs you can do</T><T color={c.white} style={{ fontSize: 18, lineHeight: 28 }}>Set your dates, distance, party size and starting price. Requests that don’t match never reach you, so the ones that do are worth your time.</T><Btn to={business ? '/business/dashboard' : '/business/join'}>{business ? 'Open my dashboard' : 'List your business free'}</Btn></View>
        <Photo look={LOOK.wedding} label="Ivory and pink roses beside an aisle" position="50% 20%" style={wide ? { width: '42%', minHeight: 640 } : { height: 360 }} />
      </View></Stage>
      <Wrap style={{ paddingTop: wide ? 112 : 64, gap: wide ? 112 : 72 }}>
        <View style={{ gap: 32 }}><View style={{ gap: 12 }}><T v="h1" level={2}>Three plans. Change any time.</T><T color={c.soft}>The percentage applies to rentals booked and paid on Venue 44. Jobs you win through a quote have no fee.</T></View><Tiers current={undefined} /></View>
        <Split side={<Panel dark><T v="h2" color={c.cream}>{TIERS[best].name} keeps you the most</T>{(['listed', 'pro', 'premium'] as const).map((id) => <View key={id} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T color={c.white} v={id === best ? 'strong' : 'body'}>{TIERS[id].name}</T><T color={c.white} v={id === best ? 'strong' : 'body'}>{money(Math.round(keep[id]))}</T></View>)}<T v="small" color={c.onNavy}>What you keep in a month after fees and the plan price. Premium pays its own card costs, about 2.9% plus 30 cents a booking.</T></Panel>}>
          <View style={{ gap: 16 }}><T v="h2">Which plan pays off?</T><Field label="Rental bookings in a typical month" prefix="$" inputMode="numeric" value={sales} onChangeText={setSales} style={{ maxWidth: 320 }} /></View>
          <View style={{ gap: 12 }}><T v="h2">How getting paid works</T><T>The customer pays when they book. You have 24 hours to accept. The money is sent to your bank a day after the rental comes back.</T></View>
          <View style={{ gap: 12 }}><T v="h2">No van? Post it to a driver</T><T>Set what the trip pays, and drivers near you can take it. You and the customer see the same arrival time, and you get a photo once it’s all in place. The pay comes out of what you earn on that booking.</T></View>
          <View style={{ gap: 12 }}><T v="h2">What we check</T><T>Signing up takes a few minutes, and most businesses go live right away. We check your area, look for a duplicate listing, and look up your Texas sales tax permit if you have one. Food businesses need a liability certificate, and bounce houses need their state paperwork before anyone can book.</T></View>
        </Split>
      </Wrap>
    </Page>
  );
}

export default onWeb ? KitIntro : ForBusiness;
