# Putting Venue 44 in the app stores

You need an Apple Developer account ($99 a year), a Google Play developer account ($25 once), and a free Expo account. Use a company account with a D-U-N-S number so the store shows the business name.

The website must be live at venue44.com first, because the apps use its API.

```
npx eas-cli login
npx eas-cli init
npx eas-cli build --platform all --profile preview      # try it on your own phones
npx eas-cli build --platform all --profile production
npx eas-cli submit --platform ios
npx eas-cli submit --platform android
```

## What the stores ask for

- **Identifiers:** `com.venue44.app` on both. They can't change after the first upload.
- **Privacy policy:** `https://venue44.com/legal/privacy`
- **Account deletion:** in the app under Account, and on the web at `https://venue44.com/account`
- **Reviewer sign-in:** set `REVIEW_EMAIL` and `REVIEW_CODE` (six digits) on the server and give both to the reviewer. Remove them afterwards.
- **User content:** people can report listings, reviews and messages, and block each other. Someone has to answer reports within 24 hours.
- **Payments:** rentals and printing are real-world goods, so they use Stripe, not in-app purchase. Business memberships are sold on the website only, and the app does not link to them.
- **Data collected:** email, name, phone, address, photos, messages and purchases. All linked to the person, none used for tracking.
- **Category:** Lifestyle. **Age rating:** 4+ (Apple), Everyone (Google). Answer yes to user-generated content.
- **Screenshots:** 6.9-inch iPhone and 13-inch iPad for Apple; phone and one tablet size for Google. Turn demo mode off first so sample listings aren't in them.

## To finish once the Apple account exists

Links from venue44.com open in the app only after `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` are published with your Apple team ID and Google signing key.
