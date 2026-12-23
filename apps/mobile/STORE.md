# Getting Vertex Connect into the App Store and Google Play

The build itself comes from EAS (README › Builds). This is everything else
the stores ask for, in the order it is needed.

## 1. Accounts (once)

- **Apple Developer Program** (99 USD a year), as an organization if the app
  is published under the company's name (needs a D-U-N-S number).
- **Google Play Console** (25 USD once). A new personal account must run a
  closed test with at least 12 testers for 14 days before production; an
  organization account does not.
- **Expo** account, for EAS builds and push notifications.

## 2. The app's identity

- Bundle id / package: `dev.vertex.connect` (app.json). Change it before the
  first upload if the company wants its own domain in it; it cannot change
  after.
- In Apple Developer › Identifiers, the app id needs: **Push Notifications**,
  **Sign in with Apple**, **Associated Domains**, **NFC Tag Reading**. EAS
  turns these on itself on the first `eas build` when it manages the
  credentials.
- Push on iOS: `eas credentials` › iOS › Push Notifications: let EAS make the
  APNs key. Push on Android: make a Firebase project with an Android app
  `dev.vertex.connect`, put its `google-services.json` in EAS as the file
  variable `GOOGLE_SERVICES_JSON`, and upload its FCM V1 service account key
  in `eas credentials` › Android › Google Service Account › FCM V1.

## 3. The server

In the production `.env` (see `.env.example`):

```
# Required for the iOS release: the app offers Google sign-in (through the
# website), so App Store guideline 4.8 asks for Sign in with Apple too.
APPLE_CLIENT_IDS=dev.vertex.connect
APPLE_APP_IDS=<Team ID>.dev.vertex.connect
ANDROID_CERT_FINGERPRINTS=<SHA-256 of the app signing key, from Play Console › App integrity>
```

Then check that the website serves them:
`https://<site>/.well-known/apple-app-site-association` and
`https://<site>/.well-known/assetlinks.json`.

## 4. Store listing

**Name:** Vertex Connect
**Category:** Business
**Price:** Free (accounts and plans are on the website; the app sells nothing,
so no in-app purchase is needed)

**Subtitle (iOS, 30 characters)**
- EN: Smart cards. Leads that follow.
- AR: بطاقات ذكية وعملاء لا يضيعون

**Short description (Google Play, 80 characters)**
- EN: Your smart business card, and every lead it brings, in your pocket.
- AR: بطاقتك الذكية وكل عميل تأتي به، في جيبك.

**Description**

EN:
> Vertex Connect is your digital business card, and the place where everyone
> you meet ends up. Share your card by QR code or an NFC tap, and each visitor
> who leaves their details becomes a lead you can follow up.
>
> • Talk to the right person first: every lead has a number for how
>   interested they look, from what they really did on your card.
> • Call, WhatsApp or email in one tap, with a message ready to send.
> • Met someone? Photograph their paper card, and their details are filled in.
> • Design your card on your phone: ready designs, your brand's colours, your
>   work, menu, prices, opening hours, reviews and booking.
> • Link an NFC card to it in seconds, and change what it opens any time.
> • See who opened your card, what they tapped and where they came from.
> • Work as a team: people, roles, goals and shared leads.
> • Notifications the moment a new lead or meeting request arrives.
> • Arabic and English, light and dark, and it works without a signal.
>
> The same account as on the Vertex Connect website.

AR:
> Vertex Connect هو بطاقتك الرقمية، والمكان الذي يجتمع فيه كل من تقابلهم.
> شارك بطاقتك برمز QR أو بلمسة NFC، وكل زائر يترك بياناته يصبح عميلًا
> تتابعه.
>
> • ابدأ بالأهم: لكل عميل رقم يقول مدى اهتمامه، محسوب مما فعله فعلًا على
>   بطاقتك.
> • اتصل أو راسل على واتساب أو البريد بلمسة، ومعك رسالة جاهزة.
> • قابلت أحدًا؟ صوّر بطاقته الورقية وتُكتب بياناته وحدها.
> • صمّم بطاقتك من هاتفك: تصاميم جاهزة، وألوان علامتك، وأعمالك، وقائمتك
>   وأسعارك، ومواعيدك، وآراء عملائك، والحجز.
> • اربط بها بطاقة NFC في ثوانٍ، وغيّر ما تفتحه متى شئت.
> • اعرف من فتح بطاقتك، وعلى ماذا ضغط، ومن أين جاء.
> • اعمل مع فريقك: أشخاص وأدوار وأهداف وعملاء مشتركون.
> • إشعار فور وصول عميل جديد أو طلب اجتماع.
> • عربي وإنجليزي، فاتح وداكن، ويعمل دون اتصال.
>
> الحساب نفسه على موقع Vertex Connect.

**Keywords (iOS, 100 characters):**
`business card,digital card,nfc,qr,crm,leads,networking,بطاقة,عملاء,باركود`

**URLs:** support `https://<site>/help`, privacy policy `https://<site>/legal/privacy`.

**Pictures:** ready in `store/`, made from the app with made-up people:
`store/ar` and `store/en` each have six for the App Store's 6.9" iPhone
(`ios-1…6.jpg`, 1320 × 2868; the smaller sizes are taken from these), six for
Google Play (`play-1…6.jpg`, 1080 × 2160) and Play's banner
(`play-feature.jpg`, 1024 × 500). `store/play-icon.png` is Play's icon. The
app is for iPhone, so no iPad pictures are asked for.

## 5. Privacy answers

What the app itself sends to Vertex's servers (the website's own policy covers
the rest):

| Data | Why | Linked to the person | Tracking |
| --- | --- | --- | --- |
| Name, email | The account | Yes | No |
| Contacts the person adds (leads' names, phones, emails) | The app's purpose (CRM) | Yes | No |
| Photos (a paper business card, only when chosen) | Read into a lead, not kept | Yes | No |
| Device push token | Notifications | Yes | No |

- **Apple App Privacy:** Contact Info (name, email), User Content (other user
  content: leads), Identifiers (device ID: push token). None used for
  tracking; no third-party advertising or analytics SDKs.
- **Google Data safety:** collected: personal info (name, email), contacts
  (leads), photos (optional); encrypted in transit (HTTPS); people can ask for
  deletion (in the app: Account › Delete account, and on the website).
- **Account deletion** is reachable inside the app (photo on Home › Delete account),
  as both stores require.
- **Encryption:** only HTTPS (`ITSAppUsesNonExemptEncryption` is false in
  app.json), so no export compliance documents.

## 6. App review

Give the reviewers a demo account with data (a workspace with a card, a few
leads and a task), and write in the review notes:

> Sign in with the demo account below. NFC chip programming needs a physical
> NTAG chip; without one, the middle button › NFC card shows the NFC prompt.
> Home › Paper card uses the camera on a paper business card. An account can be
> made in the app. The app sells nothing: it shows the workspace's plan, and
> does not link to paying for one.

The texts iOS shows when the app asks for the camera, photos and NFC are in
`native-locales/` in Arabic and English, picked by the phone's language.

## 7. Releasing

1. `eas build --profile production --platform all`
2. `eas submit --profile production --platform ios`, then in App Store
   Connect: TestFlight for testers, then submit for review.
3. `eas submit --profile production --platform android` (internal testing
   track, as a draft), then promote to closed testing and production in Play
   Console.
4. A later fix to the app's code only: `eas update --channel production`
   (phones get it the next time they open the app). Anything native needs a
   new version and build.
5. After release: try a link from an email on a phone with the app (it should
   open the lead), and leave your details on one of your cards from another
   phone (the notification should reach yours, and a tap open the lead).
