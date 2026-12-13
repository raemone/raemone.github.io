# Move to France: setup

The planner is a static web app served from GitHub Pages at
`https://raemone.github.io/move/`. It has no server of its own: each of you
signs in with Google, and the app reads and writes your Google Sheet, Drive
folder and Gmail directly from the browser.

Before you set anything up, you can try the app at
`https://raemone.github.io/move/?demo`. The demo keeps its data in that browser
only.

## What lives where

| Thing | Where |
| --- | --- |
| Tasks, events, budget, document list, saved emails, settings | One Google Sheet, **Move to France — Planner**, with one tab each |
| Uploaded documents and saved email attachments | The **Move to France / Documents** folder in the Drive of whoever creates the planner |
| Emails | Each person's own Gmail, read-only. Emails you "save to plan" are copied as text into the *Emails* tab so the other person can read them too. |
| App code | This folder (`move/`), public on GitHub. It contains no secrets. |

You can edit the Sheet directly: the app picks up the changes on the next
reload. Keep column A (`id`, or `key` in *Settings*) first in every tab. The
other columns are matched by name.

## One-time Google setup (about 10 minutes)

You need a Google Cloud project so that Google lets the app ask for access to
your Sheets, Drive and Gmail. It's free.

1. **Create a project.** Go to <https://console.cloud.google.com/>, open the
   project picker at the top, choose **New project**, and name it
   `Move to France`.
2. **Turn on the three APIs.** In **APIs & Services → Library**, search for
   and enable each of:
   - Google Sheets API
   - Google Drive API
   - Gmail API
3. **Set up the consent screen.** Open **Google Auth Platform** (or
   **APIs & Services → OAuth consent screen**):
   - **Branding:** app name `Move to France`, with your email as the support
     and developer contact.
   - **Audience:** user type **External**, publishing status **Testing**.
     Under **Test users**, add **your Gmail address and your wife's**. Only
     test users can sign in.
4. **Create the client ID.** In **Clients** (or **Credentials → Create
   credentials → OAuth client ID**):
   - Application type: **Web application**
   - Name: `Move to France web`
   - **Authorized JavaScript origins:** `https://raemone.github.io`. Also add
     `http://localhost:8765` if you want to run the app on your computer.
   - **Authorized redirect URIs:** `https://raemone.github.io/move/` (with the
     final slash). This lets the app renew your session by itself, so you
     don't sign in every time. Also add `http://localhost:8765/move/` to run
     it on your computer.
   - Click **Create** and copy the **Client ID**. It ends in
     `.apps.googleusercontent.com`.
5. **Put the ID in the app.** In `move/js/config.js`, replace
   `YOUR_CLIENT_ID.apps.googleusercontent.com` with your client ID, then commit
   and merge to `main`. The site redeploys in a couple of minutes. The client ID
   is not a secret: Google only accepts it from the origins you listed.

## First use

1. Open `https://raemone.github.io/move/` and tap **Sign in with Google**.
2. Google shows **"Google hasn't verified this app"**. That is expected for
   your own app in testing mode: choose **Continue**, then allow all the
   requested access. If you untick Gmail, the Mail tab will ask for it again
   later.
3. Tap **Create our planner** and choose where to start:
   - **Our planning sheet** (the default): pick your existing planning sheet,
     e.g. *Back to France: retro planning 2026–2027*. The app finds the task
     table by its column names (Due, Start, Workstream, Task, Owner, Status,
     Date type, Notes; French names work too). It imports every row as a task
     and uses your workstreams as phases. It also adds dated rows from other
     tabs (like *June 2027*) to the calendar, skipping any that repeat a task,
     and takes the move day from a labelled cell such as *Family flight date*.
     Your sheet is only read, never changed: the planner keeps its own copy.
     If you opened your planning sheet itself as the planner (from a link),
     the app offers to set it up instead: it adds its tabs next to yours and
     copies your plan into them, leaving your tabs as they are.
   - **Starter checklist:** about 45 typical tasks dated from your move day.
   - **Empty.**

   You can import from a sheet again later in **Settings → Data → Import tasks
   from a sheet**. Tasks already in the planner (same title) are skipped.
4. Go to **Settings → Who has access**, enter your wife's Google email and tap
   **Share**. She gets edit access to the sheet and the documents folder.
5. She opens the same link and signs in. The app finds the shared planner on
   its own. If it doesn't appear, she can paste the sheet link under **Open one
   from a Google Sheets link**.

Each device remembers the planner you last opened and goes straight to it.

## On your phones and tablets

- **iPhone or iPad (Safari):** open the link, tap **Share → Add to Home
  Screen**.
- **Android (Chrome):** open the link, then **⋮ → Install app** (or **Add to
  Home screen**).

The app then opens full screen like a native app.

## Gmail

- **Label view:** in Gmail, create a label called `Move France` (you can change
  the name in Settings) and apply it to move-related emails, by hand or with a
  filter, e.g. *from:(consulat OR demenageur.example)*. Those emails appear
  under **Mail → Label**.
- **Search:** searches your own Gmail with the usual Gmail syntax
  (`from:`, `has:attachment`, `after:2027/01/01`, …).
- **Save to plan:** links the email to a task and copies its text into the
  sheet, so your wife can read it even though it's in your inbox.
- **Save to Drive:** puts an attachment in the shared Documents folder and
  lists it under Documents, linked to the task you picked.

The app only reads Gmail. It never sends, deletes or changes emails.

## Things to know

- **Staying signed in.** For an app without a server, Google issues one-hour
  sessions. When one has run out, the app gets a new one by itself when you
  open it or come back to it: the page goes to Google and back in a second,
  with nothing to tap. You only see **Sign in** again if you signed out of
  Google in that browser. If a session runs out while you're editing, a
  **Reconnect** button appears instead, so nothing you typed is lost.
- **Testing mode.** Only the test users you listed can sign in. Google can ask
  you to approve access again from time to time; that's normal in testing mode.
  You don't need to publish or verify the app for the two of you.
- **Working at the same time.** Both of you can edit at once. The app writes
  each change to its own row and reloads the other person's changes when you
  come back to the app (or when you tap ↻).
- **Date types.** Tasks keep a date type: Target, Fixed, Tentative or To set.
  When you move a task, the app offers to move the tasks that wait on it, but
  never moves a **Fixed** date (an exam, a tax deadline).
- **Statuses.** To do, To confirm, In progress, Blocked / at risk, Done. When
  you import, statuses such as "Not started", "To confirm", "In progress",
  "At risk" and "Done" are mapped automatically.
- **Deleting documents.** Deleting a document you added also moves the file to
  the Drive trash. A document someone else added is only removed from the app;
  the file stays in Drive.

## If something fails

- **"The Google Sheets API isn't turned on"** (or Drive, or Gmail): the API is
  off in your Google Cloud project. Tap the button in the message, click
  **Enable**, wait a minute, then tap **Try again**.
- **"Google didn't give the app all the access it needs"**: on Google's
  permission screen, each permission has its own checkbox. Tap **Grant access
  again** and tick every box.
- **"Access blocked" or "origin_mismatch" when signing in**: check that
  `https://raemone.github.io` is under **Authorized JavaScript origins** in your
  OAuth client, and that the account is listed under **Test users**.
- **"Error 400: redirect_uri_mismatch"** (in French: *Erreur 400 :
  redirect_uri_mismatch*): the app's address is missing from **Authorized
  redirect URIs** in the OAuth client. Add `https://raemone.github.io/move/`
  exactly, final slash included, and save; Google can take a few minutes to
  apply it. Meanwhile, go back to the app: it switches to signing in through a
  Google window for a day, and **Trouble signing in? Use a Google window** on
  the Sign in screen does the same at any time.

## Running it locally

From the repository root:

```sh
python3 -m http.server 8765
```

Then open <http://localhost:8765/move/?demo> for the demo, or
<http://localhost:8765/move/> to sign in. Signing in locally requires
`http://localhost:8765` in the client's authorized origins.

## Code map

| File | Role |
| --- | --- |
| `index.html`, `css/app.css` | Page and styles (phone first; sidebar from 900 px; dark mode) |
| `js/config.js` | OAuth client ID and scopes |
| `js/google.js` | Google sign-in and the Sheets / Drive / Gmail backend |
| `js/demo.js` | Demo backend with the same interface, stored in the browser |
| `js/store.js` | App state; every change goes through here and is queued to the backend |
| `js/schema.js` | Sheet tabs and columns, phases, statuses |
| `js/seed.js` | Starter checklist and budget |
| `js/importer.js` | Imports an existing planning sheet (column detection, status mapping, key dates) |
| `js/editors.js` | Task, event and budget forms; Google Calendar links |
| `js/views/*.js` | One file per screen |
| `sw.js`, `manifest.webmanifest`, `icons/` | Installable app |
