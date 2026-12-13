// Family Hub: the shell. Header (date + clock + status), three tabs, the tab
// bar, pairing and the debug overlay. Each tab loads and shows its own data,
// so one failing source never blanks the rest. See hub/PLAN.md.
import { t, ago, setLanguage } from './i18n.js';
import { clockParts, formatDay, today, msToNextMinute } from './time.js';
import { load, pairFromHash, isPaired, isMock } from './api.js';
import { installDebug, longPressOpens, report } from './debug.js';
import { installIdle } from './idle.js';
import { createCalendar } from './tabs/calendar.js';
import { createMenus } from './tabs/menus.js';
import { createPhotos } from './tabs/photos.js';

const TABS = [
  { id: 'calendar', icon: '📅', create: createCalendar },
  { id: 'menus', icon: '🍽️', create: createMenus },
  { id: 'photos', icon: '🖼️', create: createPhotos },
];
const CHROME_MS = 8000;

const state = { cfg: null, cfgSource: '', tab: '', views: {}, tickers: [], sources: {} };

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

function buildShell() {
  const app = document.getElementById('app');
  app.textContent = '';

  const header = el('header', 'top');
  const date = el('div', 'top-date');
  const status = el('div', 'top-status');
  const clock = el('div', 'top-clock');
  header.append(date, status, clock);

  const main = el('main', 'panels');
  const bar = el('nav', 'tabbar');
  bar.setAttribute('role', 'tablist');
  for (const tab of TABS) {
    const b = el('button', 'tabbar-btn');
    b.type = 'button';
    b.dataset.tab = tab.id;
    b.setAttribute('role', 'tab');
    b.append(el('span', 'tabbar-icon', tab.icon), el('span', 'tabbar-label', t(`tab.${tab.id}`)));
    b.addEventListener('click', () => showTab(tab.id));
    bar.append(b);
  }

  app.append(header, main, bar);
  longPressOpens(clock);
  return { app, header, date, status, clock, main, bar };
}

let shell;
let chromeTimer = 0;

function renderClock() {
  if (!state.cfg) return;
  const now = new Date();
  const { time, suffix } = clockParts(now, state.cfg);
  shell.clock.textContent = '';
  shell.clock.append(el('span', 'top-clock-time', time));
  if (suffix) shell.clock.append(el('span', 'top-clock-suffix', suffix));
  shell.date.textContent = formatDay(today(state.cfg.tz, now), state.cfg.locale, { weekday: 'long', month: 'long', day: 'numeric' });
  for (const fn of state.tickers) fn(now);
  renderStatus();
}

function startClock() {
  renderClock();
  setTimeout(() => {
    startClock();
  }, msToNextMinute());
}

// One small badge: not paired, sample data, or offline since when.
function renderStatus() {
  const all = Object.keys(state.sources).map((k) => state.sources[k]);
  let badge = null;
  if (!isMock && (!isPaired() || state.tokenRejected)) badge = ['unpaired', t('status.unpaired')];
  else if (all.some((s) => s.source === 'cache')) {
    const oldest = Math.min.apply(null, all.filter((s) => s.source === 'cache').map((s) => s.at));
    badge = ['offline', t('status.offline', { ago: ago(oldest) })];
  } else if (isMock || all.some((s) => s.source === 'sample')) badge = ['sample', t('status.sample')];
  shell.status.textContent = '';
  if (badge) shell.status.append(el('span', `badge badge-${badge[0]}`, badge[1]));
}

/** Tabs report where their data came from, for the status badge. */
function setSource(route, res) {
  state.sources[route] = { source: res.source, at: res.at };
  renderStatus();
}

function showTab(id) {
  if (!TABS.some((tab) => tab.id === id)) id = 'calendar';
  if (state.tab === id) return;
  const previous = state.views[state.tab];
  if (previous) {
    previous.el.hidden = true;
    previous.hide();
  }
  state.tab = id;
  let view = state.views[id];
  if (!view) {
    const tab = TABS.find((x) => x.id === id);
    view = tab.create({ cfg: state.cfg, el, onTick: (fn) => state.tickers.push(fn), report, setSource });
    view.el.classList.add('panel', `panel-${id}`);
    shell.main.append(view.el);
    state.views[id] = view;
  }
  view.el.hidden = false;
  view.show();
  document.body.dataset.tab = id;
  for (const b of shell.bar.children) b.setAttribute('aria-selected', String(b.dataset.tab === id));
  hideChromeSoon();
}

// On Photos the header and tab bar stay hidden; a tap shows them for 8 s.
function hideChromeSoon() {
  clearTimeout(chromeTimer);
  document.body.classList.toggle('chrome-shown', state.tab === 'photos');
  if (state.tab === 'photos') chromeTimer = setTimeout(() => document.body.classList.remove('chrome-shown'), CHROME_MS);
}

async function loadConfig() {
  const res = await load('config');
  state.cfg = res.data;
  state.cfgSource = res.source;
  state.sources.config = { source: res.source, at: res.at };
  setLanguage(state.cfg.locale);
}

async function boot() {
  pairFromHash();
  installDebug(() => ({
    Tab: state.tab,
    Config: state.cfg ? `${state.cfg.tz} · ${state.cfg.locale} · ${state.cfgSource}` : '(none)',
  }));
  installIdle();

  shell = buildShell();
  try {
    await loadConfig();
  } catch (e) {
    // Never paired correctly, or the function is down with nothing cached: show the
    // sample config so the screen still has a clock, and say why in the overlay.
    report('config', e);
    state.tokenRejected = e.status === 401;
    const mock = await import('./mock.js');
    state.cfg = mock.sample('config', {});
    state.cfgSource = 'sample';
    state.sources.config = { source: 'sample', at: Date.now() };
  }
  document.documentElement.lang = state.cfg.locale;
  renderStatus();
  startClock();

  shell.main.addEventListener('click', () => {
    if (state.tab === 'photos') hideChromeSoon();
  });
  const start = new URLSearchParams(location.search).get('tab');
  showTab(start || 'calendar');
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') renderClock();
  });
}

boot().catch((e) => report('boot', e));
