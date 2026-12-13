# Family Hub: setup

*First draft (M0). Calendar, photos and menus steps get filled in at M1–M3.*

The hub is a static page at <https://raemone.github.io/hub/> that talks to one
Supabase edge function, `hub`, in the **family-meals** project (the same one as
`meals/`). Everything personal (calendar names, the album link, the kiosk
token, the family's time zone) lives in Supabase secrets, never in this
public repo.

Try it without any setup at <https://raemone.github.io/hub/?mock>: sample
data, the device's own time zone.

## 1. Supabase secrets

In the Supabase dashboard, open the **family-meals** project →
*Edge Functions → Secrets*, and add:

| Secret | What it is | Needed from |
| --- | --- | --- |
| `HUB_KIOSK_TOKEN` | A long random string (at least 32 characters). It's the iPad's password. Make one with `openssl rand -base64 36`, or a password manager. | M0 |
| `HUB_CONFIG` | The display settings, as JSON (below). | M0 |
| `ICLOUD_APPLE_ID` | The Apple Account email the hub reads calendars with. | M1 |
| `ICLOUD_APP_PASSWORD` | An app-specific password for that account. | M1 |
| `ICLOUD_ALBUM_TOKEN` | The part after `#` in the shared album's public link. | M2 |

Type them into the dashboard yourself. Don't paste them into a chat.

`HUB_CONFIG` for now (`tz` and `locale` are required; the rest are optional):

```json
{
  "tz": "America/New_York",
  "locale": "en-US",
  "weekStartsOn": 0,
  "timeFormat": "12h",
  "idleToPhotosMinutes": 10,
  "night": { "start": "21:00", "end": "06:30" }
}
```

After the move to France, change `tz` to `Europe/Paris` (and, if you like,
`weekStartsOn` to `1` and `timeFormat` to `24h`). No code change is needed.
The calendar settings (`calendars`, `hiddenCalendars`, `extraIcs`) come with
M1; see `PLAN.md` §3.3.

## 2. Deploy the function

Either:

- **Automatically:** add a GitHub repository secret `SUPABASE_ACCESS_TOKEN`
  (a Supabase personal access token, from *Account → Access Tokens*). Every
  merge to `main` that touches `hub/supabase/` then deploys the function
  (`.github/workflows/hub-deploy.yml`). Run that workflow once by hand from the
  *Actions* tab for the first deploy.
- **By hand**, with the Supabase CLI:

  ```sh
  cd hub
  supabase functions deploy hub --no-verify-jwt --project-ref mamjhyelhyvauymohnbf
  ```

`--no-verify-jwt` is on purpose: the function checks the kiosk token itself.

Check it: <https://mamjhyelhyvauymohnbf.supabase.co/functions/v1/hub/health>
should answer `{"ok":true,…}`. Every other route answers 401 without the token.

## 3. The iPad

1. **Check the battery first.** An old iPad that is always plugged in can
   swell. If the screen lifts or the back bulges, stop and don't use it.
2. *Settings → Display & Brightness → Auto-Lock → Never.*
3. In Safari, open <https://raemone.github.io/hub/>, then *Share → Add to
   Home Screen*.
4. **Pair it, inside the Home Screen app.** A Home Screen app keeps its own
   storage, separate from Safari, so pairing in Safari doesn't count. The
   simplest way is to make the Home Screen icon from the pairing link itself:
   type this into Safari on the iPad, then *Share → Add to Home Screen*
   (instead of step 3):

   `https://raemone.github.io/hub/#pair=<HUB_KIOSK_TOKEN>`

   On its first start, the Home Screen app stores the token and removes it
   from the address. The *Not
   paired* badge in the header disappears. (Until M1–M3 land, the tabs show
   *Sample data*; that's expected.)
5. *Settings → Accessibility → Guided Access → On*, set a passcode. Open the
   hub app and triple-click the Home button to start Guided Access.
6. Optional but recommended: a smart plug that cuts power a few hours a day,
   to spare the battery.
7. Night dimming (M4): a Shortcuts automation that lowers brightness at
   night and raises it in the morning. A web page can't change brightness.

## Debugging on the iPad

Press and hold the big clock for 5 seconds. The debug overlay shows the
version, page loads (a jump means Safari reloaded the page), image and DOM
counts, the configuration in use, and the last errors. A red dot on the clock
means there are errors to look at. Errors are also sent to the function's
logs (*Edge Functions → hub → Logs*), at most 10 an hour.

To re-pair (new token): open the pairing link again in the Home Screen app.

## Development

```sh
cd hub
npm ci
npm run serve                # http://localhost:8765/hub/?mock
npx eslint .                 # Safari 15 floor
npx playwright install webkit
npx playwright test          # WebKit, 1024×768 → e2e/screenshots/
cd supabase/functions/hub && deno test
```
