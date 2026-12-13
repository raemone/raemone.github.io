# Family Hub (`hub/`)

A read-only family screen (Calendar, Menus, Photos) at https://raemone.github.io/hub/.
It runs as a Home Screen web app on an old iPad stuck on iPadOS 15.8. The full spec is
`hub/PLAN.md`. Work milestone by milestone (M0 → M4), and stop at the end of each one
for a real-device check.

## Hard constraints

- **This repo is public.** No names, calendar names, album links, tokens or real recorded data in any file, fixture, test or commit message. Per-family settings live in the `HUB_CONFIG` Supabase secret.
- **Browser floor is Safari 15 (iOS 15).** The client is plain ES2020 modules + CSS, with **no build step and no framework**, like `meals/`. `npx eslint .` in `hub/` (with `eslint-plugin-compat`, `browserslist: iOS >= 15, Safari >= 15`) must pass. Don't silence it; pick another API.
- **Low-memory device (2 GB).** Client JS under 60 KB total. At most 2 slideshow images in the DOM. Animate only opacity and transform. No `backdrop-filter` or large blurs.
- **Read-only.** v1 never writes to iCloud or to the meal app's data. The `hub` function may only SELECT from `plan` and `recipes`. Don't change anything under `meals/`: not its tables, RLS, `family` function or client.
- **Backend = one Supabase Edge Function, `hub`,** in the `family-meals` project (the same one as `meals/`). It's deployed with `--no-verify-jwt` and checks `HUB_KIOSK_TOKEN` itself on every route except `/health`. CORS allows only `https://raemone.github.io` (plus localhost in dev). Send `Cache-Control: private, no-store` on data routes.
- **Secrets stay in Supabase secrets** (`ICLOUD_*`, `HUB_*`). Nothing secret in `hub/` client files. Never send iCloud URLs or ICS feed URLs to the client.
- **Time zone and locale come from `HUB_CONFIG`.** Never hard-code `America/New_York`, `en-US` or a week start. The Menus tab is always Monday–Sunday, to match `meals/`.
- **Follow the repo's conventions** (root `README.md`): `hub/` owns its dev dependencies (`hub/package.json`). There is no root package. Add the `hub/` row to the root README table.

## Commands (keep these working)

- Serve the client locally: `cd hub && npm run serve` (serves the repo root on port 8765), then open http://localhost:8765/hub/?mock for mock data.
- Lint: `cd hub && npm ci && npx eslint .`
- Server tests: `cd hub/supabase/functions/hub && deno test` (fixtures only, no network)
- E2E: `cd hub && npx playwright test` (WebKit, 1024×768, mock data, screenshots into `hub/e2e/screenshots/`). Where WebKit can't be downloaded, `HUB_E2E_BROWSER=chromium npx playwright test` runs the same tests in Chromium; CI (`hub.yml`) runs WebKit and uploads the screenshots.
- Deploy the function: `cd hub && supabase functions deploy hub --no-verify-jwt --project-ref mamjhyelhyvauymohnbf`. Merges to `main` do this automatically via `hub-deploy.yml` once the `SUPABASE_ACCESS_TOKEN` secret exists.

## Conventions

- The iCloud shared-album API is unofficial. Keep all knowledge of it in `album.ts`, and make every failure degrade to "keep showing the last manifest".
- The leftovers rule in `menus.ts` is a port of `week()` in `meals/js/store.js`. If one changes, the other must too. A shared test case list keeps them honest.
- Each tab handles its own loading, error and offline state. One failing source must never blank the app.
- Every UI string goes through `js/i18n.js` (English now; French later).
- Kid-readable UI: body text ≥ 18 px, tap targets ≥ 56 px, high contrast.
- After any UI change, run the Playwright screenshots and look at them before calling it done.
- When something needs the owner (Apple settings, Supabase secrets, the GitHub secret, the iPad), stop and say exactly what is needed. Don't stub around it silently.
