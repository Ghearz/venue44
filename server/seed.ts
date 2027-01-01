import { and, eq, gt, sql } from 'drizzle-orm';
import { suggestPay, type Leg, type Vehicle } from '../src/shared/driving';
import { addDays, centralToUtc, miles, split, tax, todayCentral } from '../src/shared/rules';
import type { DB } from './deps';
import * as s from './schema';

/* ---------- Print shop ---------- */
type P = [slug: string, name: string, section: string, description: string, ratio: number, shape: 'card' | 'banner' | 'sign' | 'round' | 'fold' | 'box', options: [string, number][]];
const PRINT: P[] = [
  ['invitations', 'Invitations', 'Invitations and cards', 'Flat 5 by 7 cards on thick matte stock. Envelopes included.', 0.72, 'card', [['25 cards', 3800], ['50 cards', 5200], ['100 cards', 7400]]],
  ['save-the-dates', 'Save the dates', 'Invitations and cards', 'Postcards that go out months ahead.', 1.4, 'card', [['50 cards', 4400], ['100 cards', 6200]]],
  ['folded-programs', 'Folded programs', 'Invitations and cards', 'One fold, four pages, for the order of the day.', 0.78, 'fold', [['50 programs', 5800], ['100 programs', 8200]]],
  ['thank-you-cards', 'Thank-you cards', 'Invitations and cards', 'Folded, blank inside, easy to write on.', 1.3, 'fold', [['25 cards', 3400], ['50 cards', 4800]]],
  ['rsvp-cards', 'RSVP cards', 'Invitations and cards', 'Small reply cards with space for a QR code.', 1.4, 'card', [['50 cards', 3200], ['100 cards', 4600]]],
  ['welcome-signs', 'Welcome sign', 'Signs and banners', 'Rigid foam board, ready for an easel.', 0.67, 'sign', [['18 × 24 in', 5800], ['24 × 36 in', 8400]]],
  ['banners', 'Vinyl banner', 'Signs and banners', 'Hemmed edges and metal grommets, for indoors or out.', 2, 'banner', [['4 × 2 ft', 4200], ['6 × 3 ft', 6800], ['8 × 4 ft', 10400]]],
  ['yard-signs', 'Yard signs', 'Signs and banners', 'Point guests to parking and the right door. Stakes included.', 1.33, 'sign', [['2 signs', 4400], ['5 signs', 8500]]],
  ['backdrops', 'Photo backdrop', 'Signs and banners', 'Fabric with a pole pocket, for step-and-repeat photos.', 1, 'banner', [['8 × 8 ft', 21000]]],
  ['retractable-banners', 'Retractable banner', 'Signs and banners', 'Pulls up from its own stand in a few seconds.', 0.42, 'sign', [['33 × 80 in', 14900]]],
  ['floor-decals', 'Dance floor decal', 'Signs and banners', 'Peels up clean after the party.', 1, 'round', [['3 ft across', 7900], ['5 ft across', 15900]]],
  ['seating-charts', 'Seating chart', 'Signs and banners', 'Large board with every table and name.', 0.67, 'sign', [['24 × 36 in', 8900]]],
  ['stickers', 'Favor stickers', 'Labels and stickers', 'Two-inch circles for bags, jars and envelopes.', 1, 'round', [['50 stickers', 2800], ['100 stickers', 3900], ['250 stickers', 6600]]],
  ['bottle-labels', 'Bottle labels', 'Labels and stickers', 'Water-resistant, sized for water or wine.', 2.4, 'banner', [['50 labels', 3600], ['100 labels', 5200]]],
  ['die-cut-stickers', 'Die-cut stickers', 'Labels and stickers', 'Cut to the outline of your art.', 1, 'round', [['100 stickers', 5400], ['250 stickers', 8900]]],
  ['table-cards', 'Table cards', 'Table and favors', 'Tented cards with table numbers on both sides.', 0.8, 'fold', [['10 cards', 2600], ['25 cards', 4400]]],
  ['menus', 'Menus', 'Table and favors', 'Tall, slim cards that sit on the plate.', 0.42, 'card', [['50 menus', 4200], ['100 menus', 6400]]],
  ['place-cards', 'Place cards', 'Table and favors', 'Printed with each guest’s name.', 1.6, 'fold', [['50 cards', 3600], ['100 cards', 5400]]],
  ['coasters', 'Coasters', 'Table and favors', 'Thick pulpboard, printed both sides.', 1, 'round', [['50 coasters', 5900], ['100 coasters', 8400]]],
  ['favor-tags', 'Favor tags', 'Table and favors', 'Drilled and ready to tie.', 0.55, 'card', [['50 tags', 2900], ['100 tags', 4100]]],
  ['favor-boxes', 'Favor boxes', 'Table and favors', 'Ships flat and folds in seconds.', 1, 'box', [['50 boxes', 9800]]],
  ['business-cards', 'Business cards', 'For your business', 'For vendors who meet new clients at every event.', 1.75, 'card', [['250 cards', 3900], ['500 cards', 4900]]],
  ['flyers', 'Flyers', 'For your business', 'Half or full page on glossy stock.', 0.77, 'card', [['100 flyers', 5900], ['500 flyers', 11900]]],
  ['table-covers', 'Branded table cover', 'For your business', 'Full-color fabric for a six-foot table.', 2.2, 'banner', [['6 ft table', 16900]]],
];
/** Real shops start with every product off, because the prices are placeholders until someone sets them. */
export async function seedPrint(db: DB, active: boolean) {
  const [n] = await db.select({ n: sql<number>`count(*)::int` }).from(s.printProducts);
  if (n.n) return;
  await db.insert(s.printProducts).values(PRINT.map(([slug, name, section, description, ratio, shape, options], sort) => ({ slug, name, section, description, ratio, shape, active, sort, options: options.map(([label, priceCents], i) => ({ id: String(i + 1), label, priceCents })) })));
}

/* ---------- Sample businesses, for demos only ---------- */
type B = Omit<typeof s.businesses.$inferInsert, 'slug' | 'city' | 'isSample' | 'status' | 'id'> & { slug: string; city: string; said?: [string, number, string][]; stock?: [string, string, number, string, number, string, string][] };
const P = (...n: string[]) => n.map((x) => `/demo/${x.includes('.') ? x : `${x}.jpg`}`);
const BUSINESSES: B[] = [
  { slug: 'garden-court', name: 'Garden Court', category: 'spaces', tier: 'premium', zip: '75034', city: 'Frisco', tagline: 'A walled garden and glass hall for up to 180', about: 'Ceremony under the oaks, dinner in the glass hall, and a lawn in between. Tables, chairs and a rain plan come with every booking.', minGuests: 30, maxGuests: 180, priceFromCents: 320000, radiusMiles: 40, photos: P('garden', 'chair-patio'), insuranceVerified: true, facts: { 'Indoor or outdoor': 'Both', 'Tables and chairs': 'Included for 180', 'Outside food': 'Yes, licensed caterers', Alcohol: 'Yes, with a TABC bartender', Parking: '90 spaces, free', 'Step-free access': 'Yes', 'Open until': '11 PM' }, said: [['Maya', 5, 'The rain plan saved us. They moved 120 chairs inside in half an hour and it still looked beautiful.'], ['Devon', 5, 'Easy walkthrough, clear pricing, and the staff stayed until the last box was out.']] },
  { slug: 'rail-district-loft', name: 'Rail District Loft', category: 'spaces', tier: 'pro', zip: '75034', city: 'Frisco', tagline: 'Brick, big windows and an open floor', about: 'A second-floor loft with freight-elevator access and a catering kitchen. Good for birthdays, showers and holiday parties.', minGuests: 20, maxGuests: 90, priceFromCents: 145000, radiusMiles: 30, photos: P('letters-wide', 'booth-cut.png'), facts: { 'Indoor or outdoor': 'Indoor', 'Tables and chairs': 'Chairs for 60', 'Outside food': 'Yes', Alcohol: 'Yes', Parking: 'City garage next door', 'Step-free access': 'Freight elevator', 'Open until': 'Midnight' }, said: [['Priya', 4, 'Gorgeous light in the afternoon. Elevator is slow, so plan extra time for load-in.']] },
  { slug: 'elm-lane-rentals', name: 'Elm Lane Rentals', category: 'rentals', tier: 'premium', zip: '75035', city: 'Frisco', tagline: 'Tables, chairs and setup across Collin County', about: 'Family-run rental yard with its own trucks. We deliver, set up, and pick up the next morning.', priceFromCents: 7500, radiusMiles: 40, photos: P('chair-patio', 'table-cut.png', 'chair-cut.png'), insuranceVerified: true, payoutsReady: false, deliveryFeeCents: 6500, facts: { Setup: 'Included with delivery', 'Smallest order': '$75', 'Pickup counter': 'Mon to Sat, 8 to 5' }, said: [['Chris', 5, 'On time, clean chairs, and they stacked everything themselves.'], ['Lena', 5, 'Ordered 120 chairs on a Tuesday for Saturday. No drama at all.']],
    stock: [['White folding chair', 'Tables and chairs', 250, 'each', 180, 'chair-cut.png', 'Padded seat, resin frame. Works on grass.'], ['Six-foot table', 'Tables and chairs', 1000, 'each', 40, 'table-cut.png', 'Seats six to eight. Folds flat.'], ['Six-foot table, brick-tone top', 'Tables and chairs', 1200, 'each', 16, 'table-brick', 'For displays, cake and gifts.']] },
  { slug: 'bright-letter-co', name: 'Bright Letter Co.', category: 'rentals', tier: 'pro', zip: '75024', city: 'Plano', tagline: 'Four-foot light-up letters and numbers', about: 'Names, ages and dates in warm bulbs. We bring them, plug them in and take them home.', priceFromCents: 7500, radiusMiles: 35, photos: P('numbers', 'letters', 'numbers-blue'), deliveryFeeCents: 5000, facts: { Setup: 'Included', 'Smallest order': 'One number', 'Power needed': 'One outlet per three letters' }, said: [['Andre', 5, 'The big 40 was the photo everyone took home.']],
    stock: [['Light-up number, 4 ft', 'Letters and numbers', 7500, 'per event', 20, 'numbers', 'Any digit. Warm white bulbs, dimmable.'], ['MR & MRS letters', 'Letters and numbers', 35000, 'per event', 1, 'letters', 'The full set, four feet tall.'], ['Light-up number, color bulbs', 'Letters and numbers', 9000, 'per event', 10, 'numbers-blue', 'Pick any color the night of.']] },
  { slug: 'hopscotch-inflatables', name: 'Hopscotch Inflatables', category: 'rentals', tier: 'pro', zip: '75068', city: 'Little Elm', tagline: 'White bounce houses for grown-up photos and kid energy', about: 'Inspected, insured and cleaned between every party. An attendant is available for larger groups.', priceFromCents: 22500, radiusMiles: 30, photos: P('bounce', 'bounce-plain'), insuranceVerified: true, ridesVerified: true, deliveryFeeCents: 4000, offersPickup: false, facts: { Setup: 'Included, allow 45 minutes', 'Smallest order': 'One house', 'Power needed': 'One outlet within 50 ft' }, said: [['Jo', 5, 'Spotless, and the crew staked it down properly.']],
    stock: [['White bounce house, 13 ft', 'Bounce houses', 22500, 'per event', 1, 'bounce', 'Holds eight kids. Needs a 16-foot flat space.'], ['White bounce house with slide', 'Bounce houses', 29500, 'per event', 1, 'bounce-plain', 'Holds ten kids. Needs a 20-foot flat space.']] },
  { slug: 'velvet-row-furniture', name: 'Velvet Row Furniture', category: 'rentals', tier: 'listed', zip: '75078', city: 'Prosper', tagline: 'Thrones, settees and lounge sets', about: 'A seat for the guest of honor, and a few soft places for everyone else. Delivered by two people who wrap every leg.', priceFromCents: 14000, radiusMiles: 30, photos: P('settee'), deliveryFeeCents: 7500, facts: { Setup: 'We place it where you want it' }, said: [['Tasha', 4, 'The throne was the star of the baby shower.']],
    stock: [['Royal throne chair', 'Lounge and thrones', 14000, 'per event', 2, 'settee', 'Tufted white with gold trim.'], ['Velvet settee', 'Lounge and thrones', 16500, 'per event', 1, 'settee', 'Seats two for photos.']] },
  { slug: 'slow-spin-booths', name: 'Slow Spin Booths', category: 'rentals', tier: 'listed', zip: '75070', city: 'McKinney', tagline: '360 photo booths with an attendant', about: 'A slow-motion platform for up to four people, with clips texted to guests before they step off.', priceFromCents: 30000, radiusMiles: 35, photos: P('booth-cut.png'), facts: { Setup: 'Attendant included', 'Power needed': 'One outlet' }, said: [['Ray', 5, 'The line never stopped. Clips arrived in under a minute.']],
    stock: [['360 video booth, 3 hours', 'Photo booths', 30000, 'per event', 2, 'booth-cut.png', 'Attendant, lights and props included.']] },
  { slug: 'golden-hour-photo', name: 'Golden Hour Photo and Film', category: 'photo', tier: 'premium', zip: '75069', city: 'McKinney', tagline: 'Two photographers, one calm timeline', about: 'We build the day around light, not poses. Galleries arrive in three weeks.', priceFromCents: 180000, radiusMiles: 60, photos: P('letters-wide'), facts: { Team: 'Two photographers', 'Photos ready in': '3 weeks', Travel: '60 miles included', Video: 'Yes' }, said: [['Imani', 5, 'They caught my grandmother laughing. That one picture was worth all of it.']] },
  { slug: 'stillwell-photography', name: 'Stillwell Photography', category: 'photo', tier: 'listed', zip: '75035', city: 'Frisco', tagline: 'Birthdays and family events by the hour', about: 'One photographer, two-hour minimum, same-week photos. Great for birthdays, showers and reunions.', priceFromCents: 35000, radiusMiles: 25, photos: P('numbers-blue'), facts: { Team: 'One photographer', 'Photos ready in': '5 days' } },
  { slug: 'fig-and-butter', name: 'Fig and Butter Catering', category: 'food', tier: 'pro', zip: '75034', city: 'Frisco', tagline: 'Grazing tables, brunch and plated dinners', about: 'Seasonal menus cooked on site. Tastings every other Thursday in our Frisco kitchen.', minGuests: 20, maxGuests: 250, priceFromCents: 2800, priceUnit: 'guest', radiusMiles: 35, photos: P('table-brick'), insuranceVerified: true, facts: { 'Smallest party': '20 guests', Servers: 'Included over 50 guests', 'Dietary needs': 'Vegan, halal and gluten-free menus', Tastings: 'Free for two' }, said: [['Sofia', 5, 'The grazing table was gone in an hour. People are still texting me about the figs.']] },
  { slug: 'second-table-barbecue', name: 'Second Table Barbecue', category: 'food', tier: 'listed', zip: '75009', city: 'Celina', tagline: 'Brisket by the pound, smoked overnight', about: 'Drop-off trays or a full serving line with the smoker parked outside. Sides are made the same morning.', minGuests: 30, maxGuests: 300, priceFromCents: 1900, priceUnit: 'guest', radiusMiles: 40, photos: P('table-cut.png'), insuranceVerified: true, facts: { 'Smallest party': '30 guests', Servers: 'Two with a serving line' }, said: [['Marcus', 5, 'Fed 90 cousins and sent everybody home with leftovers.']] },
  { slug: 'two-hands-event-movers', name: 'Two Hands Event Movers', category: 'movers', tier: 'pro', zip: '75056', city: 'The Colony', tagline: 'Load in, set up, tear down, haul away', about: 'Two- to six-person crews with a box truck. We can pick up from several rental shops in one run.', priceFromCents: 24000, radiusMiles: 45, photos: P('chair-cut.png'), insuranceVerified: true, facts: { 'Crew size': '2 to 6', Truck: '16-foot box truck', 'Late-night pickup': 'Until 2 AM', Stairs: 'Yes' }, said: [['Nadia', 5, 'Tear-down at midnight, done by 1. I did not lift a thing.']] },
  { slug: 'juniper-stem-florals', name: 'Juniper Stem Florals', category: 'decor', tier: 'pro', zip: '75093', city: 'Plano', tagline: 'Loose, seasonal flowers and arches', about: 'Bouquets, table flowers and arches, mostly from Texas growers. Delivery and setup are part of every order.', priceFromCents: 60000, radiusMiles: 40, photos: P('garden'), facts: { Delivery: 'Included', Setup: 'Included', 'Order by': '3 weeks ahead' } },
  { slug: 'low-lights-dj', name: 'Low Lights DJ', category: 'music', tier: 'listed', zip: '75013', city: 'Allen', tagline: 'DJ and host, from cumbia to country', about: 'I bring speakers, lights and two microphones, and I read the room. Send me your do-not-play list.', priceFromCents: 65000, radiusMiles: 50, photos: P('letters-wide'), facts: { Brings: 'Speakers, lights, two mics', Host: 'Yes, English and Spanish', 'Setup time': '45 minutes' }, said: [['Elena', 5, 'My abuela and my college friends were on the same dance floor.']] },
  { slug: 'paper-lantern-planning', name: 'Paper Lantern Planning', category: 'planning', tier: 'listed', zip: '75033', city: 'Frisco', tagline: 'Day-of help so you can enjoy your own party', about: 'We take over your vendor list a month out, run the timeline, and stay until the last box is loaded.', priceFromCents: 95000, radiusMiles: 35, photos: P('chair-patio'), facts: { 'Full planning': 'Yes', 'Day-of help': 'From $950', Team: 'Two planners' } },
];
export async function seedDemo(db: DB) {
  const [has] = await db.select({ id: s.businesses.id }).from(s.businesses).where(eq(s.businesses.isSample, true)).limit(1);
  if (has) { // A site first filled by an earlier version gets the newer sample photos.
    const mine = sql`(select id from businesses where is_sample)`;
    for (const n of ['chair', 'table', 'booth']) {
      await db.execute(sql`update items set photo = ${`/demo/${n}-cut.png`} where photo = ${`/demo/${n}.jpg`} and business_id in ${mine}`);
      await db.execute(sql`update businesses set photos = replace(photos::text, ${`/demo/${n}.jpg`}, ${`/demo/${n}-cut.png`})::jsonb where is_sample and photos::text like ${`%/demo/${n}.jpg%`}`);
    }
    return;
  }
  for (const { said = [], stock = [], ...b } of BUSINESSES) {
    const [row] = await db.insert(s.businesses).values({ ...b, phone: '', isSample: true, status: 'live', approvedAt: new Date().toISOString() }).returning();
    if (stock.length) await db.insert(s.items).values(stock.map(([name, category, priceCents, unit, quantity, photo, description]) => ({ businessId: row.id, name, category, priceCents, unit, quantity, description, photo: `/demo/${photo.includes(".") ? photo : `${photo}.jpg`}` })));
    if (said.length) await db.insert(s.reviews).values(said.map(([author, rating, body]) => ({ businessId: row.id, author, rating, body })));
  }
}
/** Keeps a few sample runs open for drivers to try, always on the coming weekend. */
const RUNS: [slug: string, item: string, quantity: number, zip: string, day: number, from: string, to: string, leg: Leg, vehicle: Vehicle, crew: number, note: string][] = [
  ['elm-lane-rentals', 'White folding chair', 60, '75034', 0, '08:42', '23:00', 'out', 'van', 1, 'Back gate, off the service road. Set in rows of ten.'],
  ['bright-letter-co', 'MR & MRS letters', 1, '75070', 0, '14:30', '22:30', 'out', 'car', 1, 'Front lawn, by the oak. Two outlets on the porch.'],
  ['hopscotch-inflatables', 'White bounce house, 13 ft', 1, '75078', 1, '10:15', '16:00', 'out', 'truck', 2, 'Side gate is 5 feet wide. Stake it on the flat part.'],
  ['elm-lane-rentals', 'Six-foot table', 12, '75093', 1, '11:00', '18:30', 'back', 'van', 1, 'Tables will be folded by the garage.'],
];
export async function seedRuns(db: DB) {
  const [n] = await db.select({ n: sql<number>`count(*)::int` }).from(s.runs).innerJoin(s.bookings, eq(s.bookings.id, s.runs.bookingId)).innerJoin(s.businesses, eq(s.businesses.id, s.bookings.businessId)).where(and(eq(s.runs.status, 'open'), eq(s.businesses.isSample, true), gt(s.runs.arriveAt, sql`now()`)));
  if (n.n > 1) return;
  const today = todayCentral(), dow = new Date(today + 'T12:00:00Z').getUTCDay(), saturday = addDays(today, ((6 - dow + 7) % 7) + (dow >= 5 ? 7 : 0));
  await db.transaction(async (tx) => {
    for (const [slug, name, quantity, zip, day, from, to, leg, vehicle, crew, note] of RUNS) {
      const [x] = await tx.select({ b: s.businesses, i: s.items }).from(s.items).innerJoin(s.businesses, eq(s.businesses.id, s.items.businessId)).where(and(eq(s.businesses.slug, slug), eq(s.items.name, name)));
      if (!x) continue;
      const date = addDays(saturday, day), startAt = centralToUtc(date, from).toISOString(), endAt = centralToUtc(date, to).toISOString(), itemsCents = quantity * x.i.priceCents, deliveryCents = x.b.deliveryFeeCents, taxCents = tax(itemsCents + deliveryCents), m = miles(x.b.zip, zip) ?? 0;
      const [o] = await tx.insert(s.orders).values({ status: 'paid', itemsCents, printCents: 0, deliveryCents, taxCents, totalCents: itemsCents + deliveryCents + taxCents, address: '100 Sample Street', zip, phone: '', isTest: true, expiresAt: startAt, paidAt: new Date().toISOString() }).returning();
      const [b] = await tx.insert(s.bookings).values({ orderId: o.id, businessId: x.b.id, how: 'delivery', startAt, endAt, status: leg === 'out' ? 'accepted' : 'out', itemsCents, deliveryCents, taxCents, ...split({ tier: x.b.tier, itemsCents, deliveryCents, taxCents, shareOfFixed: 30 }) }).returning();
      await tx.insert(s.bookingLines).values({ bookingId: b.id, itemId: x.i.id, name, quantity, unitCents: x.i.priceCents });
      const t = leg === 'out' ? startAt : endAt;
      await tx.insert(s.runs).values({ bookingId: b.id, leg, payCents: suggestPay(m, vehicle, crew), vehicle, crew, note, miles: m, arriveAt: t, etaAt: t });
    }
  });
}
/** Takes the samples out before launch. Orders placed against them go too. */
export async function removeDemo(db: DB) {
  await db.transaction(async (tx) => {
    const mine = sql`(select id from businesses where is_sample)`;
    await tx.execute(sql`delete from orders where id in (select order_id from bookings where business_id in ${mine})`);
    await tx.execute(sql`delete from businesses where is_sample`);
  });
}
