// Boot, sign-in, choosing or creating the planner, and the app shell.
import { CONFIG, isConfigured } from './config.js';
import { S, onChange, reload, setErrorHandler, saveSettings } from './store.js';
import { GoogleBackend, AuthRequired, initAuth, isSignedIn, signIn, signOut, missingScopes, consumeRedirect, trySilentSignIn, tokenExpiresIn } from './google.js';
import { DemoBackend, demoSeed, demoSettings } from './demo.js';
import { buildSeed } from './seed.js';
import { mountImportPicker } from './importer.js';
import { SETTING_DEFAULTS } from './schema.js';
import { esc, addDays, today, diffDays, firstName } from './util.js';
import { ICONS, toast, formValues, errorBox } from './ui.js';
import * as home from './views/home.js';
import * as tasks from './views/tasks.js';
import * as calendar from './views/calendar.js';
import * as timeline from './views/timeline.js';
import * as budget from './views/budget.js';
import * as docs from './views/docs.js';
import * as mail from './views/mail.js';
import * as settings from './views/settings.js';

const ROUTES = {
  home: { view: home, label: 'Home', icon: 'home' },
  tasks: { view: tasks, label: 'Tasks', icon: 'tasks' },
  calendar: { view: calendar, label: 'Calendar', icon: 'calendar' },
  timeline: { view: timeline, label: 'Timeline', icon: 'timeline' },
  budget: { view: budget, label: 'Budget', icon: 'budget' },
  docs: { view: docs, label: 'Docs', icon: 'docs' },
  mail: { view: mail, label: 'Mail', icon: 'mail' },
  settings: { view: settings, label: 'Settings', icon: 'settings', hidden: true },
};

const root = document.getElementById('app');
const DEMO_KEY = 'move.mode';
const isDemo = () => new URLSearchParams(location.search).has('demo') || localStorage.getItem(DEMO_KEY) === 'demo';

// ---------------------------------------------------------------- Screens
function screen(html) {
  root.innerHTML = `<div class="screen"><div class="screen-card">
    <div class="brand"><span class="flag"><i></i><i></i><i></i></span><b>Move to France</b></div>
    ${html}</div></div>`;
  return root;
}

// A session ran out mid-use: renew it silently if nothing is being saved or
// edited, otherwise ask with the Reconnect banner.
function reauth() {
  if (!S.pending && !document.querySelector('dialog[open]') && trySilentSignIn()) return;
  showReconnect();
}

function showError(e) {
  if (e instanceof AuthRequired) return reauth();
  console.error(e);
  if (!e?.kind) return toast(e?.message || 'Something went wrong.', { error: true });
  // Errors with a known fix get a banner with the fix as a button.
  document.querySelector('.error-banner')?.remove();
  {
    const bar = document.createElement('div');
    bar.className = 'reconnect error-banner';
    bar.innerHTML = `${errorBox(e)}<button class="icon-btn" aria-label="Dismiss">${ICONS.x}</button>`;
    bar.querySelector('.icon-btn').onclick = () => bar.remove();
    document.body.appendChild(bar);
  }
}

// "Grant access again": ask Google for every permission, then start over.
document.addEventListener('click', async (ev) => {
  if (!ev.target.closest('[data-regrant]')) return;
  try {
    await signIn({ consent: true });
    location.reload();
  } catch (e) {
    toast(e.message, { error: true });
  }
});

function missingAccessScreen(names) {
  screen(`
    <h1>One more step</h1>
    <p>Google didn’t give the app access to <b>${esc(names.join(' and '))}</b>. On Google’s permission screen, each permission has its own checkbox: tick them all, including Gmail if you want the Mail tab.</p>
    <div class="btn-col">
      <button class="btn btn-primary btn-lg" data-regrant>Grant access again</button>
      <button class="btn btn-ghost" data-out>Sign out</button>
    </div>`);
  root.querySelector('[data-out]').onclick = doSignOut;
}
setErrorHandler(showError);
window.addEventListener('unhandledrejection', (ev) => {
  if (ev.reason?.handled) return ev.preventDefault();
  if (ev.reason instanceof AuthRequired) {
    ev.preventDefault();
    showReconnect();
  }
});

function showReconnect() {
  if (document.getElementById('reconnect')) return;
  const bar = document.createElement('div');
  bar.id = 'reconnect';
  bar.className = 'reconnect';
  bar.innerHTML = `<span>Your Google session expired.</span><button class="btn btn-primary btn-sm">Reconnect</button>`;
  bar.querySelector('button').onclick = async () => {
    try {
      await signIn();
      bar.remove();
      await reload();
      toast('Reconnected.');
    } catch (e) {
      toast(e.message, { error: true });
    }
  };
  document.body.appendChild(bar);
}

function setupRequiredScreen() {
  screen(`
    <h1>Almost there</h1>
    <p>The app needs a Google OAuth client ID before you can sign in. Follow the setup guide (about 10 minutes), then paste the ID into <code>move/js/config.js</code>.</p>
    <div class="btn-col">
      <a class="btn btn-primary" href="https://github.com/raemone/raemone.github.io/blob/main/move/SETUP.md" target="_blank" rel="noopener">Open the setup guide</a>
      <button class="btn" data-demo>Try the demo meanwhile</button>
    </div>`);
  root.querySelector('[data-demo]').onclick = startDemo;
}

function signInScreen(msg = '') {
  screen(`
    <h1>Sign in</h1>
    <p>Sign in with the Google account that holds your planner. The app reads and writes your planner sheet and Drive folder, and reads your Gmail (read-only).</p>
    ${msg ? `<p class="error">${esc(msg)}</p>` : ''}
    <div class="btn-col">
      <button class="btn btn-primary btn-lg" data-signin>${googleG()}<span>Sign in with Google</span></button>
      ${CONFIG.REDIRECT_SIGNIN ? '<button class="btn btn-ghost btn-sm" data-popup>Trouble signing in? Use a Google window</button>' : ''}
      <button class="btn btn-ghost" data-demo>Try the demo instead</button>
    </div>`);
  const go = (opts) => async () => {
    try {
      await signIn(opts);
      await afterSignIn();
    } catch (e) {
      signInScreen(e.message);
    }
  };
  root.querySelector('[data-signin]').onclick = go({});
  const pop = root.querySelector('[data-popup]');
  if (pop) pop.onclick = go({ popup: true });
  root.querySelector('[data-demo]').onclick = startDemo;
}

async function chooseScreen() {
  screen('<div class="spinner"></div>');
  let found = [];
  try {
    found = await S.backend.findPlanners();
  } catch (e) {
    if (e instanceof AuthRequired) return signInScreen();
    showError(e);
  }
  if (found.length === 1 && !chooseScreen.forced) return openPlanner(found[0].id);
  screen(`
    <h1>Hi ${esc(firstName(S.user.name))}</h1>
    ${
      found.length
        ? `<p>Open a planner:</p><div class="list">${found
            .map((f) => `<button class="item" data-open="${esc(f.id)}"><span class="item-ico">${ICONS.docs}</span><span class="item-main"><b>${esc(f.name)}</b><small>${esc(f.owners?.[0]?.displayName || '')}</small></span></button>`)
            .join('')}</div><p class="muted small">Or start a new one:</p>`
        : `<p>No planner yet. If your wife already created one, ask her to share it from <b>Settings → Who has access</b>, then reload this page. Otherwise, create it now:</p>`
    }
    <div class="btn-col">
      <button class="btn btn-primary" data-create>${ICONS.plus}<span>Create our planner</span></button>
      <details><summary class="muted small">Open one from a Google Sheets link</summary>
        <div class="filters"><input class="grow" data-link placeholder="https://docs.google.com/spreadsheets/d/…"><button class="btn" data-open-link>Open</button></div>
      </details>
      <button class="btn btn-ghost" data-out>Sign out</button>
    </div>`);
  root.querySelectorAll('[data-open]').forEach((b) => (b.onclick = () => openPlanner(b.dataset.open)));
  root.querySelector('[data-create]').onclick = createScreen;
  root.querySelector('[data-open-link]').onclick = () => {
    const id = /\/d\/([\w-]{20,})/.exec(root.querySelector('[data-link]').value)?.[1] || root.querySelector('[data-link]').value.trim();
    if (id) openPlanner(id);
  };
  root.querySelector('[data-out]').onclick = doSignOut;
}

// With `target` ({id, title}), sets up that existing spreadsheet as the
// planner instead of creating a new one.
function createScreen(target = null) {
  if (target?.target) target = null; // called as a click handler
  screen(`
    ${
      target
        ? `<h1>Set up your planner</h1>
    <p class="muted">The app will use <b>${esc(target.title)}</b> as your planner. It adds its own tabs (Tasks, Events, Budget, Documents, Emails, Settings) and fills them from what you pick below. Your own tabs aren’t changed.</p>`
        : `<h1>Create your planner</h1>
    <p class="muted">This creates a <b>${esc(CONFIG.ROOT_FOLDER)}</b> folder in your Google Drive with the planner sheet and a Documents folder.</p>`
    }
    <div class="field"><span>Start from</span>
      <div class="seg seg-col" role="radiogroup">
        <label><input type="radio" name="origin" value="sheet" checked><span>Our planning sheet</span></label>
        <label><input type="radio" name="origin" value="seed"><span>Starter checklist</span></label>
        <label><input type="radio" name="origin" value="empty"><span>Empty</span></label>
      </div>
    </div>
    <div data-import></div>
    <p class="muted small" data-seed-note hidden>About 45 typical tasks for a move back to France, dated from your move day. Edit or delete whatever doesn’t apply.</p>
    <div data-form>
      <label class="field"><span>Move day (flight date)</span><input type="date" name="move_date" required value="${esc(addDays(today(), 150))}"></label>
      <div class="grid2">
        <label class="field"><span>Leaving from</span><input name="from_city" placeholder="City"></label>
        <label class="field"><span>Moving to</span><input name="to_city" placeholder="City in France"></label>
      </div>
      <div class="grid2">
        <label class="field"><span>Starting budget</span><input type="number" name="start_budget" value="30000"></label>
        <label class="field"><span>Currency</span><select name="budget_currency"><option>EUR</option><option>USD</option></select></label>
      </div>
      <label class="check"><input type="checkbox" name="budget_seed" data-budget-seed> Add starter budget estimates (movers, flights, deposit…)</label>
    </div>
    <div class="btn-col">
      <button class="btn btn-primary btn-lg" data-go>${target ? 'Set up' : 'Create'}</button>
      <button class="btn btn-ghost" data-back>Back</button>
    </div>`);
  const moveInput = root.querySelector('[name=move_date]');
  let picker = null;
  const setOrigin = (o) => {
    const imp = root.querySelector('[data-import]');
    root.querySelector('[data-seed-note]').hidden = o !== 'seed';
    root.querySelector('[data-budget-seed]').checked = o === 'seed';
    if (o === 'sheet') {
      imp.hidden = false;
      if (!picker) picker = mountImportPicker(imp, { onMoveDate: (d) => (moveInput.value = d), include: target });
    } else imp.hidden = true;
  };
  root.querySelectorAll('[name=origin]').forEach((r) => (r.onchange = () => setOrigin(r.value)));
  setOrigin('sheet');

  root.querySelector('[data-back]').onclick = () => {
    if (target) S.backend.forget();
    chooseScreen.forced = true;
    chooseScreen();
  };
  root.querySelector('[data-go]').onclick = async () => {
    const origin = root.querySelector('[name=origin]:checked').value;
    const v = formValues(root.querySelector('[data-form]'));
    if (!v.move_date) return toast('Pick the move date.', { error: true });
    const imported = origin === 'sheet' ? picker?.result() : null;
    if (origin === 'sheet' && !imported) return toast('Pick a sheet with a task list, or choose another starting point.', { error: true });
    const btn = root.querySelector('[data-go]');
    btn.disabled = true;
    btn.textContent = target ? 'Setting up…' : 'Creating…';
    const { budget_seed, ...rest } = v;
    const sett = { ...SETTING_DEFAULTS, ...rest };
    delete sett.root_folder_id;
    delete sett.docs_folder_id;
    try {
      const starter = buildSeed(v.move_date, S.user.email);
      let data;
      if (origin === 'seed') data = starter;
      else if (imported) {
        data = { tasks: imported.tasks, events: imported.events, budget: [] };
        sett.phase_order = imported.phases.join(',');
        sett.import_source = imported.sourceId;
        sett.import_source_name = imported.sourceName;
      } else {
        data = { tasks: [], events: [], budget: [] };
        data.tasks.push({ id: 'moveday', title: 'Move day: fly to France', phase: 'Moving & shipping', start: v.move_date, end: v.move_date, date_type: 'Target', status: 'todo', description: '', owner: '', depends_on: '', notes: '' });
      }
      data.budget = budget_seed ? starter.budget : [];
      if (target) await S.backend.setupPlanner(target.id, data, sett);
      else await S.backend.createPlanner(data, sett);
      await openPlanner(S.backend.sheetId || 'demo');
      toast(imported ? `Imported ${imported.tasks.length} tasks. Share the planner with your wife from Settings.` : 'Planner created. Share it with your wife from Settings.');
    } catch (e) {
      btn.disabled = false;
      btn.textContent = target ? 'Set up' : 'Create';
      showError(e);
    }
  };
}

async function openPlanner(id) {
  screen('<div class="spinner"></div><p class="muted center">Loading your planner…</p>');
  try {
    // A spreadsheet opened from a link may not be set up yet: do that first,
    // before adding anything to it.
    const info = await S.backend.plannerInfo(id);
    if (!info.ready) return createScreen(info);
    await S.backend.open(id);
    await reload();
    if (S.backend.kind === 'google' && !S.settings.docs_folder_id) {
      try {
        await saveSettings(await S.backend.ensureFolders(id));
      } catch (e) {
        console.warn('Could not set up the Drive folders', e);
      }
    }
    shell();
  } catch (e) {
    if (e instanceof AuthRequired) return signInScreen();
    S.backend.forget();
    toast(e.status === 404 || e.status === 403 ? 'That planner can’t be opened with this account.' : e.message, { error: true });
    chooseScreen.forced = true;
    chooseScreen();
  }
}

// ---------------------------------------------------------------- Shell
let current = null;

function shell() {
  root.innerHTML = `
    <header class="top">
      <a class="brand" href="#/home"><span class="flag"><i></i><i></i><i></i></span><b>Move to France</b></a>
      <span class="countdown" data-countdown></span>
      <span class="sync" data-sync></span>
      <button class="icon-btn" data-refresh aria-label="Reload data" title="Reload data">${ICONS.refresh}</button>
      <a class="icon-btn avatar" href="#/settings" aria-label="Settings" title="Settings">${S.user.picture ? `<img src="${esc(S.user.picture)}" alt="" referrerpolicy="no-referrer">` : ICONS.settings}</a>
    </header>
    <nav class="nav" aria-label="Sections">
      ${Object.entries(ROUTES)
        .map(([id, r]) => `<a href="#/${id}" data-nav="${id}" class="${r.hidden ? 'nav-hide-sm' : ''}">${ICONS[r.icon]}<span>${r.label}</span></a>`)
        .join('')}
    </nav>
    <main id="view" tabindex="-1"></main>`;
  root.querySelector('[data-refresh]').onclick = () => reload().then(() => toast('Up to date.')).catch(showError);
  route();
}

function route() {
  if (!document.getElementById('view')) return;
  const id = (location.hash.replace(/^#\/?/, '').split('/')[0] || 'home').toLowerCase();
  current = ROUTES[id] ? id : 'home';
  root.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === current));
  draw(true);
}

function draw(navigated = false) {
  const view = document.getElementById('view');
  if (!view || !current) return;
  const y = window.scrollY;
  ROUTES[current].view.render(view, { onSignOut: doSignOut, onSwitch: doSwitch });
  if (navigated) window.scrollTo(0, 0);
  else window.scrollTo(0, y);
  updateHeader();
}

function updateHeader() {
  const c = root.querySelector('[data-countdown]');
  if (c) {
    const d = S.settings.move_date ? diffDays(today(), S.settings.move_date) : null;
    c.textContent = d === null ? '' : d > 0 ? `${d} days to go` : d === 0 ? 'Move day!' : '';
  }
  const s = root.querySelector('[data-sync]');
  if (s) {
    s.className = 'sync' + (S.pending ? ' busy' : '');
    s.innerHTML = S.pending ? '<span class="mini-spin"></span><span>Saving…</span>' : S.backend?.kind === 'demo' ? '<span class="tag">Demo</span>' : `${ICONS.check}<span>Saved</span>`;
  }
}

// Re-render the open view when data changes, unless the person is typing in it.
let lastPending = 0;
onChange(() => {
  const busyOnly = S.pending !== lastPending;
  lastPending = S.pending;
  if (busyOnly) return updateHeader();
  const a = document.activeElement;
  if (a && document.getElementById('view')?.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.type !== 'checkbox' && a.type !== 'radio') {
    return updateHeader();
  }
  draw();
});

window.addEventListener('hashchange', route);

// Pick up the other person's changes when the app comes back to the front.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && S.backend && S.loadedAt && Date.now() - S.loadedAt > 60_000 && !S.pending && !document.querySelector('dialog[open]')) {
    // Coming back to the app: renew a session that has run out or soon will.
    if (S.backend.kind === 'google' && tokenExpiresIn() < 5 * 60_000 && trySilentSignIn()) return;
    if (S.backend.kind === 'google' && !isSignedIn()) return showReconnect();
    reload().catch(showError);
  }
});

// ---------------------------------------------------------------- Flow
async function afterSignIn() {
  const missing = missingScopes();
  if (missing.length) return missingAccessScreen(missing);
  S.user = await S.backend.getUser();
  if (S.backend.sheetId) return openPlanner(S.backend.sheetId);
  return chooseScreen();
}

function doSignOut() {
  if (S.backend?.kind === 'demo') {
    localStorage.removeItem(DEMO_KEY);
    location.href = location.pathname;
    return;
  }
  signOut();
  S.backend.forget();
  location.hash = '';
  location.reload();
}

function doSwitch() {
  S.backend.forget();
  if (S.backend.kind === 'demo') return startDemo();
  chooseScreen.forced = true;
  location.hash = '';
  chooseScreen();
}

async function startDemo() {
  localStorage.setItem(DEMO_KEY, 'demo');
  S.backend = new DemoBackend();
  S.user = await S.backend.getUser();
  if (!S.backend.db) {
    const moveDate = addDays(today(), 75);
    await S.backend.createPlanner(demoSeed(moveDate), demoSettings(moveDate));
    // Sample documents and a saved email so every screen has content.
    const d = S.backend.db;
    const t = (title) => d.tasks.find((x) => x.title.startsWith(title))?.id || '';
    d.documents.push(
      { id: 'd1', name: 'Moving quote - 40ft container.pdf', file_id: 'sample-quote', mime_type: 'application/pdf', size: 1200, category: 'Moving & customs', task_id: t('Get 3 quotes'), source: 'email', notes: '', added_at: new Date().toISOString(), added_by: 'demo@example.com' },
      { id: 'd2', name: 'Pièces à fournir - location.pdf', file_id: 'sample-lease', mime_type: 'application/pdf', size: 1100, category: 'Housing', task_id: t('Prepare a French rental'), source: 'upload', notes: '', added_at: new Date(Date.now() - 86400000).toISOString(), added_by: 'demo@example.com' },
    );
    d.emails.push({ id: 'e1', message_id: 'm2', thread_id: 'm2', subject: 'Consulat général : rendez-vous confirmé', from: 'Consulat de France <no-reply@example.org>', date: new Date(Date.now() - 5 * 86400000).toISOString(), snippet: 'Votre rendez-vous…', body: 'Bonjour,\n\nVotre rendez-vous pour le certificat de changement de résidence est confirmé.', task_id: t('Get the certificat'), mailbox: 'demo@example.com', added_at: new Date().toISOString(), added_by: 'demo@example.com' });
    S.backend.persist();
  }
  await openPlanner('demo');
}

async function boot() {
  if (isDemo()) return startDemo();
  if (!isConfigured()) return setupRequiredScreen();
  S.backend = new GoogleBackend();
  const back = consumeRedirect(); // coming back from Google's sign-in page
  try {
    await initAuth();
  } catch (e) {
    return signInScreen(e.message);
  }
  if (back?.error) return signInScreen(back.silent ? '' : back.error);
  // Session over or about to be: get a new one from Google without asking.
  if (!isSignedIn() || tokenExpiresIn() < 10 * 60_000) {
    if (trySilentSignIn()) return;
    if (!isSignedIn()) return signInScreen();
  }
  try {
    await afterSignIn();
  } catch (e) {
    signInScreen(e instanceof AuthRequired ? '' : e.message);
  }
}

function googleG() {
  return '<svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
}

boot();

// Back from Google's error page, the browser may show the old page from its
// cache without starting the app again: start it again, so it notices.
window.addEventListener('pageshow', (ev) => {
  if (ev.persisted && localStorage.getItem('move.oauth')) location.reload();
});

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
