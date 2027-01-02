# Venue 44

Event spaces, rentals, vendors, delivery drivers and printing for Frisco and North Texas. One app with three sides: customers, vendors and drivers. One codebase makes the website, the iPhone app and the Android app.

## Put the website online (Hostinger)

Choose **Web app**, then **Import Git repository**, and pick `Ghearz/venue44`.

| Setting | Value |
| --- | --- |
| Framework | Express (or Other) |
| Branch | `main` |
| Node version | 22.x |
| Package manager | npm |
| Build command | `npm run build` |
| Output directory | `dist` |
| Entry file | `dist/server/index.js` |
| Start command, if asked | `npm start` |

Environment variables to start with:

| Name | Value |
| --- | --- |
| `DATABASE_URL` | Supabase > Connect > **Session pooler** > URI, with your database password in place of `[YOUR-PASSWORD]`, brackets included. A password of letters and numbers is safest |
| `APP_URL` | `https://venue44.com` |
| `DEMO_MODE` | `1` while you look around |
| `ADMIN_EMAILS` | The email of whoever runs Venue 44 |

Tables are created on the first start. `https://venue44.com/api/health` answers `{"ok":true}` when the database is connected. If it can't connect, the site shows a page that says what to fix, and the runtime log says the same.

**Demo mode** shows sample businesses, takes orders without charging, hides the site from search engines, and shows sign-in codes on screen so you can try it before email is set up. Staff codes are never shown on screen: they need email. Anyone can sign in as anyone in demo mode, so don't put real customers in it.

## Before real customers

1. **Email.** With Microsoft 365: register an app in Entra with the Graph application permission `Mail.Send`, limit it to the sending mailbox (Exchange RBAC for Applications), and set `MS_TENANT_ID`, `MS_CLIENT_ID`, `MS_CLIENT_SECRET` and `MAIL_FROM`. Or make a mailbox in Hostinger and fill in the `SMTP_` names from `.env.example`.
2. **Stripe.** Turn on Connect. Create a restricted key that can write Checkout Sessions, Prices, Products, Subscriptions, Customer portal, Refunds, Transfers, Connected accounts and Account links, and read PaymentIntents. Add a webhook to `https://venue44.com/api/webhooks/stripe` with these events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `charge.dispute.created`. Set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`. Customers can pay only once `CHECKOUT_OPEN=1` is also set. Until then shops and drivers can connect their banks, and carts, print and paid plans stay on "Ask us for a quote". Plan prices are created in Stripe the first time someone subscribes. Try everything in a Stripe sandbox first.
3. **Print prices.** Sign in as staff, open `/admin`, and set each price from your 4over cost. Products are off until you switch them on. Orders wait in the staff page for someone to place with 4over.
4. **Samples.** Turn `DEMO_MODE` off and set `REMOVE_SAMPLES=1` for one start.
5. **Checks by a person.** "Plan with us" event requests (from `/start`, no account needed), Flagged sign-ups, insurance certificates, bounce house papers, driver licenses and insurance, reports and print jobs all wait in `/admin`.
6. **Lawyer and accountant.** The terms and privacy pages are drafts. Ask the lawyer how drivers should be classed and insured: the app assumes they are independent people or companies. Sales tax is added at 8.25% to rentals, delivery and printing: have an accountant confirm that, and who files it.

## Phone apps

`app.json` and `eas.json` are ready for Expo's build service. See [docs/app-stores.md](docs/app-stores.md).

## Work on it

```
npm install
cp .env.example .env   # point DATABASE_URL at a local Postgres
npm run dev            # app on 8081, API on 3000
npm test
npm run typecheck
```

- `src/app` screens, `src/ui` shared pieces, `src/brand/theme.ts` colors and fonts
- `src/shared` rules that the app and server both use: categories, plans, fees, fit checks
- `server` the API, payments, jobs and search-engine pages
- After changing `server/schema.ts`, run `npm run db:generate`

The moving sequin background is switched off (`GLIMMER` in `src/brand/theme.ts`). Its code is `src/ui/shimmer.web.tsx` on the web and three stills of the same cloth that fade into each other in the phone apps (`src/ui/shimmer.tsx`). `node scripts/shimmer.mjs assets/look` redraws the stills.

The title font is Smooch Sans (free for websites), standing in for Milleniapolis: only a demo copy of Milleniapolis exists, and it may not be used commercially. Buy a web licence from its maker, ikiiko, before swapping it in. Swap it in `src/brand/theme.ts` and `src/app/_layout.tsx`.
