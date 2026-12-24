# Vertex Connect — the phone app (Android and iOS)

The same account as the website, on the phone, and what it does natively. A
few pages for the desk open the website inside the app, already signed in:
integrations, single sign-on, shared files, custom roles, importing a file.

**Native screens**

- **Sign in, sign up, forgotten password** — email and password, then the
  six-digit code when two-step verification is on; a new account for oneself
  or a company. The session is kept in the phone's secure storage
  (`expo-secure-store`).
- **Home** — the person's own card, the four things done most, who to talk to
  today (most interested first), tasks due, goals, and how the week went.
- **Leads** — each with a number for how interested they look and the last
  thing they did (`GET /leads/interest`; the rule is
  `apps/api/src/leads/interest.ts`); search, filters, and tools: duplicates,
  notes, companies, a report, occasions. A lead's page has a message ready to
  send, their meeting request to answer, stage, reminders, the workspace's own
  fields, and the whole story.
- **Share** — the middle button: one's own QR code, or linking an NFC card,
  saying every step (hold it, read, linking, setting up, done, or what went
  wrong). The same request as the website (`POST /nfc/tags/link`): linked
  first, written second, so a refused chip keeps what it carries.
- **Paper card** — photographed, and read by the website's own reader on a page
  kept out of sight (`/preview/reader`): its QR code, the server when it can,
  else the phone.
- **Stats** — any number large with its days, what was tapped, where people
  came from; and each card, chip and person in full.
- **My card** — how complete it is, the next thing worth adding, other cards.
- **Account, team, workspace, NFC chips, plan, help, invitations,
  notifications** — the website's pages, each a screen. A plan is shown but
  not sold: the stores do not allow it outside their own payments.
- **Card editor** — everything the website's Studio has, laid out as it is
  there on a phone: *My details* (photo, name, About, second language, apps
  and links with paste, the work sections of each trade, payment links,
  meeting hours) and *Card look* (ready designs, the company's identity from
  its logo, colours and fonts, every detail), with the card in sight, undo,
  and settings (address, published, versions for different people, moving,
  deleting). A new card starts in the three guided steps.
- **Email signature** — made from the card, copied with its looks.

**One set of rules and words.** What a card can hold, how it looks, and what
each thing is called come from the website's own files: `node
scripts/sync-web.mjs` copies them into `src/web` and `src/locales/web`, and a
test fails while the two differ. Never edit the copies. The card itself, each
look to pick from and each section as it will show are drawn by the website
inside the app's screens (`/preview/<id>`, `/looks`, `/work`;
`src/components/SitePart.tsx`, `apps/web/lib/app-bridge.ts`), so they are what
visitors get.

**The look:** white cards on a grey page, one blue that opens the main screens,
Readex Pro, a bar floating over the page (`src/lib/theme.ts`,
`src/components/{ui,hero,TabBar,people,charts,motion}.tsx`). Fields and quiet
buttons turn grey by themselves on a card (`OnTile`). Movement stops when the
phone asks for less.

**One account, one session.** The app signs in through the same API as the
website and hands its session to the website pages it opens, so nobody signs in
twice. The website hides its own phone header and bottom bar there. Sessions
the app opens are listed under the account's devices as "Vertex app".

**Arabic and English.** The phone's language is used at first, and can be
changed from the photo on Home. Arabic lays the app out right to left (on Android and iOS
that takes effect after the app is reopened).

**Notifications on the lock screen.** The same notifications as in the app
(a new lead, a meeting request, someone back on a card, a lead waiting for a
reply…), in the app's language. A tap opens what it is about, in its
workspace. The app asks once after the first sign-in; the account's notification settings turn them on later. Signing out stops them on that phone.

**Links open the app.** A link to the website's signed-in pages (from an
email or a message: `/leads?lead=…`, `/notifications`, `/cards/…`) opens the
app on that screen when it is installed. Cards and chips (`/c/…`, `/t/…`)
always open in the browser: they are for the people they are shared with.

**Every way to sign in.** Email and password in the app; Sign in with Apple
on iPhones, when the server has it on; and "Google or company sign-in", which
opens the website's sign-in in the phone's browser sheet (Google, a company's
single sign-on, or any way the website adds later) and comes back signed in.
The website hands the app a one-time code that only this app can use (PKCE):
`/app-login` on the website, `POST /auth/app-handoff` and
`/auth/app-handoff/redeem` on the API.

**Tasks and edits on the spot.** A task list (late, today, coming up, no
date, done) with quick due dates; a lead's own tasks on its page; the lead's
details (name, phone, email, company, deal value, how warm) edited in the app.

**Works without a signal.** What was last loaded stays on screen when the
phone is offline (saying from when). A new lead, a note, a stage, a task
ticked off, made offline, waits on the phone and goes out in order when the
connection is back, as on the website (src/lib/outbox.ts): a new record whose
connection failed mid-way is not sent twice. Signing out warns about anything
still waiting.

**Face ID / fingerprint lock** (from the photo on Home), asked when the app opens and after a
minute away.

**Errors are reported.** A screen that fails to draw, or an error nothing
caught, goes to the admin console's Errors tab (source "Phone app") and to
the platform's alert email, as the website's do. The screen offers to try
again instead of going blank.

**Fixes without a store review.** Builds check for an update when they open
(`eas update`), for the same app version: GitHub › Actions › *Phone app
build* with "update" sends one to the phones with that profile's build. The app also looks
when someone comes back to it, says when a version is ready (*Update now*), and
shows its version, with a way to check, at the foot of *Account and workspace*.

## Setup

The app sits outside the pnpm workspace (React Native and pnpm's strict
`node_modules` do not get along), so it installs with npm:

```bash
cd apps/mobile
npm install
cp .env.example .env
```

`.env`:

| Variable | What |
| --- | --- |
| `EXPO_PUBLIC_API_URL` | The API, e.g. `https://api.example.com/api`. On a phone in development use the computer's LAN address (`http://192.168.1.20:4000/api`), not `localhost`. |
| `EXPO_PUBLIC_WEB_URL` | The website, for the pages opened inside the app and card links. |
| `EXPO_PUBLIC_TAP_URL` | The chips' short address, when it differs from the website. |

Add an Expo dependency with the version Expo pairs with this SDK
(`node_modules/expo/bundledNativeModules.json`, or `npx expo install <name>`).

Server side (the root `.env`, see `.env.example`):

| Variable | What |
| --- | --- |
| `APPLE_CLIENT_IDS` | The iOS bundle id (`dev.vertex.connect`): turns on Sign in with Apple. |
| `EXPO_ACCESS_TOKEN` | Only if the Expo project has "enhanced push security" on. |
| `APPLE_APP_IDS` | `<Team ID>.dev.vertex.connect`: the website serves `/.well-known/apple-app-site-association`. |
| `ANDROID_CERT_FINGERPRINTS` | The app signing certificate's SHA-256 (Play Console › App integrity): the website serves `/.well-known/assetlinks.json`. |

## Run

NFC and the camera need a development build (not Expo Go):

```bash
npx expo run:android        # Android Studio / SDK
npx expo run:ios            # macOS + Xcode
```

or in the cloud with EAS, from any computer:

```bash
npm i -g eas-cli
eas build --profile development --platform android
```

The screens also run in a browser (`npm run web`); NFC is not available there.
The API must then allow that address in `CORS_ORIGINS`.

## Builds (EAS)

`eas.json` has three profiles: `development` (a dev client to install on your
phone), `preview` (an installable build for testers; an APK on Android), `phone`
(the same, a third of the size, for real phones and not emulators) and
`production` (for the stores, its build number counted up by EAS).

Once:

```bash
npm i -g eas-cli
eas login
eas init                    # makes the Expo project; put its id in EAS_PROJECT_ID below
```

Each profile reads its variables from EAS (`eas env:create`, or expo.dev ›
Project › Environment variables), for the environments `development`,
`preview` and `production`:

| Variable | Example |
| --- | --- |
| `EXPO_PUBLIC_API_URL` | `https://api.example.com/api` |
| `EXPO_PUBLIC_WEB_URL` | `https://app.example.com` (its host is the one whose links open the app) |
| `EAS_PROJECT_ID` | from `eas init`; push notifications need it |
| `GOOGLE_SERVICES_JSON` | a *file* variable: the Firebase project's `google-services.json`, for notifications on Android |

Then:

```bash
eas build --profile preview --platform android     # an APK to try on a phone
eas build --profile production --platform all
eas submit --profile production --platform ios     # to App Store Connect (TestFlight)
eas submit --profile production --platform android # to Play's internal testing track

# A fix to the app's code (no new native module, same version) to phones already installed:
eas update --channel production --message "What changed"
```

A new native module, permission or app.json change needs a new build (and a
new `version` in app.json, which is what `runtimeVersion` follows).

**Without a computer:** GitHub › Actions › *Phone app build* › Run workflow
(`.github/workflows/mobile-build.yml`) starts the same `eas build` on Expo's
servers, with the profile and platform chosen there; it can also set
`EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_WEB_URL` for that profile first. It needs
the repository secret `EXPO_TOKEN` (expo.dev › Account settings › Access
tokens) and the Expo project in app.json (`owner`, `extra.eas.projectId`,
which `eas init` writes). The build page on expo.dev has the result. With
"update" instead of "build", it runs `eas update` on the profile's channel. With "status" it prints where the last builds stand (with the
APK's address) and what the channel sends.

What the stores need beyond the build (accounts, listing texts in Arabic and
English, privacy answers, review notes): [STORE.md](STORE.md).

## Checks

```bash
npm run typecheck
npm test
npx expo export --platform web   # every screen bundles
```

CI runs all three (the `mobile` job).

## Layout

```
src/app/            screens (Expo Router): login, (tabs)/…, lead/[id], card/[id], card/edit/[id], chip, notifications, workspaces, web
src/components/     ui.tsx (the design system's pieces), WebPage (the website inside the app), CardFace, card-editor/
src/lib/            api + session, web-sign-in, push, links, errors, outbox + cache, lock, tasks, i18n, theme, format, crm rules (as on the web), cards, card-editor, upload, chips, nfc
src/locales/        en.json, ar.json
```

## Trying it on a phone's engine

The browser build is not the phone: Android and iOS run the app on Hermes,
which has no `Intl.RelativeTimeFormat`, `PluralRules` or `ListFormat` of its own.
`src/lib/engine.ts` adds them before anything else loads, and
`src/lib/engine.test.ts` checks the app's words with them taken away. Before a
change goes to phones, open its screens on an Android build (a phone, or the
emulator with the preview APK): what draws in a browser may not draw there.
