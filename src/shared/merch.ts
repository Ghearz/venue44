// Merch the host designs in Printful's own designer. Printful prints and ships it; Venue 44 sets the price.

/** Printful catalog ids, checked against api.printful.com/products on Jan 2 2027. `from` is Printful's lowest base cost then, for staff pricing. */
export const MERCH: { slug: string; name: string; blurb: string; printfulId: number; technique: string; priceCents: number; from: number }[] = [
  { slug: 'tee', name: 'T-shirt', blurb: 'Bella + Canvas 3001. Soft, light cotton in dozens of colors.', printfulId: 71, technique: 'DTG', priceCents: 2800, from: 1150 },
  { slug: 'crewneck', name: 'Crewneck sweatshirt', blurb: 'Gildan 18000. Warm, classic, easy to wear.', printfulId: 145, technique: 'DTG', priceCents: 4200, from: 1917 },
  { slug: 'hoodie', name: 'Hoodie', blurb: 'Gildan 18500 heavy blend, with a front pocket.', printfulId: 146, technique: 'DTG', priceCents: 5200, from: 2263 },
  { slug: 'hat', name: 'Embroidered dad hat', blurb: 'Yupoong 6245CM, stitched on the front.', printfulId: 206, technique: 'EMBROIDERY', priceCents: 3400, from: 1494 },
  { slug: 'tote', name: 'Tote bag', blurb: 'Econscious organic cotton, printed on the front.', printfulId: 367, technique: 'DTG', priceCents: 3000, from: 1425 },
  { slug: 'mug', name: 'Mug', blurb: 'White glossy, 11 or 15 oz, safe in the dishwasher.', printfulId: 19, technique: 'SUBLIMATION', priceCents: 1800, from: 607 },
  { slug: 'stickers', name: 'Stickers', blurb: 'Kiss-cut vinyl stickers, from 3 inches.', printfulId: 358, technique: 'DIGITAL', priceCents: 600, from: 234 },
];
/** Printful's own limit for one line of an order. */
export const MERCH_MAX_LINE = 1000;
/** Printful makes most items in 2 to 5 working days, then ships. This leaves room for a proof and a slow week. */
export const MERCH_LEAD_DAYS = 14;
export const MERCH_STATUS: Record<string, string> = { designing: 'Designing', requested: 'Waiting for our quote', sent: 'With Printful, waiting for staff to confirm', cancelled: 'Cancelled' };
export const printfulRef = (designId: string) => `v44-${designId}`;
/** Printful order ids from outside can be 32 characters at most. */
export const printfulOrderRef = (designId: string) => designId.replace(/-/g, '');
const SIZES = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL'];
/** Shirt sizes smallest first; anything else (11 oz, 3″×3″) keeps Printful's order. */
export const bySize = (a: string, b: string) => { const x = SIZES.indexOf(a), y = SIZES.indexOf(b); return x < 0 || y < 0 ? 0 : x - y; };
