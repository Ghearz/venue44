// Everything the app and the server must agree on: categories, event types, checklists and membership tiers.

export const CATEGORIES = [
  { id: 'spaces', label: 'Event spaces', who: 'Halls, lofts, gardens, restaurants' },
  { id: 'rentals', label: 'Rentals', who: 'Tables, tents, bounce houses, photo booths' },
  { id: 'movers', label: 'Movers and setup', who: 'Pickup, drop-off, setup and cleanup crews' },
  { id: 'food', label: 'Food and drink', who: 'Caterers, bakers, bartenders, food trucks' },
  { id: 'photo', label: 'Photo and video', who: 'Photographers, videographers, editors' },
  { id: 'music', label: 'Music and hosts', who: 'DJs, bands, hosts, performers' },
  { id: 'decor', label: 'Flowers and decor', who: 'Florists, balloon artists, decorators' },
  { id: 'planning', label: 'Planners and staff', who: 'Planners, day-of help, servers, security' },
  { id: 'beauty', label: 'Beauty and attire', who: 'Hair, makeup, tailors, formalwear' },
] as const;
export type CategoryId = (typeof CATEGORIES)[number]['id'];
export const categoryIds = CATEGORIES.map((c) => c.id) as [CategoryId, ...CategoryId[]];
export const categoryLabel = (id: string) => CATEGORIES.find((c) => c.id === id)?.label ?? id;

/** Extra questions each kind of business answers on its profile. */
export const PROFILE_FACTS: Record<CategoryId, string[]> = {
  spaces: ['Indoor or outdoor', 'Tables and chairs', 'Outside food', 'Alcohol', 'Parking', 'Step-free access', 'Open until'],
  rentals: ['Setup', 'Smallest order', 'Pickup counter', 'Power needed'],
  movers: ['Crew size', 'Truck', 'Late-night pickup', 'Stairs'],
  food: ['Smallest party', 'Servers', 'Dietary needs', 'Tastings'],
  photo: ['Team', 'Photos ready in', 'Travel', 'Video'],
  music: ['Brings', 'Host', 'Setup time', 'Requests'],
  decor: ['Delivery', 'Setup', 'Order by', 'Themes'],
  planning: ['Full planning', 'Day-of help', 'Team', 'Background checks'],
  beauty: ['Travels to you', 'Trial session', 'Team', 'Group bookings'],
};

export const ITEM_CATEGORIES = ['Tables and chairs', 'Tents', 'Linens and tableware', 'Letters and numbers', 'Bounce houses', 'Photo booths', 'Lounge and thrones', 'Sound and lighting', 'Arches and backdrops', 'Games'] as const;
/** Texas treats these as amusement rides: no booking until a person has checked the paperwork. */
export const RIDE_CATEGORIES: string[] = ['Bounce houses'];
/** Categories where insurance must be checked before the profile goes live. */
export const INSURED_CATEGORIES: string[] = ['food'];

export type TierId = 'listed' | 'pro' | 'premium';
export const TIERS: Record<TierId, { id: TierId; name: string; monthly: number; feeRate: number; items: number; leads: number; photos: number; categories: number; rank: number; points: string[] }> = {
  listed: { id: 'listed', name: 'Listed', monthly: 0, feeRate: 0.15, items: 10, leads: 3, photos: 5, categories: 1, rank: 0,
    points: ['15% of each paid booking', '3 quote requests a month', '10 rental items', '5 photos, 1 category'] },
  pro: { id: 'pro', name: 'Pro', monthly: 3900, feeRate: 0.08, items: 100, leads: Infinity, photos: 30, categories: 5, rank: 1,
    points: ['8% of each paid booking', 'Every matching quote request', '100 rental items', '30 photos, 5 categories', 'Shown above Listed'] },
  premium: { id: 'premium', name: 'Premium', monthly: 14900, feeRate: 0, items: Infinity, leads: Infinity, photos: 100, categories: 9, rank: 2,
    points: ['0% of each paid booking, you cover card costs', 'Quote requests one hour early', 'Unlimited rental items', '100 photos, every category', 'Top of search, marked Featured'] },
};
export const tierIds = ['listed', 'pro', 'premium'] as const;

export type ChecklistKind = 'quote' | 'rent' | 'print' | 'task';
export type Template = { key: string; label: string; kind: ChecklistKind; target: string; weeks: number };
const t = (key: string, label: string, kind: ChecklistKind, target: string, weeks: number): Template => ({ key, label, kind, target, weeks });

const base = (food: string): Template[] => [
  t('space', 'Find the space', 'quote', 'spaces', 10),
  t('food', food, 'quote', 'food', 8),
  t('photo', 'Book a photographer', 'quote', 'photo', 8),
  t('tables', 'Rent tables', 'rent', 'Tables and chairs', 4),
  t('chairs', 'Rent chairs', 'rent', 'Tables and chairs', 4),
];
const end: Template[] = [
  t('crew', 'Setup and haul-away crew', 'quote', 'movers', 3),
  t('insurance', 'Look into event insurance', 'task', 'insurance', 3),
  t('count', 'Confirm the final guest count', 'task', '', 1),
];

export const EVENT_TYPES = [
  { id: 'wedding', label: 'Wedding', photo: 'garden', guests: 100, list: [...base('Book the caterer'), t('planner', 'Hire a planner or day-of help', 'quote', 'planning', 12), t('flowers', 'Order flowers', 'quote', 'decor', 8), t('music', 'Book a DJ or band', 'quote', 'music', 8), t('hair', 'Hair and makeup', 'quote', 'beauty', 8), t('feature', 'Light-up letters', 'rent', 'Letters and numbers', 5), t('invite', 'Print invitations', 'print', 'invitations', 9), t('sign', 'Print the welcome sign', 'print', 'welcome-signs', 3), ...end] },
  { id: 'birthday', label: 'Birthday', photo: 'numbers', guests: 40, list: [...base('Order food and cake'), t('feature', 'Light-up numbers', 'rent', 'Letters and numbers', 4), t('music', 'Book music', 'quote', 'music', 5), t('fun', 'Photo booth', 'rent', 'Photo booths', 4), t('invite', 'Print invitations', 'print', 'invitations', 6), t('sign', 'Print a banner', 'print', 'banners', 3), ...end] },
  { id: 'kids', label: 'Kids party', photo: 'bounce', guests: 25, list: [...base('Order food and cake'), t('fun', 'Bounce house', 'rent', 'Bounce houses', 4), t('host', 'Book a performer', 'quote', 'music', 5), t('decor', 'Balloons and decor', 'quote', 'decor', 4), t('invite', 'Print invitations', 'print', 'invitations', 5), t('favor', 'Print favor stickers', 'print', 'stickers', 3), ...end] },
  { id: 'baby', label: 'Baby shower', photo: 'settee', guests: 35, list: [...base('Book brunch or a grazing table'), t('feature', 'A seat for the guest of honor', 'rent', 'Lounge and thrones', 4), t('decor', 'Balloons and decor', 'quote', 'decor', 5), t('invite', 'Print invitations', 'print', 'invitations', 6), t('sign', 'Print the welcome sign', 'print', 'welcome-signs', 3), t('favor', 'Print favor stickers', 'print', 'stickers', 3), ...end] },
  { id: 'reunion', label: 'Family reunion', photo: 'chair-patio', guests: 80, list: [...base('Book the barbecue'), t('tent', 'Rent a tent', 'rent', 'Tents', 5), t('fun', 'Bounce house', 'rent', 'Bounce houses', 4), t('music', 'Book music', 'quote', 'music', 5), t('sign', 'Print a banner', 'print', 'banners', 3), t('favor', 'Print table cards', 'print', 'table-cards', 3), ...end] },
  { id: 'holiday', label: 'Holiday party', photo: 'letters', guests: 60, list: [...base('Book the caterer'), t('music', 'Book a DJ or band', 'quote', 'music', 7), t('decor', 'Decor and lighting', 'quote', 'decor', 6), t('fun', 'Photo booth', 'rent', 'Photo booths', 4), t('invite', 'Print invitations', 'print', 'invitations', 6), t('back', 'Print a photo backdrop', 'print', 'backdrops', 3), ...end] },
  { id: 'other', label: 'Something else', photo: 'numbers-blue', guests: 50, list: [...base('Book the food'), t('music', 'Book music', 'quote', 'music', 5), t('sign', 'Print a banner', 'print', 'banners', 3), ...end] },
];
export const eventTypeIds = EVENT_TYPES.map((e) => e.id) as [string, ...string[]];
export const eventType = (id: string) => EVENT_TYPES.find((e) => e.id === id) ?? EVENT_TYPES[EVENT_TYPES.length - 1];

export const PRINT_SECTIONS = ['Invitations and cards', 'Signs and banners', 'Labels and stickers', 'Table and favors', 'For your business'] as const;
export const DESIGN_FEE = 7500;
export const PRINT_SHIPPING = 1200;
/** Frisco's combined state and local rate, which is also the Texas maximum. */
export const TAX_RATE = 0.0825;
export const LAUNCH_ZIP = '75034';
/** Miles from Frisco that count as open for sign-ups. Widen this as the launch grows through DFW and North Texas. */
export const LAUNCH_RADIUS = 35;
