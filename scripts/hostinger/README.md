# Running Vertex Connect on Hostinger's Node.js web apps

For trying Vertex Connect on Hostinger web hosting (Business plan and up),
where Node.js "Web Apps" build from GitHub. The database lives elsewhere
(Hostinger web hosting has MySQL only): a PostgreSQL from Neon (neon.tech,
free tier) or any other provider.

A production launch is better served by a VPS and `docker-compose.prod.yml`:
web hosting may stop an idle app, which pauses the API's background work
(follow-up reminders, weekly reports) until the next request wakes it.

Two web apps, both from this repository's `master` branch, so each merge
redeploys them:

| | Website | API |
| --- | --- | --- |
| Domain | `app.<your domain>` | `api.<your domain>` |
| Framework preset | Other | Other |
| Node version | 22.x | 22.x |
| Root directory | `./` | `./` |
| Package manager | pnpm | pnpm |
| Build command | `pnpm run hostinger:web` | `pnpm run hostinger:api` |
| Output directory | (empty) | (empty) |
| Entry file | `scripts/hostinger/web.js` | `scripts/hostinger/api.js` |

`build.mjs` installs (with the development tools the build needs) and builds
the one part, with the pnpm that runs it (Hostinger's own pnpm on the PATH is
another major version, which will not stand in for the pinned one), and reads
the variables Hostinger writes to `.env` (`env.cjs`, also used at start); the entry files start it as the Docker images do. The API's
applies pending database migrations first (Prisma's tool runs only when there
is one to apply) and does not start if one fails, with the reason in the log. An API that cannot start answers 503 with the stage and the
error code, at any address (`{"status":"down","stage":"migrations","code":"P1001"}`),
and keeps trying; a 503 page from Hostinger instead means the app is not
running at all (often the plan's limit on processes).

## Environment variables

Hostinger offers every key of `.env.example`: keep only these. A key left
blank counts as not set.

Website (read while building: change one, then build again):

| Key | Value |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | `https://api.<your domain>/api` |

API:

| Key | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Neon's connection string (the direct one, not "pooled": migrations need it) |
| `JWT_SECRET` | a long random string |
| `JWT_REFRESH_SECRET` | another long random string |
| `APP_PUBLIC_URL` | `https://app.<your domain>` |
| `CORS_ORIGINS` | `https://app.<your domain>` |
| `TRUST_PROXY` | `1` |
| `INTEGRATION_ENCRYPTION_KEY` | 32 random bytes in base64 (connected apps, webhooks, single sign-on; keep it) |

Later, as needed (see `.env.example`): `RESEND_API_KEY` and `EMAIL_FROM` for
email to anyone but the account owner, `S3_*` (Cloudflare R2) so uploaded
images survive a redeploy, `VAPID_*` for browser notifications,
`GOOGLE_CLIENT_ID` for Google sign-in.

## Deploys without downtime

Each deploy builds in a new folder and switches over only when the build
succeeds, so the site keeps serving while it builds. What this setup adds:

- The build runs at the lowest CPU and disk priority (`nice`, `ionice`) and
  the website's on one worker (`GENTLE_BUILD`), so the live website and API,
  which share the account's CPU and memory, stay responsive meanwhile.
- While the API restarts, a card page waits a moment or shows the copy kept
  from its last visit (`apps/web/lib/public-fetch.ts`), never "not found"; a
  card never opened before says it will be back and reloads itself. The app
  tries a read or a save again for about 15 seconds.
- `/api/health` names the commit answering (`version`), so a deploy can be
  watched: when the new commit answers, and any gap before it.
- Hostinger stops an app that has had no requests for a while, and the next
  visitor waits about 10 seconds for it to start. The website and the API
  ping each other every 4 minutes (`keep-awake.cjs`: the website's `/healthz`,
  the API's `/api/health/live`), so neither falls asleep. Neither endpoint
  touches the database, so Neon still sleeps between the API's hourly
  background passes. `KEEP_AWAKE=0` turns it off.

- The database (Neon) sleeps after five quiet minutes and takes about a second
  to wake. A card or a chip opened then is answered from a copy the API keeps
  in memory (`apps/api/src/common/kept.ts`), read after the last change to it,
  while the database wakes. Right for one API server: with several, set
  `KEEP_PUBLIC=0`. When the database closes its connections, the first question
  to notice renews them all (`packages/db/src/connection.ts`).

## Checking it

- Slow for someone? They open `https://app.<your domain>/healthz/speed` and send
  a picture: how long an answer takes from their phone, and which point of the
  host's network gave it. The server is in Germany; some points are far from it.

- `https://api.<your domain>/api/health` answers `{"status":"ok","db":"up",…}`.
- `https://app.<your domain>/login` opens, and signing up works.
- A failed build or start: the web app's deployment log names the step and
  the missing variable or error.
