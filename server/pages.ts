import { and, asc, eq, notInArray, or } from 'drizzle-orm';
import { Hono } from 'hono';
import { CATEGORIES, categoryLabel, RIDE_CATEGORIES } from '../src/shared/catalog';
import { money } from '../src/shared/rules';
import type { DB } from './deps';
import * as s from './schema';

const esc = (x: string) => x.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
type Page = { title: string; text: string; image?: string; body?: string; data?: object; index?: boolean; status?: 200 | 404 };

/** The app draws itself in the browser. This adds the title, preview and text that search engines and link previews read first. */
export function pages(db: DB, shell: string, url: string, demo: boolean) {
  const app = new Hono();
  const render = (path: string, p: Page) => {
    const noindex = demo || p.index === false || p.status === 404;
    const abs = (x: string) => (x.startsWith('/') ? url + x : x);
    const head = `<title>${esc(p.title)}</title><meta name="description" content="${esc(p.text.slice(0, 200))}"><link rel="manifest" href="/site.webmanifest"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><meta name="theme-color" content="#202940"><link rel="canonical" href="${esc(url + path)}">${noindex ? '<meta name="robots" content="noindex">' : ''}<meta property="og:title" content="${esc(p.title)}"><meta property="og:description" content="${esc(p.text.slice(0, 200))}"><meta property="og:type" content="website"><meta property="og:url" content="${esc(url + path)}"><meta property="og:image" content="${esc(abs(p.image || '/og.jpg'))}"><meta name="twitter:card" content="summary_large_image">${p.data ? `<script type="application/ld+json">${JSON.stringify(p.data).replace(/</g, '\\u003c')}</script>` : ''}`;
    return shell.replace(/<title>[\s\S]*?<\/title>/, () => head).replace('<div id="root"></div>', () => `<div id="root">${p.body ? `<main class="seo"><h1>${esc(p.title)}</h1>${p.body}</main>` : ''}</div>`);
  };
  const list = (rows: { slug: string; name: string; tagline: string }[]) => `<ul>${rows.map((b) => `<li><a href="/b/${esc(b.slug)}">${esc(b.name)}</a> ${esc(b.tagline)}</li>`).join('')}</ul>`;
  const live = (category?: string) => db.select({ slug: s.businesses.slug, name: s.businesses.name, tagline: s.businesses.tagline }).from(s.businesses).where(and(eq(s.businesses.status, 'live'), category ? eq(s.businesses.category, category) : undefined)).orderBy(asc(s.businesses.name)).limit(200);

  app.get('/robots.txt', (c) => c.text(demo ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nDisallow: /api/\nSitemap: ${url}/sitemap.xml\n`));
  app.get('/sitemap.xml', async (c) => {
    // Only categories that have at least one live shop: an empty category page is a dead end for search engines.
    const shops = await db.select({ slug: s.businesses.slug, category: s.businesses.category }).from(s.businesses).where(eq(s.businesses.status, 'live')).orderBy(asc(s.businesses.name)).limit(200);
    const used = new Set(shops.map((b) => b.category));
    const paths = ['/', '/find', '/rentals', '/print', '/business', '/driver', ...CATEGORIES.filter((x) => used.has(x.id)).map((x) => `/find?category=${x.id}`), ...shops.map((b) => `/b/${b.slug}`)];
    return c.body(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map((p) => `<url><loc>${esc(url + p)}</loc></url>`).join('')}</urlset>`, 200, { 'content-type': 'application/xml' });
  });
  app.get('*', async (c) => {
    const path = c.req.path.replace(/(.)\/$/, '$1');
    let page: Page = { title: 'Venue 44', text: 'Plan, book and print everything for your event in Frisco and North Texas.', index: false };
    const slug = path.match(/^\/b\/([a-z0-9-]+)$/)?.[1], item = path.match(/^\/rentals\/([0-9a-f-]{36})$/)?.[1];
    if (/\.[a-z0-9]{2,5}$/i.test(path)) return c.text('Not found', 404);
    if (path === '/') page = { title: 'Venue 44: event spaces, rentals and vendors in Frisco, TX', text: 'Find an event space, rent tables and bounce houses, compare caterers and photographers, and print the invitations. All in one place for Frisco and North Texas.', body: `<p>Everything your event needs, from Frisco out.</p>${CATEGORIES.map((x) => `<a href="/find?category=${x.id}">${x.label}</a> `).join('')}${list(await live())}`, data: { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Venue 44', url } };
    else if (path === '/find') { const cat = CATEGORIES.find((x) => x.id === c.req.query('category')); page = { title: cat ? `${cat.label} in Frisco and North Texas | Venue 44` : 'Find event businesses in Frisco and North Texas | Venue 44', text: cat ? `${cat.who}. Compare prices and reviews, and ask up to four at once.` : 'Event spaces, rentals, caterers, photographers, DJs, florists and planners near Frisco.', body: list(await live(cat?.id)) }; }
    else if (path === '/rentals') {
      const rows = await db.select({ id: s.items.id, name: s.items.name, cents: s.items.priceCents }).from(s.items).innerJoin(s.businesses, eq(s.businesses.id, s.items.businessId)).where(and(eq(s.items.active, true), eq(s.businesses.status, 'live'), or(notInArray(s.items.category, RIDE_CATEGORIES), eq(s.businesses.ridesVerified, true)))).limit(200);
      page = { title: 'Party rentals in Frisco, TX | Venue 44', text: 'Tables, chairs, tents, bounce houses, light-up letters and photo booths from local businesses. Pick your dates and book online.', body: `<ul>${rows.map((i) => `<li><a href="/rentals/${i.id}">${esc(i.name)}</a> ${money(i.cents)}</li>`).join('')}</ul>` };
    } else if (path === '/print') page = { title: 'Event printing: invitations, banners and signs | Venue 44', text: 'Invitations, welcome signs, banners, menus and favor stickers. Upload a design or have Wild Monkey make one.' };
    else if (path === '/business') page = { title: 'List your event business | Venue 44', text: 'Get found by people planning events in Frisco and North Texas. Free to list, with paid plans that lower or remove the booking fee.' };
    else if (path === '/driver') page = { title: 'Drive for event shops in Frisco, TX | Venue 44', text: 'Move chairs, tents and tables between event shops and parties. See the pay, the load and the times before you take a run. For independent drivers and moving companies.' };
    else if (path.startsWith('/legal/')) page = { title: path.endsWith('privacy') ? 'Privacy | Venue 44' : 'Terms | Venue 44', text: 'How Venue 44 works and what we do with your information.', index: true };
    else if (slug) {
      const [b] = await db.select().from(s.businesses).where(and(eq(s.businesses.slug, slug), eq(s.businesses.status, 'live')));
      if (!b) page = { title: 'Business not found | Venue 44', text: 'This business is not listed right now.', status: 404 };
      else {
        const said = await db.select().from(s.reviews).where(and(eq(s.reviews.businessId, b.id), eq(s.reviews.hidden, false))).limit(20);
        const avg = said.length ? said.reduce((a, r) => a + r.rating, 0) / said.length : 0;
        page = { title: `${b.name}, ${categoryLabel(b.category).toLowerCase()} in ${b.city} | Venue 44`, text: b.tagline || b.about, image: b.photos[0], index: !b.isSample, body: `<p>${esc(b.about)}</p>${said.map((r) => `<blockquote>${esc(r.body)}</blockquote>`).join('')}`, data: { '@context': 'https://schema.org', '@type': 'LocalBusiness', name: b.name, description: b.about, url: `${url}/b/${b.slug}`, ...(b.photos[0] ? { image: url + b.photos[0] } : {}), address: { '@type': 'PostalAddress', addressLocality: b.city, addressRegion: 'TX', postalCode: b.zip, addressCountry: 'US' }, ...(said.length ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: avg.toFixed(1), reviewCount: said.length } } : {}) } };
      }
    } else if (item) {
      const [r] = await db.select({ i: s.items, b: s.businesses }).from(s.items).innerJoin(s.businesses, eq(s.businesses.id, s.items.businessId)).where(and(eq(s.items.id, item), eq(s.items.active, true), eq(s.businesses.status, 'live')));
      page = r ? { title: `${r.i.name} rental in ${r.b.city}, TX | Venue 44`, text: `${r.i.description} ${money(r.i.priceCents)} ${r.i.unit} from ${r.b.name}.`, image: r.i.photo, index: !r.b.isSample } : { title: 'Rental not found | Venue 44', text: 'This item is not listed right now.', status: 404 };
    }
    return c.html(render(path, page), page.status ?? 200, { 'cache-control': 'no-cache' });
  });
  return app;
}
