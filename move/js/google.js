// Google sign-in and the Sheets / Drive / Gmail backend.
import { CONFIG } from './config.js';
import { TABLES, DATE_COLS } from './schema.js';
import { normDate, pmap, b64urlToBytes } from './util.js';

const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
const DRIVE = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me';
const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';

export class AuthRequired extends Error {
  constructor() {
    super('Your Google session has expired.');
    this.name = 'AuthRequired';
  }
}

// ---------------------------------------------------------------- Auth
const LS = {
  token: 'move.token',
  email: 'move.email',
  sheet: 'move.sheetId',
  ready: 'move.readyId', // the planner last confirmed as set up
  flow: 'move.oauth', // a redirect sign-in in progress: {state, route, silent}
  redirectOk: 'move.redirectOk', // a redirect sign-in has worked on this device
  silentAt: 'move.silentAt', // when a silent renewal was last tried
  noRedirect: 'move.noRedirect', // when a redirect sign-in last failed to come back
};
let tokenClient = null;
let auth = JSON.parse(localStorage.getItem(LS.token) || 'null'); // {token, exp, scope}
let waiter = null;

function loadGis() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = resolve;
    s.onerror = () => reject(new Error('Could not load Google sign-in. Check your connection.'));
    document.head.appendChild(s);
  });
}

// ---- Redirect sign-in. Google sends the browser back to the app with a new
// token in the address (#access_token=…). Because it's a normal page visit,
// it can also run silently (prompt=none) when a session has expired: no popup,
// no tap, as long as you're still signed in to Google in this browser.
const redirectUri = () => new URL('./', location.origin + location.pathname).href;

// Redirect sign-in is used unless it failed on this device in the last day.
// If Google refuses it (for example the app's address is missing from
// "Authorized redirect URIs"), Google shows its own error page and never
// comes back; the next time the app opens it notices and uses the popup.
const useRedirect = () => CONFIG.REDIRECT_SIGNIN && Date.now() - Number(localStorage.getItem(LS.noRedirect) || 0) > 24 * 3600e3;

function redirectToGoogle({ prompt, silent = false } = {}) {
  const a = crypto.getRandomValues(new Uint8Array(16));
  const state = [...a].map((b) => b.toString(16).padStart(2, '0')).join('');
  const route = location.hash.startsWith('#/') ? location.hash : '';
  localStorage.setItem(LS.flow, JSON.stringify({ state, route, silent, at: Date.now() }));
  const p = { client_id: CONFIG.CLIENT_ID, redirect_uri: redirectUri(), response_type: 'token', scope: CONFIG.SCOPES.join(' '), include_granted_scopes: 'true', state };
  const hint = localStorage.getItem(LS.email);
  if (hint) p.login_hint = hint;
  if (prompt) p.prompt = prompt;
  location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams(p)}`);
}

// Reads Google's answer when the app opens after a redirect sign-in.
// Returns null (nothing to read), {ok: true} or {error, silent, fallback}.
export function consumeRedirect() {
  const flow = JSON.parse(localStorage.getItem(LS.flow) || 'null');
  if (!/^#(.*&)?(access_token|error)=/.test(location.hash)) {
    if (!flow) return null;
    localStorage.removeItem(LS.flow);
    // We went to Google and came back without an answer: Google refused the
    // redirect and showed an error. Use the popup on this device for a day.
    if (Date.now() - (flow.at || 0) > 30 * 60_000) return null;
    localStorage.setItem(LS.noRedirect, String(Date.now()));
    return { error: 'Google couldn’t finish signing you in that way. Tap Sign in again: Google will open in a window instead.', fallback: true };
  }
  const p = new URLSearchParams(location.hash.slice(1));
  localStorage.removeItem(LS.flow);
  // Take the token out of the address bar and go back to where you were.
  history.replaceState(null, '', location.pathname + location.search + (flow?.route || ''));
  if (!flow || p.get('state') !== flow.state) return { error: 'Sign-in didn’t complete. Please try again.' };
  if (p.get('error')) {
    const why = p.get('error') === 'access_denied' ? 'Sign-in was cancelled.' : `Google sign-in failed (${p.get('error')}).`;
    return { error: why, silent: flow.silent };
  }
  auth = { token: p.get('access_token'), exp: Date.now() + (Number(p.get('expires_in')) || 3600) * 1000, scope: p.get('scope') || '' };
  localStorage.setItem(LS.token, JSON.stringify(auth));
  localStorage.setItem(LS.redirectOk, '1');
  localStorage.removeItem(LS.silentAt);
  return { ok: true };
}

// Renews an expired (or nearly expired) session without asking anything.
// Returns false when it can't: never signed in here, redirect sign-in not
// proven on this device yet, or a silent try just failed (then Google needs
// the person, e.g. they signed out of Google, and the Sign in screen shows).
export function trySilentSignIn() {
  if (!useRedirect() || !localStorage.getItem(LS.email) || !localStorage.getItem(LS.redirectOk)) return false;
  if (Date.now() - Number(localStorage.getItem(LS.silentAt) || 0) < 5 * 60_000) return false;
  localStorage.setItem(LS.silentAt, String(Date.now()));
  redirectToGoogle({ prompt: 'none', silent: true });
  return true;
}

export const tokenExpiresIn = () => (auth ? auth.exp - Date.now() : 0);

// Google's popup sign-in is always loaded, as the fallback to the redirect.
// With the redirect in use it loads in the background, so opening the app
// never waits on it.
let gisReady = null;
export async function initAuth() {
  gisReady ||= initGis().catch((e) => {
    gisReady = null;
    throw e;
  });
  if (useRedirect()) return void gisReady.catch(() => {});
  await gisReady;
}

async function initGis() {
  await loadGis();
  tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: CONFIG.CLIENT_ID,
    scope: CONFIG.SCOPES.join(' '),
    callback: (resp) => {
      const w = waiter;
      waiter = null;
      if (resp.error) return w?.reject(new Error(resp.error_description || resp.error));
      auth = { token: resp.access_token, exp: Date.now() + (Number(resp.expires_in) || 3600) * 1000, scope: resp.scope };
      localStorage.setItem(LS.token, JSON.stringify(auth));
      w?.resolve(auth);
    },
    error_callback: (err) => {
      const w = waiter;
      waiter = null;
      w?.reject(new Error(err?.type === 'popup_closed' ? 'Sign-in window closed.' : err?.message || 'Sign-in failed.'));
    },
  });
}

export const isSignedIn = () => !!auth && Date.now() < auth.exp - 60_000;
export const hasGmail = () => !!auth?.scope?.includes(GMAIL_SCOPE);

// Google's consent screen lets people untick each permission. The app can't
// work without Sheets and Drive, so it checks for them after sign-in.
const REQUIRED = {
  'https://www.googleapis.com/auth/spreadsheets': 'Google Sheets',
  'https://www.googleapis.com/auth/drive': 'Google Drive',
};
export const missingScopes = () => (auth ? Object.entries(REQUIRED).filter(([s]) => !auth.scope?.split(' ').includes(s)).map(([, n]) => n) : []);

// Turns Google's error replies into something that says what to do.
// e.kind: 'api_disabled' (with e.apiName and e.fixUrl) or 'scope'.
function explainError(status, body) {
  const msg = body?.message || `${status}`;
  const details = body?.details || [];
  const info = details.find((d) => d.reason) || {};
  const legacy = body?.errors?.[0]?.reason || '';
  const e = new Error(msg);
  e.status = status;
  if (info.reason === 'SERVICE_DISABLED' || legacy === 'accessNotConfigured' || /has not been used in project|it is disabled/i.test(msg)) {
    const service = info.metadata?.service || /([a-z]+)\.googleapis\.com/.exec(msg)?.[0] || '';
    const names = { 'sheets.googleapis.com': 'Google Sheets API', 'drive.googleapis.com': 'Google Drive API', 'gmail.googleapis.com': 'Gmail API' };
    e.kind = 'api_disabled';
    e.apiName = names[service] || 'a Google API';
    e.fixUrl = info.metadata?.activationUrl || /https:\/\/console\.developers\.google\.com\/\S+?(?=\s|$)/.exec(msg)?.[0] || 'https://console.cloud.google.com/apis/library';
    e.message = `The ${e.apiName} isn’t turned on in your Google Cloud project. Turn it on, wait a minute, then try again.`;
  } else if (info.reason === 'ACCESS_TOKEN_SCOPE_INSUFFICIENT' || legacy === 'insufficientPermissions' || /insufficient authentication scopes/i.test(msg)) {
    e.kind = 'scope';
    e.message = 'Google didn’t give the app all the access it needs. Sign in again and tick every box on Google’s permission screen.';
  } else if (status === 404) {
    e.message = 'That file wasn’t found, or this Google account can’t open it.';
  } else if (status === 403 && /permission/i.test(msg)) {
    e.message = 'This Google account doesn’t have access to that file.';
  }
  return e;
}

// Must be called from a click/tap: it opens Google's pop-up (or, by
// default, goes to Google and back). `popup` forces the pop-up.
export function signIn({ consent = false, popup = false } = {}) {
  if (!popup && useRedirect()) {
    redirectToGoogle({ prompt: consent ? 'consent' : undefined });
    return new Promise(() => {}); // the page is leaving for Google
  }
  if (!tokenClient) {
    initAuth().catch(() => {});
    return Promise.reject(new Error('Google’s sign-in window is still loading. Tap again in a moment.'));
  }
  return new Promise((resolve, reject) => {
    waiter = { resolve, reject };
    tokenClient.requestAccessToken({
      prompt: consent ? 'consent' : '',
      login_hint: localStorage.getItem(LS.email) || undefined,
    });
  });
}

export function signOut() {
  if (auth?.token) {
    fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: `token=${encodeURIComponent(auth.token)}` }).catch(() => {});
  }
  auth = null;
  [LS.token, LS.email, LS.redirectOk, LS.silentAt, LS.flow, LS.ready, LS.noRedirect].forEach((k) => localStorage.removeItem(k));
}

async function gfetch(url, { method = 'GET', body, headers = {}, raw = false } = {}) {
  if (!isSignedIn()) throw new AuthRequired();
  const isJson = body && !(body instanceof Blob) && typeof body === 'object';
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, {
      method,
      headers: { Authorization: `Bearer ${auth.token}`, ...(isJson ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: isJson ? JSON.stringify(body) : body,
    });
    if (res.status === 401) {
      auth = null;
      localStorage.removeItem(LS.token);
      throw new AuthRequired();
    }
    if ((res.status === 429 || res.status >= 500) && attempt < 3) {
      await new Promise((r) => setTimeout(r, 800 * 2 ** attempt));
      continue;
    }
    if (!res.ok) {
      let body = null;
      try {
        body = (await res.json()).error;
      } catch {}
      throw explainError(res.status, body);
    }
    if (raw) return res;
    if (res.status === 204) return null;
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }
}

const qs = (o) =>
  new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString();

function colLetter(n) {
  let s = '';
  for (n += 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

const quoteSheet = (title) => `'${title.replace(/'/g, "''")}'`;

// ---------------------------------------------------------------- Backend
export class GoogleBackend {
  constructor() {
    this.kind = 'google';
    this.sheetId = localStorage.getItem(LS.sheet) || '';
    this.sheetIds = {}; // sheet title -> numeric sheetId
    this.headers = {}; // table -> header row
  }

  async getUser() {
    const u = await gfetch('https://openidconnect.googleapis.com/v1/userinfo');
    localStorage.setItem(LS.email, u.email);
    return { email: u.email, name: u.name || u.email, picture: u.picture || '' };
  }

  // ---- Finding, creating and opening the planner
  async findPlanners() {
    const q = "properties has { key='movePlanner' and value='sheet' } and trashed=false";
    const r = await gfetch(`${DRIVE}/files?${qs({ q, fields: 'files(id,name,modifiedTime,owners(displayName,emailAddress))', pageSize: 20 })}`);
    return r.files || [];
  }

  forget() {
    this.sheetId = '';
    localStorage.removeItem(LS.sheet);
  }

  // Is this spreadsheet already a planner? It is once its Settings tab has
  // rows. (A sheet opened from a link may not be.)
  async plannerInfo(id) {
    if (localStorage.getItem(LS.ready) === id) return { id, ready: true };
    const meta = await gfetch(`${SHEETS}/${id}?fields=properties.title,sheets.properties.title`);
    let ready = false;
    if (meta.sheets.some((x) => x.properties.title === TABLES.settings.sheet)) {
      const r = await gfetch(`${SHEETS}/${id}/values/${encodeURIComponent(`${quoteSheet(TABLES.settings.sheet)}!A2:A`)}`);
      ready = !!r.values?.length;
    }
    if (ready) localStorage.setItem(LS.ready, id);
    return { id, title: meta.properties.title, ready };
  }

  // Makes an existing spreadsheet the planner. The app's tabs go next to the
  // sheet's own tabs, which are left as they are.
  async setupPlanner(id, seed, settings) {
    await this.open(id);
    const folders = await this.ensureFolders(id);
    for (const table of ['tasks', 'events', 'budget']) await this.saveRows(table, seed[table] || []);
    await this.saveRows('settings', Object.entries({ ...settings, ...folders }).map(([key, value]) => ({ key, value: String(value ?? '') })));
    localStorage.setItem(LS.ready, id);
  }

  // Gives the planner a Drive folder (the one it's in, or a new one if it sits
  // loose in My Drive) with a Documents subfolder, and tags the sheet so the
  // app finds it on every device and for everyone it's shared with.
  async ensureFolders(id) {
    const FOLDER = 'application/vnd.google-apps.folder';
    const f = await gfetch(`${DRIVE}/files/${id}?fields=parents,properties,capabilities(canEdit)`);
    const myDrive = (await gfetch(`${DRIVE}/files/root?fields=id`)).id;
    let root = f.parents?.[0];
    const patch = {};
    const move = {};
    if (!root || root === myDrive) {
      root = (await gfetch(`${DRIVE}/files?fields=id`, { method: 'POST', body: { name: CONFIG.ROOT_FOLDER, mimeType: FOLDER, properties: { movePlanner: 'root' } } })).id;
      Object.assign(move, { addParents: root, removeParents: (f.parents || []).join(',') });
    }
    if (f.properties?.movePlanner !== 'sheet' && f.capabilities?.canEdit) patch.properties = { movePlanner: 'sheet' };
    if (patch.properties || move.addParents) await gfetch(`${DRIVE}/files/${id}?${qs({ ...move, fields: 'id' })}`, { method: 'PATCH', body: patch });
    const q = `'${root}' in parents and name='${CONFIG.DOCS_FOLDER}' and mimeType='${FOLDER}' and trashed=false`;
    let docs = (await gfetch(`${DRIVE}/files?${qs({ q, fields: 'files(id)' })}`)).files?.[0]?.id;
    if (!docs) docs = (await gfetch(`${DRIVE}/files?fields=id`, { method: 'POST', body: { name: CONFIG.DOCS_FOLDER, mimeType: FOLDER, parents: [root] } })).id;
    return { root_folder_id: root, docs_folder_id: docs };
  }

  async createPlanner(seed, settings) {
    const root = await gfetch(`${DRIVE}/files?fields=id`, {
      method: 'POST',
      body: { name: CONFIG.ROOT_FOLDER, mimeType: 'application/vnd.google-apps.folder', properties: { movePlanner: 'root' } },
    });
    const docs = await gfetch(`${DRIVE}/files?fields=id`, {
      method: 'POST',
      body: { name: CONFIG.DOCS_FOLDER, mimeType: 'application/vnd.google-apps.folder', parents: [root.id] },
    });
    const ss = await gfetch(SHEETS, {
      method: 'POST',
      body: {
        properties: { title: CONFIG.SHEET_TITLE },
        sheets: Object.values(TABLES).map((t) => ({ properties: { title: t.sheet, gridProperties: { frozenRowCount: 1 } } })),
      },
    });
    // Move the sheet into the shared folder and tag it so the app can find it.
    const meta = await gfetch(`${DRIVE}/files/${ss.spreadsheetId}?fields=parents`);
    await gfetch(
      `${DRIVE}/files/${ss.spreadsheetId}?${qs({ addParents: root.id, removeParents: (meta.parents || []).join(','), fields: 'id' })}`,
      { method: 'PATCH', body: { properties: { movePlanner: 'sheet' } } },
    );

    const allSettings = { ...settings, root_folder_id: root.id, docs_folder_id: docs.id };
    const rows = {
      tasks: seed.tasks,
      events: seed.events,
      budget: seed.budget,
      documents: [],
      emails: [],
      settings: Object.entries(allSettings).map(([key, value]) => ({ key, value })),
    };
    const data = Object.entries(TABLES).map(([name, t]) => ({
      range: `${quoteSheet(t.sheet)}!A1`,
      values: [t.cols, ...rows[name].map((r) => t.cols.map((c) => r[c] ?? ''))],
    }));
    await gfetch(`${SHEETS}/${ss.spreadsheetId}/values:batchUpdate`, {
      method: 'POST',
      body: { valueInputOption: 'RAW', data },
    });
    // Bold header row on each tab.
    await gfetch(`${SHEETS}/${ss.spreadsheetId}:batchUpdate`, {
      method: 'POST',
      body: {
        requests: ss.sheets.map((s) => ({
          repeatCell: {
            range: { sheetId: s.properties.sheetId, startRowIndex: 0, endRowIndex: 1 },
            cell: { userEnteredFormat: { textFormat: { bold: true } } },
            fields: 'userEnteredFormat.textFormat.bold',
          },
        })),
      },
    });
    await this.open(ss.spreadsheetId);
    localStorage.setItem(LS.ready, ss.spreadsheetId);
    return ss.spreadsheetId;
  }

  async open(id) {
    const meta = await gfetch(`${SHEETS}/${id}?fields=properties.title,sheets.properties(sheetId,title)`);
    this.sheetId = id;
    this.title = meta.properties.title;
    localStorage.setItem(LS.sheet, id);
    this.sheetIds = Object.fromEntries(meta.sheets.map((s) => [s.properties.title, s.properties.sheetId]));
    // Add any tab a newer version of the app expects.
    const missing = Object.values(TABLES).filter((t) => !(t.sheet in this.sheetIds));
    if (missing.length) {
      const r = await gfetch(`${SHEETS}/${id}:batchUpdate`, {
        method: 'POST',
        body: { requests: missing.map((t) => ({ addSheet: { properties: { title: t.sheet, gridProperties: { frozenRowCount: 1 } } } })) },
      });
      r.replies.forEach((rep) => (this.sheetIds[rep.addSheet.properties.title] = rep.addSheet.properties.sheetId));
      await gfetch(`${SHEETS}/${id}/values:batchUpdate`, {
        method: 'POST',
        body: { valueInputOption: 'RAW', data: missing.map((t) => ({ range: `${quoteSheet(t.sheet)}!A1`, values: [t.cols] })) },
      });
    }
    return meta.properties.title;
  }

  sheetUrl() {
    return `https://docs.google.com/spreadsheets/d/${this.sheetId}/edit`;
  }

  // ---- Reading another spreadsheet (to import an existing plan)
  async listSpreadsheets() {
    const q = "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false";
    const r = await gfetch(`${DRIVE}/files?${qs({ q, orderBy: 'modifiedTime desc', pageSize: 40, fields: 'files(id,name,modifiedTime,properties)' })}`);
    return (r.files || []).filter((f) => f.properties?.movePlanner !== 'sheet' && f.id !== this.sheetId);
  }

  async readSpreadsheet(id) {
    const meta = await gfetch(`${SHEETS}/${id}?fields=properties.title,sheets.properties(title,sheetType)`);
    // Only grid tabs hold cells (a chart on its own tab has none). A range
    // that is just the tab's name reads all of it, whatever its size.
    const titles = meta.sheets.filter((s) => (s.properties.sheetType || 'GRID') === 'GRID').map((s) => s.properties.title);
    if (!titles.length) return { title: meta.properties.title, tabs: [] };
    const ranges = titles.map((t) => `ranges=${encodeURIComponent(quoteSheet(t))}`).join('&');
    const r = await gfetch(`${SHEETS}/${id}/values:batchGet?${ranges}&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`);
    return { title: meta.properties.title, tabs: titles.map((t, i) => ({ title: t, values: r.valueRanges[i].values || [] })) };
  }

  // ---- Reading and writing rows
  async loadAll() {
    const names = Object.keys(TABLES);
    const ranges = names.map((n) => quoteSheet(TABLES[n].sheet));
    const r = await gfetch(
      `${SHEETS}/${this.sheetId}/values:batchGet?${ranges.map((x) => `ranges=${encodeURIComponent(x)}`).join('&')}&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`,
    );
    const out = {};
    names.forEach((name, i) => {
      const values = r.valueRanges[i].values || [];
      const header = (values[0] || []).map((h) => String(h).trim());
      // Columns the app needs but the sheet lacks are added on the next write.
      this.headers[name] = header.length ? header : TABLES[name].cols;
      out[name] = values
        .slice(1)
        .filter((row) => row[0] !== undefined && row[0] !== '')
        .map((row) => {
          const o = {};
          header.forEach((h, j) => {
            const v = row[j] ?? '';
            o[h] = DATE_COLS.has(h) ? normDate(v) : typeof v === 'number' && h !== 'amount' && h !== 'size' ? String(v) : v;
          });
          return o;
        });
    });
    const settings = Object.fromEntries(out.settings.map((s) => [s.key, String(s.value ?? '')]));
    delete out.settings;
    return { data: out, settings };
  }

  async ensureHeader(table) {
    const t = TABLES[table];
    let header = this.headers[table];
    if (!header) {
      const r = await gfetch(`${SHEETS}/${this.sheetId}/values/${encodeURIComponent(`${quoteSheet(t.sheet)}!1:1`)}`);
      header = (r.values?.[0] || []).map(String);
    }
    const missing = t.cols.filter((c) => !header.includes(c));
    if (missing.length || !header.length) {
      header = [...header, ...missing];
      await gfetch(`${SHEETS}/${this.sheetId}/values/${encodeURIComponent(`${quoteSheet(t.sheet)}!A1`)}?valueInputOption=RAW`, {
        method: 'PUT',
        body: { values: [header] },
      });
    }
    this.headers[table] = header;
    return header;
  }

  async readIds(table) {
    const t = TABLES[table];
    const r = await gfetch(`${SHEETS}/${this.sheetId}/values/${encodeURIComponent(`${quoteSheet(t.sheet)}!A:A`)}?valueRenderOption=UNFORMATTED_VALUE`);
    return (r.values || []).map((v) => String(v[0] ?? ''));
  }

  // Upserts rows by their column-A key. Re-reads the ids first so concurrent
  // edits by the other person never overwrite the wrong row.
  async saveRows(table, rows) {
    if (!rows.length) return;
    const t = TABLES[table];
    const key = t.cols[0];
    const header = await this.ensureHeader(table);
    const ids = await this.readIds(table);
    const last = colLetter(header.length - 1);
    const updates = [];
    const appends = [];
    for (const row of rows) {
      const values = header.map((h) => (row[h] === undefined ? '' : row[h]));
      const idx = ids.indexOf(String(row[key]));
      if (idx > 0) updates.push({ range: `${quoteSheet(t.sheet)}!A${idx + 1}:${last}${idx + 1}`, values: [values] });
      else appends.push(values);
    }
    if (updates.length) {
      await gfetch(`${SHEETS}/${this.sheetId}/values:batchUpdate`, {
        method: 'POST',
        body: { valueInputOption: 'RAW', data: updates },
      });
    }
    if (appends.length) {
      await gfetch(
        `${SHEETS}/${this.sheetId}/values/${encodeURIComponent(`${quoteSheet(t.sheet)}!A1`)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
        { method: 'POST', body: { values: appends } },
      );
    }
  }

  async deleteRows(table, keys) {
    const t = TABLES[table];
    const ids = await this.readIds(table);
    const idxs = keys.map((k) => ids.indexOf(String(k))).filter((i) => i > 0).sort((a, b) => b - a);
    if (!idxs.length) return;
    await gfetch(`${SHEETS}/${this.sheetId}:batchUpdate`, {
      method: 'POST',
      body: {
        requests: idxs.map((i) => ({
          deleteDimension: { range: { sheetId: this.sheetIds[t.sheet], dimension: 'ROWS', startIndex: i, endIndex: i + 1 } },
        })),
      },
    });
  }

  // ---- Drive files
  async uploadFile(blob, name, mimeType, folderId) {
    const meta = { name, parents: folderId ? [folderId] : undefined, mimeType: mimeType || undefined };
    const fields = 'id,name,mimeType,size';
    if (blob.size <= 4 * 1024 * 1024) {
      const boundary = 'move' + Math.random().toString(36).slice(2);
      const body = new Blob([
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n`,
        `--${boundary}\r\nContent-Type: ${mimeType || 'application/octet-stream'}\r\n\r\n`,
        blob,
        `\r\n--${boundary}--`,
      ]);
      return gfetch(`${UPLOAD}/files?uploadType=multipart&fields=${fields}`, {
        method: 'POST',
        body,
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      });
    }
    // Large files (phone scans, videos): resumable upload.
    const start = await gfetch(`${UPLOAD}/files?uploadType=resumable&fields=${fields}`, {
      method: 'POST',
      body: meta,
      headers: { 'X-Upload-Content-Type': mimeType || 'application/octet-stream' },
      raw: true,
    });
    const loc = start.headers.get('Location');
    if (!loc) throw new Error('Drive did not accept the upload.');
    const res = await fetch(loc, { method: 'PUT', body: blob });
    if (!res.ok) throw new Error(`Upload failed (${res.status}).`);
    return res.json();
  }

  async getFileBlob(fileId, mimeType = '') {
    const url = mimeType.startsWith('application/vnd.google-apps.')
      ? `${DRIVE}/files/${fileId}/export?mimeType=application/pdf`
      : `${DRIVE}/files/${fileId}?alt=media&supportsAllDrives=true`;
    const res = await gfetch(url, { raw: true });
    return res.blob();
  }

  async trashFile(fileId) {
    try {
      await gfetch(`${DRIVE}/files/${fileId}`, { method: 'PATCH', body: { trashed: true } });
    } catch (e) {
      // Only the file's owner can trash it; the record is removed regardless.
      if (e.status !== 403) throw e;
    }
  }

  fileUrl(fileId) {
    return `https://drive.google.com/file/d/${fileId}/view`;
  }

  folderUrl(folderId) {
    return `https://drive.google.com/drive/folders/${folderId}`;
  }

  // ---- Sharing (the root folder holds the sheet and the documents)
  async listAccess(folderId) {
    const r = await gfetch(`${DRIVE}/files/${folderId}/permissions?fields=permissions(id,emailAddress,role,displayName,type)`);
    return r.permissions || [];
  }

  async share(folderId, email) {
    await gfetch(`${DRIVE}/files/${folderId}/permissions?${qs({ sendNotificationEmail: 'true', emailMessage: 'I shared our Move to France planner with you.' })}`, {
      method: 'POST',
      body: { type: 'user', role: 'writer', emailAddress: email },
    });
    // The sheet sits in the folder and inherits access, but share it directly
    // too so it also shows in "Shared with me".
    await gfetch(`${DRIVE}/files/${this.sheetId}/permissions?sendNotificationEmail=false`, {
      method: 'POST',
      body: { type: 'user', role: 'writer', emailAddress: email },
    }).catch(() => {});
  }

  // ---- Gmail (read-only, the signed-in person's own mailbox)
  async mailSearch(q, pageToken) {
    if (!hasGmail()) throw Object.assign(new Error('Gmail access was not granted.'), { gmail: true });
    const r = await gfetch(`${GMAIL}/messages?${qs({ q, maxResults: 20, pageToken })}`);
    const msgs = await pmap(
      r.messages || [],
      (m) => gfetch(`${GMAIL}/messages/${m.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`),
      6,
    );
    return {
      messages: msgs.map((m) => {
        const h = headerMap(m.payload?.headers);
        return { id: m.id, threadId: m.threadId, subject: h.subject || '(no subject)', from: h.from || '', date: internalDate(m), snippet: decodeEntities(m.snippet || '') };
      }),
      nextPageToken: r.nextPageToken,
    };
  }

  async mailGet(id) {
    const m = await gfetch(`${GMAIL}/messages/${id}?format=full`);
    const h = headerMap(m.payload?.headers);
    const out = { id: m.id, threadId: m.threadId, subject: h.subject || '(no subject)', from: h.from || '', to: h.to || '', date: internalDate(m), text: '', html: '', attachments: [] };
    const walk = (p) => {
      if (!p) return;
      const ph = headerMap(p.headers);
      const charset = /charset="?([^";]+)/i.exec(ph['content-type'] || '')?.[1] || 'utf-8';
      if (p.filename && (p.body?.attachmentId || p.body?.data)) {
        out.attachments.push({ filename: p.filename, mimeType: p.mimeType, size: p.body.size, attachmentId: p.body.attachmentId, data: p.body.data });
      } else if (p.mimeType === 'text/plain' && p.body?.data && !out.text) {
        out.text = decodeText(p.body.data, charset);
      } else if (p.mimeType === 'text/html' && p.body?.data && !out.html) {
        out.html = decodeText(p.body.data, charset);
      }
      (p.parts || []).forEach(walk);
    };
    walk(m.payload);
    return out;
  }

  async mailAttachment(messageId, att) {
    let data = att.data;
    if (!data) data = (await gfetch(`${GMAIL}/messages/${messageId}/attachments/${att.attachmentId}`)).data;
    return new Blob([b64urlToBytes(data)], { type: att.mimeType || 'application/octet-stream' });
  }

  gmailUrl(msg, email) {
    return `https://mail.google.com/mail/?authuser=${encodeURIComponent(email || '')}#all/${msg.threadId || msg.id}`;
  }
}

function headerMap(headers = []) {
  const o = {};
  for (const h of headers) o[h.name.toLowerCase()] = h.value;
  return o;
}

function internalDate(m) {
  return m.internalDate ? new Date(Number(m.internalDate)).toISOString() : '';
}

function decodeText(data, charset) {
  try {
    return new TextDecoder(charset).decode(b64urlToBytes(data));
  } catch {
    return new TextDecoder().decode(b64urlToBytes(data));
  }
}

function decodeEntities(s) {
  const t = document.createElement('textarea');
  t.innerHTML = s;
  return t.value;
}
