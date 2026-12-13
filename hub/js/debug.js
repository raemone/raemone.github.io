// On-screen debug overlay, because the iPad has no Web Inspector without a Mac.
// It collects uncaught errors and rejected promises, counts page loads (a
// Safari reload under memory pressure shows up as a jump), and sends errors to
// the function's /log route. Opens with a 5-second press on the clock.
import { t } from './i18n.js';
import { postLog, isPaired, isMock } from './api.js';

const BOOTS_KEY = 'hub.debug.boots';
const ERRORS_KEY = 'hub.debug.errors';
const MAX_KEPT = 30;
const LONG_PRESS_MS = 5000;

const startedAt = Date.now();
let errors = [];
let boots = 0;
let sent = [];
let overlay = null;
let info = () => ({});
let version = '';

function load(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v === null ? fallback : v;
  } catch {
    return fallback;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore: storage full or blocked.
  }
}

/** Records an error, keeps the last few across reloads, and logs it to the server (at most 10 an hour). */
export function report(source, error) {
  const entry = {
    level: 'error',
    source,
    message: String((error && error.message) || error || 'Unknown error').slice(0, 500),
    stack: String((error && error.stack) || '').slice(0, 2000),
    at: new Date().toISOString(),
    version,
    ua: navigator.userAgent,
  };
  errors.push(entry);
  errors = errors.slice(-MAX_KEPT);
  save(ERRORS_KEY, errors);
  document.documentElement.classList.add('has-errors');
  if (overlay) render();

  const hourAgo = Date.now() - 3600000;
  sent = sent.filter((ms) => ms > hourAgo);
  if (sent.length < 10) {
    sent.push(Date.now());
    postLog(entry);
  }
}

/** Starts collecting. getInfo() returns extra lines for the overlay (tab, config…). */
export function installDebug(getInfo) {
  info = getInfo || info;
  errors = load(ERRORS_KEY, []);
  boots = load(BOOTS_KEY, 0) + 1;
  save(BOOTS_KEY, boots);
  if (errors.length) document.documentElement.classList.add('has-errors');

  window.addEventListener('error', (e) => report('window.onerror', e.error || `${e.message} (${e.filename}:${e.lineno})`));
  window.addEventListener('unhandledrejection', (e) => report('unhandledrejection', e.reason));

  fetch(`version.txt?t=${Date.now()}`, { cache: 'no-store' })
    .then((r) => (r.ok ? r.text() : ''))
    .then((v) => { version = v.trim().slice(0, 12); })
    .catch(() => {});
}

/** A 5-second press on el opens the overlay. */
export function longPressOpens(el) {
  let timer = 0;
  const cancel = () => clearTimeout(timer);
  el.addEventListener('pointerdown', () => {
    cancel();
    timer = setTimeout(open, LONG_PRESS_MS);
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(type, cancel);
  // Stop iOS from offering to select or copy the clock while it's held.
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}

function row(label, value) {
  const tr = document.createElement('tr');
  const th = document.createElement('th');
  const td = document.createElement('td');
  th.textContent = label;
  td.textContent = value;
  tr.append(th, td);
  return tr;
}

function button(label, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

function render() {
  overlay.textContent = '';
  const panel = document.createElement('div');
  panel.className = 'debug-panel';

  const h = document.createElement('h2');
  h.textContent = t('debug.title');
  const table = document.createElement('table');
  const uptime = Math.round((Date.now() - startedAt) / 60000);
  const lines = Object.assign({
    Version: version || '(local)',
    'Page loads': String(boots),
    'Up for': `${uptime} min`,
    'Image elements': String(document.getElementsByTagName('img').length),
    'DOM nodes': String(document.getElementsByTagName('*').length),
    Paired: isMock ? 'mock' : isPaired() ? 'yes' : 'no',
    Screen: `${innerWidth}×${innerHeight} @${devicePixelRatio}x`,
    Standalone: String(Boolean(navigator.standalone)),
  }, info());
  for (const k of Object.keys(lines)) table.append(row(k, lines[k]));

  const list = document.createElement('ol');
  list.className = 'debug-errors';
  if (!errors.length) {
    const li = document.createElement('li');
    li.textContent = t('debug.noErrors');
    list.append(li);
  }
  for (const e of errors.slice().reverse()) {
    const li = document.createElement('li');
    li.textContent = `${e.at.slice(5, 19).replace('T', ' ')} · ${e.source}: ${e.message}${e.stack ? '\n' + e.stack : ''}`;
    list.append(li);
  }

  const actions = document.createElement('div');
  actions.className = 'debug-actions';
  actions.append(
    button(t('debug.close'), close),
    button(t('debug.reload'), () => location.reload()),
    button(t('debug.clear'), () => {
      errors = [];
      save(ERRORS_KEY, errors);
      document.documentElement.classList.remove('has-errors');
      render();
    }),
    button(t('debug.test'), () => setTimeout(() => {
      throw new Error('Test error from the debug overlay');
    })),
  );

  panel.append(h, table, actions, list);
  overlay.append(panel);
}

export function open() {
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.className = 'debug';
    overlay.setAttribute('role', 'dialog');
    document.body.append(overlay);
  }
  render();
}

function close() {
  if (overlay) overlay.remove();
  overlay = null;
}
