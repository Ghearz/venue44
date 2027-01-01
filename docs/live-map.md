# Live driver map

During a run, the driver can share where their phone is. The shop and the host watch the driver on a map.

## Who sees what

| Person | Sees | When |
| --- | --- | --- |
| Driver | Both stops, their own dot, a Pause button | While the run is theirs |
| Shop | Both stops, the driver's dot, the last 30 minutes of trail | The whole run |
| Host | Their own stop, the shop's part of town (not its street), the driver's dot only | Delivery: once the load is on the way. Pickup: once the driver is on the way to them. |

Nobody else can open a trip's map. Staff can't see it either.

## Rules (in `src/shared/live.ts`)

- The driver has to say yes first. It's asked once, on their first active run, with a plain list of what is shared. They can pause any run, or turn it off for all runs.
- Sharing opens 90 minutes before the first stop and stops on its own when the run is finished, given up, called off, or the driver is suspended.
- Positions are deleted the moment a run ends or is paused. A sweep on the jobs timer also deletes anything older than 12 hours.
- The phone sends at most one position every 10 seconds. A fix less accurate than 1.5 km is dropped. The server sets the time, not the phone.
- The privacy page says all of this. It no longer says "we do not track your location".

## Website vs phone apps

A web page can't share while the phone is locked or while another app is open. iPhone Safari stops it, and Android Chrome does much the same once the tab is in the background. So the website keeps the screen awake (the Wake Lock API) and tells the driver to leave the page open. The shop and the host see "last seen 4 minutes ago" when it drops out.

Reliable tracking with the screen locked needs the phone apps (`app.json`/`eas.json` are already set up for Expo builds). The apps share while open today, through `expo-location`. To share with the screen locked, add:

1. `expo-task-manager` and a background location task (`Location.startLocationUpdatesAsync`) that posts to `/api/driver/runs/:id/position`.
2. iOS: the `location` background mode and an "Always" permission text. Android: `ACCESS_BACKGROUND_LOCATION` and a location foreground service with a visible notification.
3. Expect closer App Store and Play review for background location, and test on real phones. Some reports say iOS cuts background updates after a few minutes when it isn't set up exactly right.

## Map and lookups: what it uses, what it costs

| Part | Uses now | Cost | Account |
| --- | --- | --- | --- |
| Map tiles | OpenFreeMap (OpenStreetMap data, dark style) through MapLibre GL | Free, no stated limits, no uptime promise | None |
| Address to map point | Off by default. `GEOCODER=census` uses the US Census Bureau lookup, then caches it in `places` | Free | None |
| Without a lookup | Each stop sits at the middle of its ZIP code, and the map says so | | |
| Route line | A dashed straight line between stops. The distance reads "as the crow flies" | | |
| Turn-by-turn | The Directions button opens Apple Maps or Google Maps | Free | None |

If Venue 44 outgrows these, here are the options (list prices, check before signing up):

- **Stadia Maps:** tiles, address lookup and routing together. The free tier is for non-commercial use only. Starter is $20 a month.
- **Mapbox:** 50,000 web map loads and 100,000 directions requests free each month, then about $5 per 1,000 map loads.
- **Google Maps Platform:** 10,000 free per product each month (Dynamic Maps, Compute Routes), then $5 per 1,000 for routes.
- **MapTiler:** its free plan is non-commercial, and its routing is still in beta.

Nothing here needs a sign-up or a card today.

## Files

- `server/live.ts`: the sharing API, who may see it, forgetting, and the address lookup
- `src/shared/live.ts`: the rules, shared by the app and the server
- `src/lib/share.web.ts` / `share.ts`: sending the position (website / phone apps)
- `src/ui/livemap.web.tsx`: the MapLibre map. `livemap.tsx` is the phone-app drawing until a native map is added
- `src/ui/live.tsx`, `src/ui/driveshare.tsx`: the panel under the map, the driver's opt-in and Pause
- `scripts/build.mjs` copies MapLibre's worker to `dist/web/maplibre-worker.mjs`
