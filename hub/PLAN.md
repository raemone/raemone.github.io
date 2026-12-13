# Family Hub: v1 plan

A family screen for the kitchen or fridge, running on an old iPad as a full-screen web
app at **https://raemone.github.io/hub/**. v1 has three tabs: **Calendar**, **Menus**,
**Photos**. Everything on the screen is read-only. Nobody edits anything from the iPad in v1.

This file is the spec. `hub/CLAUDE.md` holds the standing rules. Build in the
milestone order in §7, and stop at the end of each milestone so a person can check it on the
real iPad.

> This repository is **public**. Nothing personal goes in it: no names, calendar
> names, album links, tokens or recorded data. Per-family settings live in Supabase
> secrets (§3.3).

---

## 1. Target device (read this first)

| | |
|---|---|
| Device | iPad Air 2 or iPad mini 4 (stuck on **iPadOS 15.8.x** for good) |
| Browser | **Safari 15 / WebKit 15**, as a Home Screen web app (standalone) |
| RAM | 2 GB; Safari reloads the page under memory pressure |
| Screen | 2048×1536 px, **1024×768 CSS px**, landscape by default (portrait must not break) |
| Input | Touch only, used by the kids and the parents |
| Power | Plugged in all the time; kiosk-locked with Guided Access |

What this means for the build:

- **No build step and no framework.** Write plain **ES2020 modules + CSS**, like `meals/`. The browser runs exactly what's in the repo, so there are no transpiler surprises on Safari 15. This also fits the site deploy, which copies folders as they are.
- **Banned on the client:** CSS container queries, `color-mix()`, CSS nesting, `@property`, `Array.prototype.toSorted`/`toReversed`/`with` (Safari 16), and the View Transitions API. Check anything newer than 2021 against caniuse for Safari 15.
- **Lint for it:** `hub/package.json` (dev-only) runs ESLint with `eslint-plugin-compat` and `browserslist: "iOS >= 15, Safari >= 15"`. CI fails on a compat error.
- **Performance budget:** under 60 KB of JS total. At most 2 slideshow `<img>` elements in the DOM. Animate `opacity` and `transform` only. No `backdrop-filter` or big blurs.
- There's no Web Inspector without a Mac, so build an **on-screen debug overlay**. It catches `window.onerror` and `unhandledrejection` and opens with a secret gesture (long-press the clock for 5 s). Errors also go to the server's `log` route.

---

## 2. Architecture

```
iPad (Safari 15, standalone)                 Supabase project "family-meals"
raemone.github.io/hub/  (GitHub Pages)       (the one meals/ already uses)
┌───────────────────────────┐   HTTPS    ┌─────────────────────────────────────┐
│ static ES modules + CSS   │ ────────▶  │ Edge Function `hub` (Deno)          │
│ Calendar | Menus | Photos │  bearer    │   /calendar → iCloud CalDAV         │
│ localStorage cache        │  token     │   /photos   → iCloud shared album   │
└───────────────────────────┘            │   /menus    → plan + recipes (read) │
                                         │   /config, /health, /log            │
                                         └─────────────────────────────────────┘
```

- **Frontend:** `hub/` is served by the existing **Deploy site** workflow (it copies the repo root into `_site`). No build.
- **Backend:** one Supabase Edge Function, **`hub`**, deployed to the **`family-meals`** project (`https://mamjhyelhyvauymohnbf.supabase.co`), the same project as `meals/`. Its code lives in `hub/supabase/functions/hub/`. It routes on the path after `/functions/v1/hub`.
- **No new tables in v1.** The function reads the meal app's `plan` and `recipes` directly with the service role (§4). Everything else comes from iCloud.
- **Secrets** (Supabase → Edge Functions → Secrets, never in the repo): `ICLOUD_APPLE_ID`, `ICLOUD_APP_PASSWORD`, `ICLOUD_ALBUM_TOKEN`, `HUB_KIOSK_TOKEN`, `HUB_CONFIG` (JSON, §3.3). Secrets are project-wide, so prefix new ones with `HUB_` or `ICLOUD_`.
- **Kiosk auth:** a long random `HUB_KIOSK_TOKEN`. Pairing happens once by opening `https://raemone.github.io/hub/#pair=<token>` **inside the Home Screen app**, because iOS standalone web apps have their own storage, separate from Safari. The client stores the token in localStorage, removes it from the URL, and sends it as `Authorization: Bearer`. Every route except `/health` rejects requests without it. Compare in constant time (reuse `sameText` from `meals/supabase/functions/family/index.ts`).
- **Deploy with `--no-verify-jwt`**, because the function checks the kiosk token itself, like `family`.
- **CORS:** allow only `https://raemone.github.io` (plus a localhost origin for dev). Send `Cache-Control: private, no-store` on every data route.
- **Pages caching:** GitHub Pages caches for about 10 minutes, so self-update (§6) uses a version file that the deploy workflow writes.
- Add `<meta name="robots" content="noindex">` to `hub/index.html`.

### Layout

```
hub/
  PLAN.md  CLAUDE.md  SETUP.md        # SETUP.md: owner steps + iPad kiosk steps
  index.html  manifest.webmanifest  icons/
  css/app.css
  js/app.js  js/api.js  js/time.js  js/i18n.js  js/idle.js
  js/tabs/calendar.js  js/tabs/menus.js  js/tabs/photos.js  js/debug.js
  package.json  eslint.config.js      # dev-only: lint + e2e; nothing here ships
  e2e/                                # Playwright WebKit, 1024×768, mock data
  supabase/
    config.toml                       # linked to the family-meals project ref
    functions/hub/index.ts            # router, auth, CORS
    functions/hub/caldav.ts  expand.ts  album.ts  menus.ts  config.ts
    functions/hub/*_test.ts           # deno test, fixtures only, no network
    functions/hub/fixtures/           # synthetic .ics and album JSON, no real data
```

### Repo-level changes (part of M0)

- `.github/workflows/deploy.yml` → "Assemble site": add `--exclude '/hub/supabase/' --exclude '/hub/e2e/' --exclude '/hub/node_modules/' --exclude '/hub/*.md'` to the `rsync`, and write `echo "$GITHUB_SHA" > _site/hub/version.txt`.
- A new workflow, **`hub.yml`**, runs on pull requests: `npm ci && npx eslint .` in `hub/`, plus `deno test` in `hub/supabase/functions/hub`. Follow the reasoning in `validate.yml` about not using a `paths:` filter.
- A new workflow, **`hub-deploy.yml`**, runs on pushes to `main` that touch `hub/supabase/**`: `supabase functions deploy hub --no-verify-jwt --project-ref mamjhyelhyvauymohnbf`, using a `SUPABASE_ACCESS_TOKEN` repo secret. If the secret is missing, the job is skipped, not failed.
- Add a `hub/` row to the root `README.md` layout table.

---

## 3. Calendar tab

### 3.1 Data source: iCloud CalDAV

Apple has no REST calendar API. CalDAV is the only way in.

- Server `https://caldav.icloud.com`. Discovery goes through `/.well-known/caldav`, then `current-user-principal`, then `calendar-home-set`, then the calendar list. Use `tsdav` via `npm:` if it runs cleanly in Deno. If it doesn't, write the 3 PROPFINDs and one `calendar-query` REPORT by hand. Both are small.
- Auth is the Apple Account email plus an **app-specific password**. A normal password does not work.
- **Recommended, least privilege:** use a dedicated Apple Account for the hub, and share each family calendar with it as **View Only** from the Calendar app. Then a leaked secret exposes read-only calendars, not the main account's mail and contacts. Falling back to the main account works the same in code.
- Fetch with a time-range `calendar-query` for the visible range ± 1 day, one REPORT per included calendar, in parallel. Cache the discovered calendar URLs in memory for the life of the function instance.
- **Expand recurrences on the server** with **`ical.js`** (`npm:ical.js`). Handle `RRULE`, `EXDATE`, `RECURRENCE-ID` overrides, `VTIMEZONE` (register the zones from each VCALENDAR), all-day events (DATE values, end is exclusive), multi-day events, and `STATUS:CANCELLED`.
- Read each calendar's color (`calendar-color`, Apple namespace) and display name.
- **Subscribed calendars** (school `webcal://` feeds and similar) are not served by CalDAV. Support extra ICS URLs in `HUB_CONFIG.extraIcs` and merge them the same way.
- **Edge Function limits:** keep the CPU work per request small. 2 weeks × a handful of calendars is fine. Never expand open-ended ranges.

### 3.2 Route

`GET /hub/calendar?start=YYYY-MM-DD&end=YYYY-MM-DD` returns:

```json
{
  "tz": "America/New_York",
  "generatedAt": "2026-12-13T15:00:00Z",
  "calendars": [{ "id": "c1", "label": "Family", "color": "#3B82F6", "emoji": "🏠" }],
  "events": [{
    "id": "uid#recurrence-id", "calendarId": "c1", "title": "Piano",
    "start": "2026-12-15T17:30:00-05:00", "end": "2026-12-15T18:15:00-05:00",
    "allDay": false, "location": "Music school"
  }]
}
```

- Drop descriptions, attendees and URLs. The screen doesn't need them.
- Calendar ids are opaque. Don't send iCloud URLs to the client.

### 3.3 Display config (`HUB_CONFIG` secret, served by `GET /hub/config`)

```json
{
  "tz": "America/New_York",
  "locale": "en-US",
  "weekStartsOn": 0,
  "timeFormat": "12h",
  "calendars": [
    { "match": "<calendar name>", "label": "<display label>", "emoji": "<emoji>" }
  ],
  "hiddenCalendars": ["<calendar name>"],
  "extraIcs": [{ "url": "<ics url>", "label": "<label>", "color": "#10B981" }],
  "idleToPhotosMinutes": 10,
  "night": { "start": "21:00", "end": "06:30" }
}
```

- Keep the time zone and locale configurable. **Never hard-code** `America/New_York`, `en-US` or a week start. The family will later live in Europe/Paris.
- The screen is in **English**. Every UI string still goes through `js/i18n.js`, so French can be added later without touching the tabs.
- `/hub/config` never returns `extraIcs` URLs, only labels and colors.

### 3.4 UI

- A **Week / Day** segmented toggle at the top, with ◀ ▶ arrows and a **Today** button. Swipe left or right also moves by one week or day, using pointer events.
- **Week view:** 7 columns in agenda style, **not** a time grid. A time grid is hard for kids to read and expensive to render on this device. Each column has a header (weekday + date), with today strongly highlighted. All-day and multi-day events come first as colored bars spanning their days, then timed events as cards (time, title, emoji, calendar color stripe). Overflow scrolls inside the column.
- **Day view:** one big column, with all-day events at the top and timed events in a list with large times. A thin "now" line shows between past and upcoming events. Past events are dimmed.
- Readable from 1.5 m: event titles ≥ 18 px, times ≥ 16 px, tap targets ≥ 56 px.
- Empty states are friendly ("Nothing planned today").
- A header bar on every tab shows the date and a large clock.

### 3.5 Acceptance

- [ ] The visible week matches the iPad's own Calendar app for a test week. The test week must include a weekly recurring event with one exception moved and one deleted, an all-day event, a 3-day event, and an event in another time zone.
- [ ] Daylight-saving weeks render times correctly for the configured time zone (US: Mar 14 and Nov 7, 2027; France: Mar 28 and Oct 31, 2027). This is covered by `deno test` with synthetic fixtures.
- [ ] Hidden calendars never appear. Subscribed ICS calendars appear with their configured color.
- [ ] With the network off, the screen keeps the last good data and shows a small "Offline · updated 12 min ago" badge.

---

## 4. Menus tab (read-only view of `meals/`)

### 4.1 Source: the meal app's own tables

The meal app is **`meals/`** in this repo, and the `hub` function runs in the same
Supabase project. Read `meals/supabase/migrations/*.sql` and `meals/js/store.js` before
building this tab. Here is what matters:

- **`public.plan`**: one row per day. `day date` (PK), `recipe_id`, `out bool` (the app shows this as "leftovers / eating out"), `cooked bool`, `servings`, `nights` (1–3).
- **`public.recipes`**: `name`, `category`, `tags[]`, `url`, `nights`.
- **Dinner only:** there is one meal per day. **Weeks run Monday–Sunday** (`mondayOf()`).
- **Leftovers:** a dish with `nights > 1` covers the following *empty* days, up to 3 nights in total, and a meal planned on a covered day wins. The exact rule is `week()` in `meals/js/store.js`, and the screen must match it, including carry-over from the previous week's last 2 days.

### 4.2 How the hub reads it

- `menus.ts` in the `hub` function uses the **service role** and **only runs SELECTs**. It reads `plan` for Monday − 2 days through Sunday, and the matching `recipes` columns listed above.
- It never touches `members`, `cooks`, `suggestions`, `votes`, `shopping` or `settings`, and it never writes. **No changes to `meals/`: not its tables, its RLS, its `family` function or its client.**
- It ports the leftovers rule from `week()` into `menus.ts`, with a `deno test` that runs the same cases both ways.
- A side benefit: the hub's regular polling counts as activity on the free project, which otherwise pauses after about a week idle (confirm this in practice).

### 4.3 Route

`GET /hub/menus?week=YYYY-MM-DD` (a Monday) returns:

```json
{
  "weekStart": "2026-12-14",
  "days": [
    { "date": "2026-12-14", "kind": "meal", "title": "Chili végétarien", "category": "veggie",
      "tags": ["batch"], "cooked": false },
    { "date": "2026-12-15", "kind": "leftovers", "title": "Chili végétarien", "from": "2026-12-14" },
    { "date": "2026-12-16", "kind": "out" },
    { "date": "2026-12-17", "kind": "none" }
  ]
}
```

`kind` is `meal | leftovers | out | none`. Dish names stay as the family wrote them
(often French). Only the UI chrome is in English.

### 4.4 UI

- Always **Monday–Sunday**, to match the meal app (even if the calendar's `weekStartsOn` is Sunday). ◀ ▶ moves between weeks.
- 7 day cards. **Today** is enlarged and highlighted. The dish name is the main line, with the category as a small label (use the display names from `CATEGORIES` in `meals/js/store.js`, e.g. `veggie` → "Veggie & rice").
- 🔁 "Leftovers: Chili végétarien" on covered days. 🍽️ "Leftovers / eating out" for `out`. "Not planned yet" for `none`. Cooked days in the past are dimmed.
- No edit controls and no recipe links. Kids shouldn't leave the screen.

### 4.5 Acceptance

- [ ] For 3 different weeks, the screen shows the same dish on every day as the meal app's plan, including leftover days carried over from the previous week.
- [ ] A change made in the meal app appears on the iPad within 10 minutes, with no touch on the iPad.
- [ ] `menus.ts` contains SELECTs only. A reviewer can confirm it never writes.
- [ ] If Supabase is paused or down, the tab shows the last good week and the offline badge.

---

## 5. Photos tab (slideshow from an iCloud Shared Album)

iCloud Photos has no public API. The only unattended source that works is a **Shared
Album with "Public Website" turned on**. Its link contains a token that serves a JSON
stream. This interface is **unofficial and undocumented**, so keep all knowledge of it in
`album.ts` with fixture-based tests, and make failures degrade gracefully.

### 5.1 How it works

- Album link: `https://www.icloud.com/sharedalbum/#<TOKEN>`. The token is the `ICLOUD_ALBUM_TOKEN` secret.
- `POST https://p23-sharedstreams.icloud.com/<TOKEN>/sharedstreams/webstream` with body `{"streamCtag":null}`. If the response JSON names another host in `X-Apple-MMe-Host`, repeat the request on that host. The shard varies by album.
- From the photo list, skip videos and pick, for each photo, the largest derivative whose long edge is ≤ 2048 px. Keep its checksum.
- `POST …/sharedstreams/webasseturls` with `{"photoGuids":[…]}` returns signed URLs keyed by checksum. Build each URL from the item's location host and path. Verify the exact field names against a live album, then commit a **synthetic** fixture with made-up values.
- Signed URLs expire. `GET /hub/photos` returns a fresh manifest `[{ id, url, width, height, takenAt }]`. The client refetches it **every 60 minutes** (sooner if the response carries an earlier expiry), and also right away when an image fails to load.
- No storage in v1. **Fallback, only if the signed URLs turn out too short-lived or blocked:** a scheduled function copies new photos into a private Supabase Storage bucket, resized to 2048 px, and serves signed URLs from there.

### 5.2 UI

- Full-bleed slideshow on a black background with `object-fit: contain`. Crossfade over 1 s, 12 s per photo, shuffled. Don't repeat a photo until all have shown.
- Preload the next image only. Keep at most 2 `<img>` elements alive, and clear the old one's `src` to free memory.
- A tap shows the tab bar for 8 s. Otherwise the slideshow stays chrome-free, with only a small clock in a corner.
- **Idle mode:** after `idleToPhotosMinutes` without a touch on any tab, switch to Photos automatically. A tap returns to the tab bar.

### 5.3 Acceptance

- [ ] A photo added to the shared album from a phone shows up on the iPad within about an hour.
- [ ] The slideshow runs for 24 h on the iPad without Safari reloading the page on its own. The debug overlay counts reloads and image elements, and both stay flat.
- [ ] If the album fetch fails, the slideshow keeps cycling the last manifest's photos that still load, and the debug overlay logs the failure.

---

## 6. Kiosk behavior (all tabs)

- **Bottom tab bar:** three large icon + label buttons (📅 Calendar · 🍽️ Menus · 🖼️ Photos, with labels from i18n). The active tab is obvious.
- **Polling:** calendar every 5 min, menus every 10 min, photo manifest every 60 min. Also refresh on `visibilitychange` back to visible.
- **Client cache:** the last good response per route goes in localStorage with its timestamp. Render from cache immediately, then refresh.
- **Night mode** (from `night.start` to `night.end`): the screen goes black with a dim small clock. A touch wakes the normal UI for 2 min. A web page can't change screen brightness. Brightness gets handled by a Shortcuts automation, documented in `SETUP.md`.
- **Self-update:** every 10 min, fetch `/hub/version.txt?t=<now>`. When it changes, reload at the next idle moment. Also do a full reload every day at 03:30 local time to clear slow memory leaks.
- **Error resilience:** no single failing source may blank the app. Each tab handles its own loading, error and offline state.

---

## 7. Milestones

Stop after each one for a real-device check.

**M0: Skeleton on the iPad**
The `hub/` static shell (tabs, header clock, debug overlay, i18n, pairing) with **mock data** for all three tabs. The `hub` function with `/health`, `/config` and auth. The repo-level changes in §2. `SETUP.md` first draft. Playwright WebKit screenshots of each tab at 1024×768.
✔ Loads as a Home Screen app on the iPad, tabs switch, no errors in the overlay.

**M1: Calendar**
CalDAV discovery and fetch, `ical.js` expansion with synthetic fixtures, `/hub/calendar`, Week and Day views, offline cache.
✔ Acceptance list in §3.5.

**M2: Photos**
`album.ts` with synthetic fixtures, `/hub/photos`, slideshow, idle-to-photos.
✔ Acceptance list in §5.3.

**M3: Menus**
`menus.ts` (SELECT-only, ported leftovers rule plus tests), `/hub/menus`, Menus view.
✔ Acceptance list in §4.5.

**M4: Hardening**
Night mode, self-update, daily reload, 24 h soak test on the iPad, final `SETUP.md`.

---

## 8. Owner setup checklist

These are steps a person has to do. Claude Code can't do them.

1. **Apple Account for calendars:** choose a dedicated hub account (recommended) or the main account. Generate an **app-specific password** at account.apple.com → Sign-In and Security → App-Specific Passwords. If dedicated, share each family calendar with it as View Only.
2. **Photos:** in Photos, create a **Shared Album** (for example "Family Screen"), add photos, turn on **Public Website**, and copy the link. The token is the part after `#`.
3. **Supabase secrets** in the `family-meals` project (Edge Functions → Secrets): `ICLOUD_APPLE_ID`, `ICLOUD_APP_PASSWORD`, `ICLOUD_ALBUM_TOKEN`, `HUB_KIOSK_TOKEN` (a long random string), `HUB_CONFIG` (JSON as in §3.3, with your real calendar names). Don't paste them into a chat.
4. **GitHub repo secret** `SUPABASE_ACCESS_TOKEN` (a Supabase personal access token), so `hub-deploy.yml` can deploy the function on merge. Without it, deploy by hand: `supabase functions deploy hub --no-verify-jwt`.
5. **iPad** (full steps in `SETUP.md`): check for a swollen battery first. Then Auto-Lock → Never. Open https://raemone.github.io/hub/, Share → Add to Home Screen, open the Home Screen app, and pair with `#pair=<token>`. Turn on Guided Access (Settings → Accessibility) and start it on the app. Add a smart plug that cuts power a few hours a day, and a Shortcuts automation to dim the screen at night and brighten it in the morning.

---

## 9. Decisions

| Decision | Status |
|---|---|
| Where it lives | **`hub/` in `raemone/raemone.github.io`**, GitHub Pages + the `family-meals` Supabase project (decided) |
| UI language | **English** (decided). French can be added later via `i18n.js`. |
| Photos source | **Shared Album with Public Website** (decided). The token stays in Supabase secrets. |
| Week starts on / clock | Default **Sunday / 12 h** (en-US) for the calendar. Menus are always Monday–Sunday. Change in `HUB_CONFIG`. |
| Calendar account | Recommended: **dedicated view-only Apple Account**. Fallback: the main account. The owner decides during setup; no code changes either way. |
| Orientation | Default **landscape**. Portrait must still work. |

## 10. Out of scope for v1 (keep the routes clean so these slot in)

- Activities and TV-rules tabs
- Screen-time requests (dropped; handled on the kids' own devices)
- Claude control of the hub: an MCP server over the hub's routes, so Claude can update content or settings
- Writing to the calendar or the meal plan from the screen
- A larger dedicated display (Pi 5 plus touch monitor) running the same page
- Weather
