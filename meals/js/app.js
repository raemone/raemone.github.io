// Views: sign-in, Week (plan + suggestions), Ideas (family suggestions and
// votes), Recipes (library + ratings), Shopping (aggregated list, parents) and
// Family (people, staples, backup; parents).
import { createBackend } from './backend.js';
import { chef, chefSays } from './chef.js';
import { isConfigured, isDemo } from './config.js';
import {
  AISLES, CATEGORIES, DAYS, DEFAULT_PEOPLE, MAX_NIGHTS, OUT, SOURCES, S,
  addDays, backup, clearWeek, deleteCook, deleteRecipe, freeDays, fromKey, historyOf, init, isParent, isStaple,
  lastCooked, member, mondayOf, myRating, nightsOf, norm, onChange, peopleFor, rate, ratingOf, ratingsOn, recipe, reload,
  restore, saveShop, score, seedIfEmpty, setCooked, setDay, setDayOptions, setHousehold, setStaples, shop, shoppingList,
  suggest, suggestDay, suggestWeek, suggestionsFor, swapDays, todayKey, toggleVote, uid, upsertRecipe, week, withdraw,
} from './store.js';
import { getUnits, setUnits, showQty, splitIngredient } from './units.js';

const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : '');

const I = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  week: I('<rect x="3" y="4.5" width="18" height="16.5" rx="2"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>'),
  idea: I('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1.1 1.3 1.1 2.2h5c0-.9.5-1.7 1.1-2.2A6 6 0 0 0 12 3z"/>'),
  book: I('<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 21.5A2.5 2.5 0 0 1 6.5 19H20v3H6.5"/>'),
  cart: I('<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2.5 3h3l2.6 12.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.2L21.5 7H6.2"/>'),
  family: I('<circle cx="8" cy="7" r="3"/><circle cx="17" cy="9" r="2.4"/><path d="M2.5 20a5.5 5.5 0 0 1 11 0M13.5 20a4 4 0 0 1 8 0"/>'),
  left: I('<path d="m15 18-6-6 6-6"/>'),
  right: I('<path d="m9 18 6-6-6-6"/>'),
  plus: I('<path d="M12 5v14M5 12h14"/>'),
  x: I('<path d="M18 6 6 18M6 6l12 12"/>'),
  shuffle: I('<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>'),
  spark: I('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>'),
  check: I('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  undo: I('<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>'),
  star: I('<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>'),
  heart: I('<path d="M12 20s-7-4.4-9-9a4.8 4.8 0 0 1 9-3 4.8 4.8 0 0 1 9 3c-2 4.6-9 9-9 9z"/>'),
  link: I('<path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>'),
  edit: I('<path d="M4 20h4L19 9l-4-4L4 16z"/>'),
  trash: I('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  search: I('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  copy: I('<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>'),
  share: I('<path d="M12 3v13M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>'),
  pantry: I('<path d="M5 3h14v18H5zM5 9h14M5 15h14"/>'),
  lock: I('<rect x="4.5" y="10.5" width="15" height="10.5" rx="2"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/>'),
  more: I('<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>'),
  grip: I('<circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/>'),
  minus: I('<path d="M5 12h14"/>'),
  people: I('<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 4.5a3.2 3.2 0 0 1 0 6.4M18 14a6 6 0 0 1 3 6"/>'),
};

const EMOJIS = ['🙂', '😎', '🤩', '🦄', '🦖', '🐱', '🐶', '🦊', '🐼', '🐸', '🐙', '🦁', '🐯', '🐰', '🐻', '🐧', '🦋', '⚽', '🎸', '🌈', '⭐', '🍕', '🍓', '🧁', '👨‍🍳', '👩‍🍳', '🧑‍🍳', '👑'];

const ui = { weekKey: mondayOf(), q: '', cat: '', sort: 'rotation', showPantry: false };
let backend;

// ---------- small renderers
const stars = (v, { empty = true } = {}) => {
  if (v == null) return empty ? '<span class="muted small">Not rated yet</span>' : '';
  const full = Math.round(v);
  return `<span class="stars" aria-label="${v.toFixed(1)} out of 5">${'★'.repeat(full)}<span class="off">${'★'.repeat(5 - full)}</span></span>`;
};
const srcTag = (r) => `<span class="tag tag-${esc(r.source)}">${esc(SOURCES[r.source]?.short || 'Other')}</span>`;
const who = (id) => { const m = member(id); return m ? `<span class="who">${esc(m.emoji)} ${esc(m.name)}</span>` : ''; };
const fmtDate = (k, opts = { day: 'numeric', month: 'short' }) => fromKey(k).toLocaleDateString('en-GB', opts);
const ago = (k) => {
  if (!k) return 'never cooked';
  const d = Math.round((fromKey(todayKey()) - fromKey(k)) / 86400000);
  if (d < 0) return 'planned';
  if (d === 0) return 'today';
  if (d < 7) return `${d}d ago`;
  if (d < 60) return `${Math.round(d / 7)}w ago`;
  return `${Math.round(d / 30)}mo ago`;
};
// "−  4  +" control. `data-step` buttons carry -1 / +1.
const stepper = (value, label) => `<div class="stepper" role="group" aria-label="${label}">
    <button type="button" class="icon-btn sm" data-step="-1" aria-label="Fewer">${ICON.minus}</button>
    <output data-value>${value}</output>
    <button type="button" class="icon-btn sm" data-step="1" aria-label="More">${ICON.plus}</button></div>`;
const unitsToggle = (compact = false) => `<div class="seg seg-sm" role="group" aria-label="Units" data-units>
    <button type="button" class="${getUnits() === 'metric' ? 'on' : ''}" data-u="metric" aria-pressed="${getUnits() === 'metric'}">${compact ? 'Metric' : 'Metric (g, ml)'}</button>
    <button type="button" class="${getUnits() === 'us' ? 'on' : ''}" data-u="us" aria-pressed="${getUnits() === 'us'}">${compact ? 'US' : 'US (oz, cups)'}</button></div>`;
const nightsLabel = (n) => (n > 1 ? `${n} nights` : '1 night');
const recipeLink = (r) => safeUrl(r.url) || (SOURCES[r.source]?.search ? SOURCES[r.source].search + encodeURIComponent(r.name) : '');
const firstName = () => S.me?.name || '';

function toast(msg, { error = false } = {}) {
  const el = document.createElement('div');
  el.className = 'toast' + (error ? ' toast-error' : '');
  el.setAttribute('role', error ? 'alert' : 'status');
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.classList.add('out'), error ? 4200 : 2400);
  setTimeout(() => el.remove(), error ? 4600 : 2800);
}

// ---------- modal: a bottom sheet on phones, a centred card on iPad
function modal(title, body, { footer = '', onMount } = {}) {
  const dlg = document.createElement('dialog');
  dlg.className = 'modal';
  dlg.innerHTML = `<div class="modal-inner">
      <header class="modal-head"><h2>${esc(title)}</h2><button type="button" class="icon-btn" data-close aria-label="Close">${ICON.x}</button></header>
      <div class="modal-body">${body}</div>
      ${footer ? `<footer class="modal-foot">${footer}</footer>` : ''}
    </div>`;
  document.body.appendChild(dlg);
  const close = () => { dlg.close(); dlg.remove(); renderIfPending(); };
  dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-close]')) close(); });
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  dlg.showModal();
  onMount?.(dlg, close);
  return { dlg, close };
}

// Re-render on data changes, but never under an open sheet.
let pending = false;
function render() {
  if (!S.me) return;
  if (document.querySelector('dialog[open]')) pending = true;
  else shell();
}
function renderIfPending() {
  if (pending && !document.querySelector('dialog[open]')) { pending = false; shell(); }
}

// =====================================================================
// Sign-in
// =====================================================================
function screen(html) {
  $('#app').innerHTML = `<div class="screen">${html}</div>`;
}

// A password box with a Show button, so you can check what you (or the
// phone's password suggestion) actually put in it.
const pwInput = (attrs) => `<span class="pw"><input type="password" ${attrs} autocapitalize="off" spellcheck="false"><button type="button" class="pw-show" data-show-pw aria-pressed="false">Show</button></span>`;
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-show-pw]');
  if (!b) return;
  e.preventDefault();
  const input = b.parentElement.querySelector('input');
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  b.textContent = show ? 'Hide' : 'Show';
  b.setAttribute('aria-pressed', String(show));
});

function notConfigured() {
  screen(`<div class="login">
    ${chef({ wave: true, mood: 'wow' })}
    <h1>Almost ready!</h1>
    <p class="muted">The family kitchen isn’t connected yet. See <code>meals/SETUP.md</code>.</p>
    <a class="btn" href="?demo">Try the demo</a>
  </div>`);
}

function loginScreen({ kid = false, error = '' } = {}) {
  if (backend.demo) return demoLogin();
  screen(`<form class="login" data-login novalidate>
    ${chef({ wave: true })}
    <h1>Hello!</h1>
    <p class="muted">Sign in to see what’s cooking.</p>
    <div class="seg" role="tablist">
      <button type="button" role="tab" aria-selected="${!kid}" class="${kid ? '' : 'on'}" data-mode="grown">Grown-up</button>
      <button type="button" role="tab" aria-selected="${kid}" class="${kid ? 'on' : ''}" data-mode="kid">Kid</button>
    </div>
    <label class="field"><span>${kid ? 'Your first name' : 'Email'}</span>
      <input name="login" ${kid ? 'autocomplete="username" autocapitalize="words"' : 'type="email" autocomplete="username" inputmode="email" autocapitalize="off"'} required></label>
    <label class="field"><span>Password</span>${pwInput('name="password" autocomplete="current-password" required')}</label>
    <p class="error" data-error role="alert">${esc(error)}</p>
    <button class="btn btn-primary btn-lg">Sign in</button>
    <button type="button" class="linkbtn small" data-setup hidden>First time here? Set up the family</button>
    <button type="button" class="linkbtn small" data-reset hidden>Locked out? Reset the family</button>
    <p class="small muted lock">${ICON.lock} Only our family can sign in.</p>
  </form>`);
  const form = $('[data-login]');
  form.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => loginScreen({ kid: b.dataset.mode === 'kid' })));
  form.onsubmit = async (e) => {
    e.preventDefault();
    const login = form.login.value.trim();
    const password = form.password.value;
    if (!login || !password) return ($('[data-error]').textContent = 'Fill in both boxes.');
    const btn = form.querySelector('.btn-primary');
    btn.disabled = true;
    btn.textContent = 'Signing in…';
    try {
      if (!kid && !login.includes('@')) throw new Error('Grown-ups sign in with their email. Kids: tap “Kid” above.');
      await backend.signIn(login, password);
      await boot();
    } catch (err) {
      btn.disabled = false;
      btn.textContent = 'Sign in';
      $('[data-error]').textContent = err.message;
    }
  };
  const show = (sel) => $(sel)?.removeAttribute('hidden');
  backend.status().then((s) => show(s.setup_needed ? '[data-setup]' : '[data-reset]')).catch(() => show('[data-reset]'));
  $('[data-setup]').onclick = () => setupScreen();
  $('[data-reset]').onclick = resetScreen;
}

function setupScreen({ code = '', done = false } = {}) {
  screen(`<form class="login" data-setup-form novalidate>
    ${chef({ mood: 'wow' })}
    <h1>Set up the family</h1>
    <p class="muted small">${done ? 'Everyone’s sign-in was removed. ' : ''}You’ll be the first parent. Then you add the rest of the family from the Family tab.</p>
    <label class="field"><span>Setup code (the one you saved in Supabase)</span>${pwInput(`name="code" autocomplete="off" required value="${esc(code)}"`)}</label>
    <label class="field"><span>Your first name</span><input name="name" autocomplete="given-name" required maxlength="40"></label>
    <label class="field"><span>Your email</span><input name="email" type="email" autocomplete="username" inputmode="email" autocapitalize="off" required></label>
    <label class="field"><span>Choose a password (8+ characters)</span>${pwInput('name="password" autocomplete="new-password" minlength="8" required')}</label>
    <p class="small muted">Tap Show to check it before you go on. If your phone suggests a strong password, it’s saved in its Passwords app.</p>
    <p class="error" data-error role="alert"></p>
    <button class="btn btn-primary btn-lg">Create the family</button>
    <button type="button" class="linkbtn small" data-back>Back to sign-in</button>
  </form>`);
  const form = $('[data-setup-form]');
  $('[data-back]').onclick = () => loginScreen();
  form.onsubmit = async (e) => {
    e.preventDefault();
    const p = Object.fromEntries(new FormData(form));
    if (p.password.length < 8) return ($('[data-error]').textContent = 'The password needs at least 8 characters.');
    try {
      await backend.setup(p);
      await backend.signIn(p.email, p.password);
      await boot();
    } catch (err) {
      $('[data-error]').textContent = err.message;
    }
  };
}

// For when no parent can sign in: removes every account (setup code needed),
// then the family is set up again. Recipes, ratings and plans stay.
function resetScreen() {
  stopPolling();
  screen(`<form class="login" data-reset-form novalidate>
    ${chef({ mood: 'wow' })}
    <h1>Reset the family</h1>
    <p class="muted small">For when no parent can sign in. Everyone’s sign-in is removed, then you set up the family again and add everyone back from the Family tab.</p>
    <p class="muted small">Recipes, ratings, plans and the shopping list stay. Ideas and votes are cleared.</p>
    <label class="field"><span>Setup code (the one you saved in Supabase)</span>${pwInput('name="code" autocomplete="off" required')}</label>
    <label class="check small"><input type="checkbox" name="sure"> Yes, remove everyone’s sign-in</label>
    <p class="error" data-error role="alert"></p>
    <button class="btn btn-danger btn-lg">Reset the family</button>
    <button type="button" class="linkbtn small" data-back>Back</button>
  </form>`);
  const form = $('[data-reset-form]');
  const err = (m) => ($('[data-error]').textContent = m);
  $('[data-back]').onclick = () => boot();
  form.onsubmit = async (e) => {
    e.preventDefault();
    const code = form.code.value;
    if (!code.trim()) return err('Enter the setup code.');
    if (!form.sure.checked) return err('Tick the box to confirm.');
    const btn = form.querySelector('.btn-danger');
    btn.disabled = true;
    btn.textContent = 'Resetting…';
    try {
      await backend.family('reset', { code });
      await backend.signOut().catch(() => {});
      S.me = null;
      setupScreen({ code, done: true });
    } catch (e2) {
      btn.disabled = false;
      btn.textContent = 'Reset the family';
      err(e2.message);
    }
  };
}

function demoLogin() {
  screen(`<div class="login">
    ${chef({ wave: true })}
    <h1>Hello!</h1>
    <p class="muted">Demo: pick who you are. Everything stays on this device.</p>
    <div class="who-grid">${backend.family_members.map((m) => `<button class="who-btn" data-id="${m.id}"><span class="big-emoji">${m.emoji}</span>${esc(m.name)}<span class="small muted">${m.role}</span></button>`).join('')}</div>
  </div>`);
  $('#app').querySelectorAll('[data-id]').forEach((b) => (b.onclick = async () => { await backend.signIn(b.dataset.id); await boot(); }));
}

// =====================================================================
// Shell
// =====================================================================
const tabsFor = () => [
  ['week', 'Week', ICON.week],
  ['ideas', 'Ideas', ICON.idea],
  ['recipes', 'Recipes', ICON.book],
  ...(isParent() ? [['shop', 'Shopping', ICON.cart], ['family', 'Family', ICON.family]] : []),
];

function shell() {
  const tabs = tabsFor();
  let view = location.hash.slice(1) || 'week';
  if (!tabs.some(([id]) => id === view)) view = 'week';
  const ideas = suggestionsFor(ui.weekKey).length;
  $('#app').innerHTML = `
    ${backend.demo ? '<div class="demo-bar">Demo: data stays on this device</div>' : ''}
    <header class="top">
      <div class="brand">${chef({ face: true })}<span>Meal rotation</span></div>
      <nav class="tabs">${tabs.map(([id, label, icon]) => `<a href="#${id}" class="${view === id ? 'on' : ''}" ${view === id ? 'aria-current="page"' : ''}>${icon}<span>${label}</span>${id === 'ideas' && ideas ? `<b class="badge">${ideas}</b>` : ''}</a>`).join('')}</nav>
      <button class="me-btn" data-me aria-label="My account">${esc(S.me.emoji)}<span>${esc(S.me.name)}</span></button>
    </header>
    <main id="view" class="view-${view}"></main>`;
  $('[data-me]').onclick = meSheet;
  ({ week: renderWeek, ideas: renderIdeas, recipes: renderRecipes, shop: renderShop, family: renderFamily }[view])($('#view'));
}

function weekNav() {
  const k = ui.weekKey;
  const now = mondayOf();
  const label = k === now ? 'This week' : k === addDays(now, 7) ? 'Next week' : k === addDays(now, -7) ? 'Last week' : '';
  return `<div class="weeknav">
    <button class="icon-btn" data-nav="-7" aria-label="Previous week">${ICON.left}</button>
    <div class="grow center"><strong>Week of ${fmtDate(k, { day: 'numeric', month: 'long' })}</strong>
      <div class="small muted">${label}${k !== now ? `${label ? ' · ' : ''}<button class="linkbtn" data-nav="0">Back to this week</button>` : ''}</div></div>
    <button class="icon-btn" data-nav="7" aria-label="Next week">${ICON.right}</button>
  </div>`;
}

function bindWeekNav(root) {
  root.addEventListener('click', (e) => {
    const n = e.target.closest('[data-nav]')?.dataset.nav;
    if (n == null) return;
    ui.weekKey = n === '0' ? mondayOf() : addDays(ui.weekKey, Number(n));
    shell();
  });
}

function meSheet() {
  const body = `
    <div class="me-head"><span class="big-emoji">${esc(S.me.emoji)}</span><div><strong>${esc(S.me.name)}</strong><div class="small muted">${S.me.role === 'parent' ? 'Parent' : 'Kid'}${backend.demo ? ' · demo' : ''}</div></div></div>
    <h3>My picture</h3>
    <div class="emoji-grid">${EMOJIS.map((e) => `<button type="button" class="${e === S.me.emoji ? 'on' : ''}" data-emoji="${e}">${e}</button>`).join('')}</div>
    <h3>Units on this device</h3>
    ${unitsToggle()}
    ${backend.demo ? '' : `<h3>Change my password</h3>
    <form class="row" data-pw>${pwInput('name="pw" autocomplete="new-password" placeholder="New password (8+ characters)" minlength="8"')}<button class="btn">Save</button></form>`}`;
  modal('Me', body, {
    footer: `${backend.demo ? '<button class="btn btn-ghost" data-reset-demo>Reset demo</button>' : ''}<span class="grow"></span><button class="btn" data-signout>${backend.demo ? 'Switch person' : 'Sign out'}</button>`,
    onMount(dlg, close) {
      dlg.addEventListener('click', async (e) => {
        const em = e.target.closest('[data-emoji]');
        if (em) {
          S.me.emoji = em.dataset.emoji;
          const m = member(S.me.id);
          if (m) m.emoji = S.me.emoji;
          dlg.querySelectorAll('[data-emoji]').forEach((b) => b.classList.toggle('on', b === em));
          $('.me-head .big-emoji', dlg).textContent = S.me.emoji;
          pending = true;
          backend.updateEmoji(S.me.id, S.me.emoji).catch((err) => toast(err.message, { error: true }));
        }
        const u = e.target.closest('[data-u]');
        if (u) {
          setUnits(u.dataset.u);
          dlg.querySelectorAll('[data-u]').forEach((b) => { b.classList.toggle('on', b === u); b.setAttribute('aria-pressed', b === u); });
          pending = true;
        }
        if (e.target.closest('[data-signout]')) { close(); stopPolling(); await backend.signOut(); S.me = null; boot(); }
        if (e.target.closest('[data-reset-demo]') && confirm('Reset the demo to its starting point?')) { backend.reset(); location.reload(); }
      });
      $('[data-pw]', dlg)?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const pw = e.target.pw.value;
        if (pw.length < 8) return toast('Passwords need at least 8 characters', { error: true });
        try { await changePassword(S.me, pw); e.target.reset(); toast('Password changed'); } catch (err) { toast(err.message, { error: true }); }
      });
    },
  });
}

// =====================================================================
// Week
// =====================================================================
function greeting() {
  const k = ui.weekKey;
  const ideas = suggestionsFor(k);
  const free = freeDays(k).length;
  const h = new Date().getHours();
  const hello = `${h < 12 ? 'Good morning' : h < 18 ? 'Hello' : 'Good evening'}, ${esc(firstName())}!`;
  if (!isParent()) {
    const mine = ideas.filter((s) => s.member_id === S.me.id).length;
    return `${hello} ${mine ? `You suggested ${mine} dish${mine > 1 ? 'es' : ''} this week. Thank you!` : 'What would you like to eat this week? <a href="#ideas">Suggest a dish</a>!'}`;
  }
  if (free === 7) return `${hello} Let’s plan the week.${ideas.length ? ` The family has <a href="#ideas">${ideas.length} idea${ideas.length > 1 ? 's' : ''}</a>.` : ''}`;
  if (free) return `${hello} ${free} day${free > 1 ? 's' : ''} left to plan.`;
  return `${hello} The week is planned. Enjoy!`;
}

function renderWeek(root) {
  const k = ui.weekKey;
  const w = week(k);
  const today = todayKey();
  const planned = 7 - freeDays(k).length;
  const parent = isParent();
  root.innerHTML = `
    ${chefSays(greeting())}
    ${weekNav()}
    <div class="btn-row mb">
      ${parent ? `<button class="btn btn-primary" data-act="suggest">${ICON.spark} ${planned ? 'Fill empty days' : 'Plan the week for me'}</button>
        <a class="btn hide-phone" href="#shop">${ICON.cart} Shopping</a>
        ${planned ? `<button class="icon-btn" data-act="clear" title="Clear the week" aria-label="Clear the week">${ICON.trash}</button>` : ''}`
      : `<button class="btn btn-primary" data-act="idea">${ICON.idea} Suggest a dish</button>`}
    </div>
    <div class="week-layout">
      <ol class="days">${w.days.map((id, i) => dayRow(k, i, w, addDays(k, i) === today)).join('')}</ol>
      <aside class="side-ideas">
        <div class="side-head"><h2>Family ideas</h2><a class="small" href="#ideas">See all</a></div>
        ${ideasList(k, { limit: 6, compact: true })}
      </aside>
    </div>
    ${parent ? `<p class="small muted">Drag ${ICON.grip} to swap two days. Gratins, stews and big pasta dishes cover the next day with leftovers. “Plan the week for me” starts with the dishes the family voted for, then favours well-rated dishes you haven’t had for a while, and keeps weekend dishes for Saturday and Sunday.</p>` : ''}`;

  bindWeekNav(root);
  bindIdeas(root, k);
  if (parent) bindDrag(root, k);
  root.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const i = Number(el.dataset.i);
    const day = addDays(k, i);
    switch (el.dataset.act) {
      case 'suggest': suggestWeek(k); break;
      case 'clear': if (confirm('Clear every day of this week?')) clearWeek(k); break;
      case 'idea': suggestSheet(k); break;
      case 'pick': pickRecipe(k, i); break;
      case 'reroll': suggestDay(k, i); break;
      case 'remove': setDay(k, i, null); break;
      case 'more': daySheet(k, i); break;
      case 'open': openRecipe(w.days[i], { weekKey: k, i }); break;
      case 'open-left': openRecipe(w.left[i].recipe_id); break;
      case 'cooked': rateSheet(w.days[i], day); setCooked(k, i, true); break;
      case 'uncook': setCooked(k, i, false); break;
      case 'rate': rateSheet(w.days[i], day); break;
    }
  });
}

function dayRow(k, i, w, isToday) {
  const id = w.days[i];
  const cooked = w.cooked[i];
  const date = addDays(k, i);
  const parent = isParent();
  const head = `<div class="day-name"><strong>${DAYS[i].slice(0, 3)}</strong><span>${fromKey(date).getDate()}</span></div>`;
  const cls = `day${isToday ? ' today' : ''}`;
  const grip = (label) => `<button class="icon-btn drag" data-drag="${i}" aria-label="Move ${esc(label)}" title="Drag to another day">${ICON.grip}</button>`;
  const left = w.left[i];
  if (!id && left) {
    const r = recipe(left.recipe_id);
    return `<li class="${cls} left" data-i="${i}">${head}
      <button class="day-main" data-act="open-left" data-i="${i}">
        <span class="day-title">Leftovers</span>
        <span class="meta small muted">${esc(r?.name || 'Deleted recipe')} · from ${DAYS[(daysFrom(k, left.from) + 7) % 7]}</span>
      </button>
      ${parent ? `<div class="day-actions"><button class="icon-btn" data-act="pick" data-i="${i}" title="Cook something else" aria-label="Cook something else on ${DAYS[i]}">${ICON.plus}</button></div>` : ''}</li>`;
  }
  if (!id) {
    return parent
      ? `<li class="${cls} empty" data-i="${i}">${head}
          <button class="day-pick" data-act="pick" data-i="${i}">${ICON.plus} Pick a recipe</button>
          <button class="icon-btn" data-act="reroll" data-i="${i}" title="Let the chef choose" aria-label="Let the chef choose for ${DAYS[i]}">${ICON.spark}</button></li>`
      : `<li class="${cls} empty" data-i="${i}">${head}<div class="grow muted">Not planned yet</div></li>`;
  }
  if (id === OUT) {
    return `<li class="${cls} out" data-i="${i}">${head}<div class="grow muted">Leftovers / eating out</div>
      ${parent ? `<div class="day-actions"><button class="icon-btn" data-act="remove" data-i="${i}" aria-label="Clear ${DAYS[i]}">${ICON.x}</button>${grip('eating out')}</div>` : ''}</li>`;
  }
  const r = recipe(id);
  if (!r) return `<li class="${cls}" data-i="${i}">${head}<div class="grow muted">Deleted recipe</div>${parent ? `<button class="icon-btn" data-act="remove" data-i="${i}" aria-label="Clear">${ICON.x}</button>` : ''}</li>`;
  const row = w.rows[i];
  const ratings = ratingsOn(id, date);
  const avg = ratings.length ? ratings.reduce((n, c) => n + c.rating, 0) / ratings.length : null;
  const iRated = !!myRating(id, date)?.rating;
  let actions = '';
  if (cooked) {
    actions = `<span class="cooked" title="Cooked">${ICON.check}${avg ? stars(avg) : ''}</span>
      ${iRated ? '' : `<button class="btn btn-sm btn-rate" data-act="rate" data-i="${i}">${ICON.star} Rate</button>`}
      ${parent ? `<button class="icon-btn" data-act="uncook" data-i="${i}" title="Not cooked after all" aria-label="Undo cooked">${ICON.undo}</button>` : ''}`;
  } else if (parent) {
    actions = `<button class="icon-btn" data-act="cooked" data-i="${i}" title="We ate it! Rate it" aria-label="Mark ${esc(r.name)} as cooked">${ICON.check}</button>
      <button class="icon-btn" data-act="more" data-i="${i}" title="People, nights, move…" aria-label="Options for ${DAYS[i]}">${ICON.more}</button>
      ${grip(r.name)}`;
  }
  const raters = ratings.map((c) => esc(member(c.member_id)?.emoji || '')).join('');
  const people = peopleFor(row);
  const extra = `${nightsOf(row) > 1 ? `<span class="tag tag-nights">${nightsLabel(nightsOf(row))}</span>` : ''}${people !== S.household ? `<span class="tag">${ICON.people} ${people}</span>` : ''}`;
  return `<li class="${cls}${cooked ? ' done' : ''}" data-i="${i}">${head}
    <button class="day-main" data-act="open" data-i="${i}">
      <span class="day-title">${esc(r.name)}</span>
      <span class="meta">${srcTag(r)}${extra}${cooked ? `<span class="raters">${raters}</span>` : stars(ratingOf(r.id), { empty: false })}</span>
    </button>
    <div class="day-actions">${actions}</div>
  </li>`;
}

const daysFrom = (k, day) => Math.round((fromKey(day) - fromKey(k)) / 86400000);

// Drag a day's meal onto another day to swap them. Works with a finger on
// iPhone and iPad (pointer events). Holding near the top or bottom of the
// visible list scrolls it, so Monday can go to Sunday on a small screen. A tap
// on the handle opens the same options as the ⋯ button.
function bindDrag(root, k) {
  root.addEventListener('pointerdown', (e) => {
    const h = e.target.closest('[data-drag]');
    if (!h || e.button > 0) return;
    e.preventDefault();
    const from = Number(h.dataset.drag);
    const items = [...root.querySelectorAll('.days > li')];
    const src = items[from];
    const w = week(k);
    const rects = items.map((li) => { const r = li.getBoundingClientRect(); return { top: r.top + scrollY, bottom: r.bottom + scrollY }; });
    // The part of the screen not covered by the sticky header or the tab bar.
    const header = $('.top')?.getBoundingClientRect().bottom || 0;
    const tabs = $('.tabs');
    const tabsTop = tabs && getComputedStyle(tabs).position === 'fixed' ? tabs.getBoundingClientRect().top : innerHeight;
    const startY = e.clientY + scrollY;
    let pointerY = e.clientY;
    let target = from;
    let moved = false;
    h.setPointerCapture(e.pointerId);
    src.classList.add('dragging');
    const update = () => {
      const y = pointerY + scrollY;
      src.style.transform = `translateY(${y - startY}px)`;
      const over = rects.findIndex((r) => y >= r.top && y < r.bottom);
      if (over < 0) return;
      const t = w.cooked[over] ? from : over;
      if (t === target) return;
      items[target]?.classList.remove('drop');
      target = t;
      if (target !== from) items[target].classList.add('drop');
    };
    let raf = 0;
    const tick = () => {
      const top = header + 48;
      const bottom = tabsTop - 48;
      const speed = pointerY < top ? -Math.min(16, 2 + (top - pointerY) / 4) : pointerY > bottom ? Math.min(16, 2 + (pointerY - bottom) / 4) : 0;
      if (moved && speed) {
        const before = scrollY;
        scrollBy(0, speed);
        if (scrollY !== before) update();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const move = (ev) => {
      pointerY = ev.clientY;
      if (Math.abs(ev.clientY + scrollY - startY) > 6) moved = true;
      update();
    };
    const end = (ev) => {
      cancelAnimationFrame(raf);
      h.removeEventListener('pointermove', move);
      h.removeEventListener('pointerup', end);
      h.removeEventListener('pointercancel', end);
      src.classList.remove('dragging');
      src.style.transform = '';
      items[target]?.classList.remove('drop');
      if (ev.type === 'pointercancel') return;
      if (!moved) return w.days[from] === OUT ? null : daySheet(k, from);
      if (target !== from) {
        swapDays(k, from, target);
        toast(`Moved to ${DAYS[target]}`);
      }
    };
    h.addEventListener('pointermove', move);
    h.addEventListener('pointerup', end);
    h.addEventListener('pointercancel', end);
  });
}

// One planned meal: people, nights, move to another day, swap or remove.
function daySheet(k, i) {
  const w = week(k);
  const r = recipe(w.days[i]);
  const row = w.rows[i];
  if (!r || !row) return;
  let people = peopleFor(row);
  let nights = nightsOf(row);
  const body = `
    <button class="linkbtn day-sheet-title" data-open-r>${esc(r.name)}</button>
    <div class="opt-row"><div><strong>People</strong><div class="small muted">The shopping list scales to match.</div></div>${stepper(people, 'People')}</div>
    <div class="opt-row"><div><strong>Nights</strong><div class="small muted">Leftovers fill the next day.</div></div>
      <div class="seg seg-sm nights">${Array.from({ length: MAX_NIGHTS }, (_, n) => `<button type="button" class="${n + 1 === nights ? 'on' : ''}" data-nights="${n + 1}">${n + 1}</button>`).join('')}</div></div>
    <h3>Move to</h3>
    <div class="daypick">${DAYS.map((d, j) => {
      if (j === i) return '';
      const cur = w.days[j];
      const label = cur === OUT ? 'Eating out' : cur ? recipe(cur)?.name || '' : w.left[j] ? 'Leftovers' : 'Free';
      return `<button class="day-chip${cur ? '' : ' free'}" data-to="${j}" ${w.cooked[j] ? 'disabled' : ''}><strong>${d.slice(0, 3)} ${fromKey(addDays(k, j)).getDate()}</strong><span>${cur ? 'Swap with ' : ''}${esc(label)}</span></button>`;
    }).join('')}</div>`;
  modal(`${DAYS[i]} ${fmtDate(addDays(k, i))}`, body, {
    footer: `<button class="btn btn-danger-ghost" data-remove>${ICON.trash} Remove</button><span class="grow"></span><button class="btn" data-reroll>${ICON.shuffle} Another dish</button>`,
    onMount(dlg, close) {
      dlg.addEventListener('click', (e) => {
        const st = e.target.closest('[data-step]');
        if (st) {
          people = Math.min(30, Math.max(1, people + Number(st.dataset.step)));
          $('[data-value]', dlg).textContent = people;
          setDayOptions(k, i, { servings: people });
        }
        const nb = e.target.closest('[data-nights]');
        if (nb) {
          nights = Number(nb.dataset.nights);
          dlg.querySelectorAll('[data-nights]').forEach((b) => b.classList.toggle('on', b === nb));
          setDayOptions(k, i, { nights });
        }
        const to = e.target.closest('[data-to]');
        if (to) { close(); swapDays(k, i, Number(to.dataset.to)); toast(`Moved to ${DAYS[to.dataset.to]}`); }
        if (e.target.closest('[data-open-r]')) { close(); openRecipe(r.id, { weekKey: k, i }); }
        if (e.target.closest('[data-remove]')) { close(); setDay(k, i, null); }
        if (e.target.closest('[data-reroll]')) { close(); suggestDay(k, i); }
      });
    },
  });
}

function pickRecipe(k, i) {
  const ranked = S.recipes.map((r) => ({ r, s: score(r, k) })).sort((a, b) => b.s - a.s);
  const wanted = new Set(suggestionsFor(k).map((s) => s.recipe_id));
  const body = `
    <div class="searchbox">${ICON.search}<input type="search" placeholder="Search recipes" data-q></div>
    <button class="btn btn-sm btn-ghost mb" data-out>Leftovers / eating out</button>
    <ul class="pick-list">${ranked.map(({ r, s }) => `
      <li data-name="${esc(norm(r.name))}"><button data-id="${r.id}" class="${s === 0 ? 'dim' : ''}">
        <span class="grow"><span class="day-title">${wanted.has(r.id) ? '💡 ' : ''}${esc(r.name)}</span>
        <span class="meta">${srcTag(r)} ${stars(ratingOf(r.id), { empty: false })} <span class="small muted">${ago(lastCooked(r.id))}${s === 0 ? ' · already this week' : ''}</span></span></span>
      </button></li>`).join('')}</ul>`;
  modal(`${DAYS[i]} ${fmtDate(addDays(k, i))}`, body, {
    onMount(dlg, close) {
      $('[data-q]', dlg).addEventListener('input', (e) => {
        const q = norm(e.target.value);
        dlg.querySelectorAll('.pick-list li').forEach((li) => { li.hidden = q && !li.dataset.name.includes(q); });
      });
      $('[data-out]', dlg).onclick = () => { close(); setDay(k, i, OUT); };
      dlg.addEventListener('click', (e) => {
        const b = e.target.closest('[data-id]');
        if (b) { close(); setDay(k, i, b.dataset.id); }
      });
    },
  });
}

// ---------- rating
function rateSheet(recipeId, date) {
  const r = recipe(recipeId);
  if (!r) return;
  const mine = myRating(recipeId, date);
  let rating = mine?.rating || 0;
  const hints = ['Tap the stars', 'Not again', 'Meh', 'Good', 'Really good', 'A favourite!'];
  const body = `
    <div class="rate-chef">${chef({ face: true, mood: 'wow' })}<p><strong>${esc(r.name)}</strong><br><span class="muted small">${fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}</span></p></div>
    <div class="rate" role="radiogroup" aria-label="Rating">${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="${n <= rating ? 'on' : ''}" data-n="${n}" role="radio" aria-checked="${n === rating}" aria-label="${n} star${n > 1 ? 's' : ''}">★</button>`).join('')}</div>
    <div class="rate-hint small muted">${hints[rating]}</div>
    <label class="field"><span>Note for next time</span><textarea rows="2" data-note maxlength="500" placeholder="${isParent() ? 'Double the sauce, kids loved it…' : 'What did you like?'}">${esc(mine?.note || '')}</textarea></label>`;
  modal('How was it?', body, {
    footer: `<button class="btn btn-ghost" data-close>Later</button><span class="grow"></span><button class="btn btn-primary" data-save>Save</button>`,
    onMount(dlg, close) {
      dlg.querySelectorAll('[data-n]').forEach((b) => (b.onclick = () => {
        rating = Number(b.dataset.n);
        dlg.querySelectorAll('[data-n]').forEach((x) => { x.classList.toggle('on', Number(x.dataset.n) <= rating); x.setAttribute('aria-checked', x === b); });
        $('.rate-hint', dlg).textContent = hints[rating];
      }));
      $('[data-save]', dlg).onclick = () => {
        if (!rating) return toast('Pick some stars first');
        close();
        rate({ recipe_id: recipeId, date, rating, note: $('[data-note]', dlg).value.trim() });
        toast(rating >= 4 ? 'Yum! Rating saved' : 'Rating saved');
      };
    },
  });
}

// =====================================================================
// Ideas: the family's suggestions for the week
// =====================================================================
function ideasList(k, { limit = 0, compact = false } = {}) {
  let list = suggestionsFor(k);
  if (!list.length) {
    return compact
      ? `<p class="small muted">No ideas yet. ${isParent() ? 'The kids can suggest dishes from the Ideas tab.' : '<a href="#ideas">Suggest one!</a>'}</p>`
      : `<div class="empty-state">${chef({ mood: 'wow' })}<p>No ideas yet for this week.<br>Be the first to suggest a dish!</p></div>`;
  }
  if (limit) list = list.slice(0, limit);
  const planned = week(k).days;
  return `<ul class="ideas${compact ? ' compact' : ''}">${list.map((s) => {
    const r = s.recipe_id && recipe(s.recipe_id);
    const title = r ? esc(r.name) : `“${esc(s.idea)}”`;
    const mineVote = s.votes.some((v) => v.member_id === S.me.id);
    const dayIdx = r ? planned.indexOf(r.id) : -1;
    const canDelete = isParent() || s.member_id === S.me.id;
    return `<li class="idea">
      <div class="idea-main">
        ${r ? `<button class="idea-title" data-open="${r.id}">${title}</button>` : `<span class="idea-title">${title}</span>`}
        <div class="meta small">${r ? srcTag(r) : '<span class="tag tag-new">New idea</span>'}<span class="muted">by</span>${who(s.member_id)}
          ${dayIdx >= 0 ? `<span class="tag tag-ok">${ICON.check} ${DAYS[dayIdx]}</span>` : ''}</div>
      </div>
      <div class="idea-actions">
        ${!compact && s.votes.length ? `<span class="voters" aria-label="Voted">${s.votes.map((v) => esc(member(v.member_id)?.emoji || '')).join('')}</span>` : ''}
        <button class="vote${mineVote ? ' on' : ''}" data-vote="${s.id}" aria-pressed="${mineVote}" aria-label="${mineVote ? 'Remove my vote' : 'Vote'}">${ICON.heart}<span>${s.votes.length}</span></button>
        ${isParent() && r && dayIdx < 0 ? `<button class="btn btn-sm" data-plan="${r.id}">Plan it</button>` : ''}
        ${!compact && canDelete ? `<button class="icon-btn sm" data-withdraw="${s.id}" aria-label="Remove this idea">${ICON.trash}</button>` : ''}
      </div>
    </li>`;
  }).join('')}</ul>`;
}

function bindIdeas(root, k) {
  root.addEventListener('click', (e) => {
    const t = e.target;
    const v = t.closest('[data-vote]');
    if (v) return toggleVote(v.dataset.vote);
    const o = t.closest('[data-open]');
    if (o) return openRecipe(o.dataset.open);
    const p = t.closest('[data-plan]');
    if (p) return planSheet(k, p.dataset.plan);
    const w = t.closest('[data-withdraw]');
    if (w && confirm('Remove this idea?')) withdraw(w.dataset.withdraw);
  });
}

function renderIdeas(root) {
  const k = ui.weekKey;
  root.innerHTML = `
    ${chefSays(isParent() ? 'Here’s what the family would like to eat. Tap <b>Plan it</b> to put a dish on a day.' : `Tell me what you’d like to eat, ${esc(firstName())}! Suggest a dish, or tap ❤️ to vote for one.`)}
    ${weekNav()}
    <div class="btn-row mb"><button class="btn btn-primary" data-new-idea>${ICON.idea} Suggest a dish</button></div>
    ${ideasList(k)}`;
  bindWeekNav(root);
  bindIdeas(root, k);
  $('[data-new-idea]', root).onclick = () => suggestSheet(k);
}

function suggestSheet(k) {
  const taken = new Set(suggestionsFor(k).map((s) => s.recipe_id));
  const list = [...S.recipes].sort((a, b) => (ratingOf(b.id) ?? 3.6) - (ratingOf(a.id) ?? 3.6) || a.name.localeCompare(b.name, 'fr'));
  const body = `
    <form data-idea-form>
      <label class="field"><span>Something new?</span>
        <div class="row"><input name="idea" maxlength="120" placeholder="Raclette, sushi, pancakes…" enterkeyhint="send"><button class="btn btn-primary">Suggest</button></div></label>
    </form>
    <h3>Or pick a dish we know</h3>
    <div class="searchbox">${ICON.search}<input type="search" placeholder="Search" data-q></div>
    <ul class="pick-list">${list.map((r) => `
      <li data-name="${esc(norm(r.name))}"><button data-id="${r.id}">
        <span class="grow"><span class="day-title">${esc(r.name)}</span>
        <span class="meta">${srcTag(r)} ${stars(ratingOf(r.id), { empty: false })}${taken.has(r.id) ? ' <span class="small muted">· already suggested: adds your vote</span>' : ''}</span></span>
      </button></li>`).join('')}</ul>`;
  modal(`Suggest for the week of ${fmtDate(k)}`, body, {
    onMount(dlg, close) {
      $('[data-q]', dlg).addEventListener('input', (e) => {
        const q = norm(e.target.value);
        dlg.querySelectorAll('.pick-list li').forEach((li) => { li.hidden = q && !li.dataset.name.includes(q); });
      });
      $('[data-idea-form]', dlg).onsubmit = (e) => {
        e.preventDefault();
        const idea = e.target.idea.value.trim();
        if (!idea) return e.target.idea.focus();
        close();
        suggest({ week: k, idea });
        toast('Idea sent to the chef! 💡');
      };
      dlg.addEventListener('click', (e) => {
        const b = e.target.closest('[data-id]');
        if (!b) return;
        close();
        const res = suggest({ week: k, recipe_id: b.dataset.id });
        toast(res.already ? 'Already suggested: your vote is in ❤️' : 'Suggested! 💡');
      });
    },
  });
}

function planSheet(k, recipeId) {
  const r = recipe(recipeId);
  const w = week(k);
  const body = `<p class="muted">${esc(r.name)}</p>
    <div class="daypick">${DAYS.map((d, i) => {
      const cur = w.days[i];
      const label = cur === OUT ? 'Eating out' : cur ? recipe(cur)?.name || '' : w.left[i] ? 'Leftovers' : 'Free';
      return `<button class="day-chip${cur ? '' : ' free'}" data-day="${i}"><strong>${d.slice(0, 3)} ${fromKey(addDays(k, i)).getDate()}</strong><span>${esc(label)}</span></button>`;
    }).join('')}</div>`;
  modal('Which day?', body, {
    onMount(dlg, close) {
      dlg.addEventListener('click', (e) => {
        const b = e.target.closest('[data-day]');
        if (!b) return;
        close();
        setDay(k, Number(b.dataset.day), recipeId);
        toast(`Planned for ${DAYS[b.dataset.day]}`);
      });
    },
  });
}

// =====================================================================
// Recipes
// =====================================================================
function renderRecipes(root) {
  root.innerHTML = `
    <div class="toolbar">
      <div class="searchbox grow">${ICON.search}<input type="search" placeholder="Search ${S.recipes.length} recipes or ingredients" value="${esc(ui.q)}" data-q></div>
      <select data-sort aria-label="Sort">
        <option value="rotation">Due for a comeback</option>
        <option value="rating">Best rated</option>
        <option value="name">A–Z</option>
      </select>
      ${isParent() ? `<button class="btn btn-primary" data-new>${ICON.plus} New</button>` : ''}
    </div>
    <div class="chips">
      <button class="chip${ui.cat === '' ? ' on' : ''}" data-cat="">All</button>
      ${Object.entries(CATEGORIES).map(([id, l]) => `<button class="chip${ui.cat === id ? ' on' : ''}" data-cat="${id}">${l}</button>`).join('')}
      ${Object.entries(SOURCES).filter(([id]) => S.recipes.some((r) => r.source === id)).map(([id, s]) => `<button class="chip${ui.cat === 'src:' + id ? ' on' : ''}" data-cat="src:${id}">${s.short}</button>`).join('')}
    </div>
    <ul class="cards" data-list></ul>`;
  $('[data-sort]', root).value = ui.sort;
  const draw = () => {
    const q = norm(ui.q);
    const list = S.recipes.filter((r) => {
      if (ui.cat.startsWith('src:') ? r.source !== ui.cat.slice(4) : ui.cat && r.category !== ui.cat) return false;
      return !q || norm(r.name).includes(q) || r.ingredients.some((i) => norm(i.item).includes(q)) || (r.tags || []).some((t) => norm(t).includes(q));
    });
    const last = (r) => lastCooked(r.id) || '0000';
    if (ui.sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    else if (ui.sort === 'rating') list.sort((a, b) => (ratingOf(b.id) ?? 0) - (ratingOf(a.id) ?? 0) || a.name.localeCompare(b.name, 'fr'));
    else list.sort((a, b) => last(a).localeCompare(last(b)) || (ratingOf(b.id) ?? 3.6) - (ratingOf(a.id) ?? 3.6));
    $('[data-list]', root).innerHTML = list.length ? list.map((r) => {
      const n = new Set(historyOf(r.id).map((c) => c.date)).size;
      return `<li><button class="card" data-id="${r.id}">
        <span class="day-title">${esc(r.name)}</span>
        <span class="meta">${srcTag(r)} <span class="tag">${esc(CATEGORIES[r.category] || '')}</span>${(r.tags || []).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</span>
        <span class="meta">${stars(ratingOf(r.id))}<span class="small muted">${n ? `${n}× · ` : ''}${ago(lastCooked(r.id))}</span></span>
      </button></li>`;
    }).join('') : `<li class="empty-state">${chef({ mood: 'wow' })}<p>No recipe matches.</p></li>`;
  };
  draw();
  $('[data-q]', root).addEventListener('input', (e) => { ui.q = e.target.value; draw(); });
  $('[data-sort]', root).addEventListener('change', (e) => { ui.sort = e.target.value; draw(); });
  root.addEventListener('click', (e) => {
    const c = e.target.closest('[data-cat]');
    if (c) { ui.cat = c.dataset.cat; shell(); return; }
    const card = e.target.closest('[data-id]');
    if (card) openRecipe(card.dataset.id);
    if (e.target.closest('[data-new]')) editRecipe(null);
  });
}

function openRecipe(id, from = null) {
  const r = recipe(id);
  if (!r) return;
  let people = from ? peopleFor(week(from.weekKey).rows[from.i]) : S.household;
  const base = r.servings || DEFAULT_PEOPLE;
  const ingList = () => r.ingredients.map((i) => `<li><span>${esc(i.item)}</span><span class="muted">${esc(showQty(i.qty, { factor: people / base }))}</span></li>`).join('') || '<li class="muted">None yet.</li>';
  const parent = isParent();
  const hist = historyOf(id);
  const link = recipeLink(r);
  const k = ui.weekKey;
  const w = week(k);
  const suggested = suggestionsFor(k).find((s) => s.recipe_id === id);
  const voted = suggested?.votes.some((v) => v.member_id === S.me.id);
  const body = `
    <div class="meta mb">${srcTag(r)} <span class="tag">${esc(CATEGORIES[r.category] || '')}</span>${nightsOf(r) > 1 ? `<span class="tag tag-nights">${nightsLabel(nightsOf(r))}</span>` : ''}${(r.tags || []).map((t) => `<span class="tag">${esc(t)}</span>`).join('')} ${stars(ratingOf(id))}</div>
    ${link ? `<a class="btn btn-sm mb" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${ICON.link} ${safeUrl(r.url) ? 'Open recipe' : `Search on ${esc(SOURCES[r.source].label)}`}</a>` : ''}
    ${r.notes ? `<p class="notes">${esc(r.notes)}</p>` : ''}
    ${parent ? `<h3>Plan it: week of ${fmtDate(k)}</h3>
    <div class="daypick compact">${DAYS.map((d, i) => `<button class="chip${w.days[i] === id ? ' on' : ''}" data-day="${i}" title="${w.days[i] && w.days[i] !== id ? 'Replaces ' + esc(w.days[i] === OUT ? 'leftovers' : recipe(w.days[i])?.name || '') : ''}">${d.slice(0, 3)}${w.days[i] && w.days[i] !== id ? ' •' : ''}</button>`).join('')}</div>`
    : `<button class="btn btn-primary mb" data-suggest ${voted ? 'disabled' : ''}>${ICON.idea} ${suggested ? (voted ? 'You voted for it this week' : 'Vote for it this week') : 'Suggest it for this week'}</button>`}
    <div class="ing-head"><h3>Ingredients</h3>${unitsToggle(true)}</div>
    <div class="opt-row"><div><strong>People</strong><div class="small muted">Written for ${base}${nightsOf(r) > 1 ? `, enough for ${nightsOf(r)} nights` : ''}</div></div>${stepper(people, 'People')}</div>
    <ul class="ing" data-ing>${ingList()}</ul>
    <h3>Family ratings</h3>
    <ul class="hist">${hist.map((h) => `<li><span class="small">${fmtDate(h.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span> ${who(h.member_id)} ${h.rating ? `<span class="stars">${'★'.repeat(h.rating)}</span>` : '<span class="muted small">cooked</span>'}
      ${h.note ? `<div class="small">${esc(h.note)}</div>` : ''}${parent || h.member_id === S.me.id ? `<button class="icon-btn sm" data-del-h="${h.id}" aria-label="Delete">${ICON.trash}</button>` : ''}</li>`).join('') || '<li class="muted">Not cooked yet.</li>'}</ul>`;
  modal(r.name, body, {
    footer: `${parent ? `<button class="btn btn-ghost" data-edit>${ICON.edit} Edit</button>` : ''}<span class="grow"></span><button class="btn" data-rate>${ICON.star} Rate it</button>`,
    onMount(dlg, close) {
      dlg.addEventListener('click', (e) => {
        const st = e.target.closest('[data-step]');
        if (st) {
          people = Math.min(30, Math.max(1, people + Number(st.dataset.step)));
          $('[data-value]', dlg).textContent = people;
          $('[data-ing]', dlg).innerHTML = ingList();
        }
        const u = e.target.closest('[data-u]');
        if (u) {
          setUnits(u.dataset.u);
          dlg.querySelectorAll('[data-u]').forEach((b) => { b.classList.toggle('on', b === u); b.setAttribute('aria-pressed', b === u); });
          $('[data-ing]', dlg).innerHTML = ingList();
          pending = true;
        }
        const day = e.target.closest('[data-day]');
        if (day) {
          const i = Number(day.dataset.day);
          const removing = w.days[i] === id;
          close();
          setDay(k, i, removing ? null : id);
          toast(removing ? 'Removed from the plan' : `Planned for ${DAYS[i]}`);
        }
        const dh = e.target.closest('[data-del-h]');
        if (dh && confirm('Delete this rating?')) { close(); deleteCook(dh.dataset.delH); }
        if (e.target.closest('[data-edit]')) { close(); editRecipe(id); }
        if (e.target.closest('[data-suggest]')) { close(); const res = suggest({ week: k, recipe_id: id }); toast(res.already ? 'Your vote is in ❤️' : 'Suggested! 💡'); }
        if (e.target.closest('[data-rate]')) {
          close();
          const i = w.days.indexOf(id);
          rateSheet(id, i >= 0 && addDays(k, i) <= todayKey() ? addDays(k, i) : todayKey());
        }
      });
    },
  });
}

function editRecipe(id) {
  const r = id ? structuredClone(recipe(id)) : { id: uid(), name: '', source: 'nyt', url: '', category: 'pasta', tags: [], notes: '', servings: DEFAULT_PEOPLE, nights: 1, ingredients: [] };
  const ingRow = (i = { qty: '', item: '', aisle: 'P' }) => `<div class="ing-row">
      <input placeholder="200 g" value="${esc(i.qty)}" data-f="qty" aria-label="Quantity">
      <input placeholder="Ingredient" value="${esc(i.item)}" data-f="item" aria-label="Ingredient">
      <select data-f="aisle" aria-label="Aisle">${Object.entries(AISLES).map(([c, l]) => `<option value="${c}" ${i.aisle === c ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <button type="button" class="icon-btn sm" data-rm aria-label="Remove">${ICON.x}</button></div>`;
  const body = `
    <label class="field"><span>Name</span><input data-name value="${esc(r.name)}" maxlength="200" required></label>
    <div class="grid2">
      <label class="field"><span>Source</span><select data-source>${Object.entries(SOURCES).map(([v, s]) => `<option value="${v}" ${r.source === v ? 'selected' : ''}>${s.label}</option>`).join('')}</select></label>
      <label class="field"><span>Kind of dish</span><select data-cat>${Object.entries(CATEGORIES).map(([v, l]) => `<option value="${v}" ${r.category === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    </div>
    <div class="grid2">
      <label class="field"><span>Serves (people)</span><input type="number" data-servings min="1" max="30" inputmode="numeric" value="${r.servings || DEFAULT_PEOPLE}"></label>
      <label class="field"><span>Lasts</span><select data-nights>${Array.from({ length: MAX_NIGHTS }, (_, n) => `<option value="${n + 1}" ${nightsOf(r) === n + 1 ? 'selected' : ''}>${nightsLabel(n + 1)}</option>`).join('')}</select></label>
    </div>
    <label class="field"><span>Recipe link</span><input type="url" data-url value="${esc(r.url)}" placeholder="https://cooking.nytimes.com/recipes/…" inputmode="url" autocapitalize="off"></label>
    <label class="check mb"><input type="checkbox" data-weekend ${r.tags?.includes('weekend') ? 'checked' : ''}> Weekend dish (takes time)</label>
    <label class="field"><span>Notes</span><textarea rows="2" data-notes>${esc(r.notes)}</textarea></label>
    <h3>Ingredients <span class="small muted">for the whole dish, metric or US</span></h3>
    <div data-ings>${r.ingredients.map(ingRow).join('')}</div>
    <button type="button" class="btn btn-sm" data-add-ing>${ICON.plus} Ingredient</button>
    <details class="mt"><summary class="small">Paste a list</summary>
      <p class="small muted">One ingredient per line, e.g. “200 g lardons” or “1 cup rice”.</p>
      <textarea rows="4" data-paste></textarea><button type="button" class="btn btn-sm mt" data-parse>Add lines</button></details>`;
  modal(id ? 'Edit recipe' : 'New recipe', body, {
    footer: `${id ? `<button class="btn btn-danger-ghost" data-delete>${ICON.trash} Delete</button>` : ''}<span class="grow"></span><button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" data-save>Save</button>`,
    onMount(dlg, close) {
      const box = $('[data-ings]', dlg);
      dlg.addEventListener('click', (e) => {
        if (e.target.closest('[data-rm]')) e.target.closest('.ing-row').remove();
        if (e.target.closest('[data-add-ing]')) { box.insertAdjacentHTML('beforeend', ingRow()); box.lastElementChild.querySelector('[data-f=item]').focus(); }
        if (e.target.closest('[data-parse]')) {
          const ta = $('[data-paste]', dlg);
          for (const line of ta.value.split('\n').map((l) => l.trim()).filter(Boolean)) {
            const { qty, item: raw } = splitIngredient(line);
            const item = cap(raw || line);
            box.insertAdjacentHTML('beforeend', ingRow({ qty, item, aisle: guessAisle(item) }));
          }
          ta.value = '';
        }
        if (e.target.closest('[data-delete]') && confirm(`Delete “${r.name}” and its ratings?`)) { close(); deleteRecipe(id); }
        if (e.target.closest('[data-save]')) {
          const name = $('[data-name]', dlg).value.trim();
          if (!name) return $('[data-name]', dlg).focus();
          const url = $('[data-url]', dlg).value.trim();
          if (url && !safeUrl(url)) return toast('Links must start with https://', { error: true });
          const tags = (r.tags || []).filter((t) => t !== 'weekend');
          if ($('[data-weekend]', dlg).checked) tags.push('weekend');
          const next = {
            ...r, name, tags, url,
            source: $('[data-source]', dlg).value,
            category: $('[data-cat]', dlg).value,
            notes: $('[data-notes]', dlg).value.trim(),
            servings: Math.min(30, Math.max(1, Math.round(Number($('[data-servings]', dlg).value)) || DEFAULT_PEOPLE)),
            nights: Number($('[data-nights]', dlg).value),
            ingredients: [...box.querySelectorAll('.ing-row')].map((row) => ({
              qty: $('[data-f=qty]', row).value.trim(), item: $('[data-f=item]', row).value.trim(), aisle: $('[data-f=aisle]', row).value,
            })).filter((i) => i.item),
          };
          close();
          upsertRecipe(next);
          toast('Recipe saved');
        }
      });
    },
  });
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Best guess for pasted lines and extra shopping items; the aisle stays editable.
function guessAisle(item) {
  const n = norm(item);
  const has = (words) => words.some((w) => n.includes(w));
  if (has(['frozen', 'fries', 'peas', 'ice cream', 'surgel', 'frites', 'petits pois', 'glace'])) return 'F';
  if (has(['chicken', 'beef', 'pork', 'turkey', 'sausage', 'steak', 'fish', 'salmon', 'cod', 'shrimp', 'prawn', 'lamb', 'veal', 'mince', 'bacon',
    'poulet', 'boeuf', 'porc', 'dinde', 'saucisse', 'poisson', 'saumon', 'cabillaud', 'crevette', 'agneau', 'veau'])) return 'M';
  if (has(['milk', 'cream', 'butter', 'cheese', 'egg', 'yogurt', 'yoghurt', 'mozza', 'parmesan', 'gruyere', 'emmental', 'comte', 'cheddar', 'feta',
    'lardon', 'ham', 'pastry', 'dough', 'burrata', 'ricotta', 'creme', 'lait', 'beurre', 'fromage', 'oeuf', 'œuf', 'yaourt', 'jambon', 'pate a', 'pate feuill', 'pate bris'])) return 'D';
  if (has(['bread', 'baguette', 'bagel', 'brioche', 'bun', 'pain'])) return 'B';
  if (has(['wine', 'beer', 'juice', 'water', 'diaper', 'nappies', 'paper', 'soap', 'detergent', 'vin', 'biere', 'jus', 'couche', 'papier', 'lessive', 'savon', 'eau'])) return 'O';
  if (has(['rice', 'pasta', 'spaghetti', 'noodle', 'flour', 'sugar', 'oil', 'can', 'tin', 'sauce', 'spice', 'lentil', 'chickpea', 'bean', 'tomatoes',
    'passata', 'stock', 'broth', 'tuna', 'coconut', 'coffee', 'tea', 'cereal', 'biscuit', 'cookie', 'chocolate', 'jam', 'honey', 'oat',
    'riz', 'pates', 'farine', 'sucre', 'huile', 'boite', 'conserve', 'epice', 'lentille', 'pois chiche', 'haricots rouges', 'bouillon', 'thon', 'coco', 'cafe', 'the ', 'cereale', 'chocolat', 'confiture'])) return 'S';
  return 'P';
}

// =====================================================================
// Shopping (parents)
// =====================================================================
function renderShop(root) {
  const k = ui.weekKey;
  const sh = shop(k);
  const items = shoppingList(k, getUnits());
  const buy = items.filter((i) => !i.staple);
  const pantry = items.filter((i) => i.staple);
  const done = buy.filter((i) => sh.checked[i.key]).length;
  const w = week(k);
  const meals = w.days.map((d, i) => ({ r: d && d !== OUT && recipe(d), people: peopleFor(w.rows[i]) })).filter((m) => m.r);

  const row = (i) => `<li class="${sh.checked[i.key] ? 'got' : ''}">
      <label><input type="checkbox" data-key="${esc(i.key)}" ${sh.checked[i.key] ? 'checked' : ''}>
      <span class="grow"><span class="item">${esc(i.item)}</span>${i.qty ? ` <span class="qty">${esc(i.qty)}</span>` : ''}
      ${i.recipes.length ? `<span class="from">${i.recipes.map(esc).join(' · ')}</span>` : '<span class="from">Added by hand</span>'}</span></label>
      ${i.extraId ? `<button class="icon-btn sm" data-rm-extra="${i.extraId}" aria-label="Remove">${ICON.x}</button>`
        : `<button class="icon-btn sm" data-staple="${esc(i.item)}" title="${i.staple ? 'Put back on the list' : 'We always have it: move to the pantry check'}" aria-label="Toggle pantry">${ICON.pantry}</button>`}
    </li>`;

  const groups = Object.entries(AISLES).map(([c, label]) => {
    const list = buy.filter((i) => i.aisle === c).sort((a, b) => !!sh.checked[a.key] - !!sh.checked[b.key]);
    return list.length ? `<section class="aisle"><h3>${label}</h3><ul class="shop">${list.map(row).join('')}</ul></section>` : '';
  }).join('');

  root.innerHTML = `
    ${weekNav()}
    ${meals.length ? `<p class="small muted">${meals.length} meal${meals.length > 1 ? 's' : ''} for ${S.household} people${meals.some((m) => m.people !== S.household) ? ' (some for more or fewer)' : ''}: ${meals.map((m) => `${esc(m.r.name)}${m.people !== S.household ? ` (${m.people})` : ''}`).join(' · ')}</p>` : ''}
    <div class="btn-row mb">${unitsToggle(true)}</div>
    <div class="btn-row mb">
      <button class="btn" data-copy>${ICON.copy} Copy</button>
      ${navigator.share ? `<button class="btn" data-share>${ICON.share} Share</button>` : ''}
      ${done ? `<button class="btn btn-ghost" data-reset>Uncheck all</button>` : ''}
      <span class="grow"></span>${buy.length ? `<span class="small muted">${done}/${buy.length} in the basket</span>` : ''}
    </div>
    <form class="row mb" data-extra>
      <input placeholder="Add something else (milk, coffee…)" data-extra-item aria-label="Extra item" enterkeyhint="done">
      <button class="btn" aria-label="Add">${ICON.plus}</button>
    </form>
    ${buy.length ? `<div class="aisles">${groups}</div>` : `<div class="empty-state">${chef({ mood: 'wow' })}<p>Nothing to buy yet. <a href="#week">Plan some meals</a> and their ingredients appear here.</p></div>`}
    ${pantry.length ? `<details class="pantry" ${ui.showPantry ? 'open' : ''}><summary><strong>Pantry check</strong> <span class="muted small">${pantry.length} staples you usually have</span></summary>
      <ul class="shop">${pantry.map(row).join('')}</ul></details>` : ''}`;

  bindWeekNav(root);
  root.addEventListener('change', (e) => {
    const key = e.target.dataset.key;
    if (key == null) return;
    if (e.target.checked) sh.checked[key] = true;
    else delete sh.checked[key];
    saveShop(k);
  });
  root.querySelector('.pantry')?.addEventListener('toggle', (e) => { ui.showPantry = e.target.open; });
  $('[data-extra]', root).addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('[data-extra-item]', root).value.trim();
    if (!v) return;
    sh.extras.push({ id: uid(), item: v, aisle: guessAisle(v) });
    saveShop(k);
    $('[data-extra-item]')?.focus();
  });
  root.addEventListener('click', async (e) => {
    const t = e.target;
    const st = t.closest('[data-staple]');
    if (st) {
      const item = st.dataset.staple;
      const was = isStaple(item);
      setStaples(was ? S.staples.filter((s) => norm(s) !== norm(item)) : [...S.staples, item]);
      toast(was ? `${item}: back on the list` : `${item}: moved to the pantry check`);
    }
    const u = t.closest('[data-u]');
    if (u) { setUnits(u.dataset.u); shell(); return; }
    const rm = t.closest('[data-rm-extra]');
    if (rm) { sh.extras = sh.extras.filter((x) => x.id !== rm.dataset.rmExtra); saveShop(k); }
    if (t.closest('[data-reset]')) { sh.checked = {}; saveShop(k); }
    if (t.closest('[data-copy]') || t.closest('[data-share]')) {
      const text = listText(k, buy.filter((i) => !sh.checked[i.key]));
      if (t.closest('[data-share]')) { try { await navigator.share({ title: 'Shopping list', text }); } catch {} }
      else { try { await navigator.clipboard.writeText(text); toast('List copied'); } catch { toast('Could not copy', { error: true }); } }
    }
  });
}

function listText(k, items) {
  const lines = [`Shopping list, week of ${fmtDate(k, { day: 'numeric', month: 'long' })}`];
  for (const [c, label] of Object.entries(AISLES)) {
    const list = items.filter((i) => i.aisle === c);
    if (!list.length) continue;
    lines.push('', label.toUpperCase(), ...list.map((i) => `☐ ${i.item}${i.qty ? ` (${i.qty})` : ''}`));
  }
  return lines.join('\n');
}

// =====================================================================
// Family (parents): people, staples, backup
// =====================================================================
const WORDS = ['tiger', 'apple', 'rocket', 'cloud', 'pancake', 'dragon', 'sunny', 'banana', 'pirate', 'unicorn', 'robot', 'tomato', 'panda', 'cherry', 'volcano', 'whale'];
const passphrase = () => {
  const r = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
  return `${WORDS[r(WORDS.length)]}-${WORDS[r(WORDS.length)]}-${10 + r(90)}`;
};

function renderFamily(root) {
  const people = [...S.members].sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name) : a.role === 'parent' ? -1 : 1));
  root.innerHTML = `
    ${chefSays('Only the people below can open our kitchen. Kids sign in with their first name and the password you give them.')}
    <div class="family-grid">
    <section class="panel">
      <div class="panel-head"><h2>Family</h2><button class="btn btn-primary btn-sm" data-add>${ICON.plus} Add someone</button></div>
      <ul class="people">${people.map((m) => `<li>
        <span class="big-emoji">${esc(m.emoji)}</span>
        <div class="grow"><strong>${esc(m.name)}</strong>${m.id === S.me.id ? ' <span class="tag">you</span>' : ''}
          <div class="small muted">${m.role === 'parent' ? `Parent · ${esc(m.login)}` : `Kid · signs in as “${esc(m.name)}”`}</div></div>
        ${backend.demo ? '' : `<button class="btn btn-sm btn-ghost" data-pw="${m.id}">Password</button>`}
        ${m.id !== S.me.id ? `<button class="icon-btn sm" data-remove="${m.id}" aria-label="Remove ${esc(m.name)}">${ICON.trash}</button>` : ''}
      </li>`).join('')}</ul>
    </section>
    <section class="panel">
      <h2>Household</h2>
      <div class="opt-row"><div><strong>We usually cook for</strong><div class="small muted">Recipes scale to this. Change it for one meal from its ⋯ menu.</div></div><div data-household>${stepper(S.household, 'People')}</div></div>
    </section>
    <section class="panel">
      <h2>Pantry staples</h2>
      <p class="small muted">Shown as a pantry check instead of on the shopping list. One per line.</p>
      <textarea rows="6" data-staples>${esc(S.staples.join('\n'))}</textarea>
      <button class="btn btn-sm mt" data-save-staples>Save staples</button>
    </section>
    <section class="panel">
      <h2>Backup</h2>
      <p class="small muted">${S.recipes.length} recipes and ${S.cooks.length} ratings. Download a copy now and then. Restoring adds a backup’s recipes, ratings and plans back in.</p>
      <div class="btn-row"><button class="btn" data-export>Download backup</button><label class="btn">Restore from file<input type="file" accept="application/json,.json" data-import hidden></label></div>
    </section>
    ${backend.demo ? '' : `<section class="panel">
      <h2>Start over</h2>
      <p class="small muted">Removes everyone’s sign-in, yours too, so the family can be set up again. Recipes, ratings and plans stay. You’ll need the setup code.</p>
      <button class="btn btn-sm btn-danger-ghost" data-reset-family>Reset the family…</button>
    </section>`}
    </div>`;

  root.addEventListener('click', async (e) => {
    const t = e.target;
    if (t.closest('[data-add]')) addPersonSheet();
    if (t.closest('[data-reset-family]')) return resetScreen();
    const st = t.closest('[data-household] [data-step]');
    if (st) setHousehold(Math.min(30, Math.max(1, S.household + Number(st.dataset.step))));
    const pw = t.closest('[data-pw]');
    if (pw) passwordSheet(member(pw.dataset.pw));
    const rm = t.closest('[data-remove]');
    if (rm) {
      const m = member(rm.dataset.remove);
      if (!confirm(`Remove ${m.name}? They won’t be able to sign in any more.`)) return;
      try { await backend.family('remove', { member_id: m.id }); await reload(); toast(`${m.name} removed`); } catch (err) { toast(err.message, { error: true }); }
    }
    if (t.closest('[data-save-staples]')) {
      setStaples($('[data-staples]', root).value.split('\n').map((s) => s.trim()).filter(Boolean));
      toast('Staples saved');
    }
    if (t.closest('[data-export]')) {
      const blob = new Blob([JSON.stringify(backup(), null, 2)], { type: 'application/json' });
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `meals-backup-${todayKey()}.json` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
  });
  $('[data-import]', root).addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!confirm(`Add the ${data.recipes?.length ?? 0} recipes and history from this backup?`)) return;
      await restore(data);
      toast('Backup restored');
    } catch {
      toast('That file is not a meal backup', { error: true });
    }
  });
}

function addPersonSheet() {
  let role = 'kid';
  let emoji = '🦄';
  const body = `
    <div class="seg mb" role="tablist"><button type="button" class="on" data-role="kid">Kid</button><button type="button" data-role="parent">Parent</button></div>
    <form data-person novalidate>
      <label class="field"><span>First name</span><input name="name" maxlength="40" required autocapitalize="words"></label>
      <label class="field" data-email hidden><span>Email (they sign in with it)</span><input name="email" type="email" inputmode="email" autocapitalize="off"></label>
      <label class="field"><span>Password</span><div class="row"><input name="password" value="${passphrase()}" autocapitalize="off" autocomplete="off" spellcheck="false"><button type="button" class="btn" data-gen>New</button></div></label>
      <p class="small muted" data-hint>Kids sign in with their first name and this password. Write it down for them!</p>
      <h3>Picture</h3>
      <div class="emoji-grid">${EMOJIS.map((e) => `<button type="button" class="${e === emoji ? 'on' : ''}" data-emoji="${e}">${e}</button>`).join('')}</div>
      <p class="error" data-error role="alert"></p>
    </form>`;
  modal('Add someone', body, {
    footer: `<span class="grow"></span><button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" data-save>Add</button>`,
    onMount(dlg, close) {
      const form = $('[data-person]', dlg);
      dlg.addEventListener('click', async (e) => {
        const rb = e.target.closest('[data-role]');
        if (rb) {
          role = rb.dataset.role;
          dlg.querySelectorAll('[data-role]').forEach((b) => b.classList.toggle('on', b === rb));
          $('[data-email]', dlg).hidden = role !== 'parent';
          $('[data-hint]', dlg).textContent = role === 'parent' ? 'Grown-ups sign in with their email and this password, and can change it afterwards.' : 'Kids sign in with their first name and this password. Write it down for them!';
        }
        const em = e.target.closest('[data-emoji]');
        if (em) { emoji = em.dataset.emoji; dlg.querySelectorAll('[data-emoji]').forEach((b) => b.classList.toggle('on', b === em)); }
        if (e.target.closest('[data-gen]')) form.password.value = passphrase();
        const save = e.target.closest('[data-save]');
        if (save) {
          const p = { role, emoji, name: form.name.value.trim(), email: form.email.value.trim(), password: form.password.value };
          if (!p.name) return form.name.focus();
          if (p.password.length < 8) return ($('[data-error]', dlg).textContent = 'Passwords need at least 8 characters.');
          save.disabled = true;
          try {
            await backend.family('add', p);
            close();
            await reload();
            toast(`${p.name} can sign in now`);
          } catch (err) {
            save.disabled = false;
            $('[data-error]', dlg).textContent = err.message;
          }
        }
      });
    },
  });
}

// Supabase signs you out everywhere when your own password changes, so sign
// straight back in with the new one. That also proves the new one works.
async function changePassword(m, pw) {
  await backend.family('set_password', { member_id: m.id, password: pw });
  if (m.id !== S.me.id) return;
  try {
    await backend.signIn(S.me.login, pw);
  } catch {
    throw new Error('Your password changed, but signing in with it didn’t work. Sign in again with the new password.');
  }
}

function passwordSheet(m) {
  const body = `<p>New password for <strong>${esc(m.emoji)} ${esc(m.name)}</strong></p>
    <div class="row"><input data-pw value="${m.id === S.me.id ? '' : passphrase()}" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="8+ characters"><button type="button" class="btn" data-gen>New</button></div>
    <p class="error" data-error role="alert"></p>`;
  modal('Change password', body, {
    footer: `<span class="grow"></span><button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" data-save>Save</button>`,
    onMount(dlg, close) {
      $('[data-gen]', dlg).onclick = () => ($('[data-pw]', dlg).value = passphrase());
      $('[data-save]', dlg).onclick = async () => {
        const pw = $('[data-pw]', dlg).value;
        if (pw.length < 8) return ($('[data-error]', dlg).textContent = 'Passwords need at least 8 characters.');
        try { await changePassword(m, pw); close(); toast('Password changed'); } catch (err) { $('[data-error]', dlg).textContent = err.message; }
      };
    },
  });
}

// =====================================================================
// Boot, refresh
// =====================================================================
let timer = null;
function startPolling() {
  stopPolling();
  // Other family members' changes show up when the app comes back to the
  // foreground, and every minute while it is open.
  timer = setInterval(() => { if (document.visibilityState === 'visible') reload({ quiet: true }).catch(() => {}); }, 60000);
}
function stopPolling() { clearInterval(timer); timer = null; }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.me && timer) reload({ quiet: true }).catch(() => {}); });

async function boot() {
  if (!backend) {
    if (!isDemo() && !isConfigured()) return notConfigured();
    backend = createBackend();
    init(backend, { error: (e) => toast(e.message || 'Could not save. Check your connection.', { error: true }) });
    onChange(render);
    window.addEventListener('hashchange', () => { if (S.me) { shell(); window.scrollTo(0, 0); } });
  }
  screen(`<div class="login">${chef({ face: true })}<p class="muted">Loading…</p></div>`);
  let me = null;
  try {
    me = await backend.currentMember();
  } catch (e) {
    return loginScreen({ error: e.message });
  }
  if (!me) { S.me = null; return loginScreen(); }
  S.me = me;
  try {
    await reload();
    await seedIfEmpty();
  } catch (e) {
    screen(`<div class="login">${chef({ mood: 'wow' })}<h1>Oops!</h1><p class="muted">${esc(e.message)}</p><button class="btn" data-retry>Try again</button></div>`);
    $('[data-retry]').onclick = () => location.reload();
    return;
  }
  shell();
  startPolling();
}

boot();

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
