// Menus tab: the week's dinners from the meal app, always Monday to Sunday
// like meals/. Read-only: no edit controls, no recipe links.
// Data: GET /hub/menus?week=<Monday> (sample data until M3).
import { t } from '../i18n.js';
import { addDays, formatDay, mondayOf, today } from '../time.js';
import { load } from '../api.js';
import { button, el, message, onSwipe } from './shared.js';

export function createMenus(ctx) {
  const cfg = ctx.cfg;
  const root = el('section');
  const s = { week: mondayOf(today(cfg.tz)), data: null, seq: 0, shownDay: today(cfg.tz) };

  const toolbar = el('div', 'toolbar');
  const title = el('h1', 'toolbar-title');
  const thisWeek = button('btn', t('menus.thisWeek'), () => {
    s.week = mondayOf(today(cfg.tz));
    refresh();
  });
  toolbar.append(
    el('div', 'toolbar-spacer'),
    button('icon-btn', '◀', () => move(-1), t('cal.prev')),
    title,
    button('icon-btn', '▶', () => move(1), t('cal.next')),
    el('div', 'toolbar-spacer'),
    thisWeek,
  );
  const body = el('div', 'menus-body');
  root.append(toolbar, body);
  onSwipe(body, move);

  function move(dir) {
    s.week = addDays(s.week, 7 * dir);
    refresh();
  }

  async function refresh() {
    const short = { month: 'short', day: 'numeric' };
    title.textContent = `${formatDay(s.week, cfg.locale, short)} – ${formatDay(addDays(s.week, 6), cfg.locale, short)}`;
    thisWeek.hidden = s.week === mondayOf(today(cfg.tz));
    const seq = ++s.seq;
    if (!s.data) body.replaceChildren(message('loading', t('state.loading')));
    try {
      const res = await load('menus', { week: s.week }, { cfg });
      if (seq !== s.seq) return;
      s.data = res.data;
      ctx.setSource('menus', res);
      render();
    } catch (e) {
      if (seq !== s.seq) return;
      ctx.report('menus', e);
      body.replaceChildren(message('error', t('state.error'), refresh));
    }
  }

  function render() {
    const now = today(cfg.tz);
    s.shownDay = now;
    const grid = el('div', 'menu-week');
    for (const day of s.data.days || []) grid.append(dayCard(day, now));
    body.replaceChildren(grid);
  }

  function dayCard(day, now) {
    const card = el('article', `menu-day kind-${day.kind}`);
    if (day.date === now) card.classList.add('is-today');
    if (day.date < now) card.classList.add('is-past');
    if (day.date < now && day.cooked) card.classList.add('is-cooked');

    const head = el('header', 'menu-day-head');
    head.append(
      el('span', 'menu-day-wd', formatDay(day.date, cfg.locale, { weekday: day.date === now ? 'long' : 'short' })),
      el('span', 'menu-day-date', formatDay(day.date, cfg.locale, { day: 'numeric' })),
    );
    if (day.date === now) head.append(el('span', 'menu-day-today', t('menus.today')));
    card.append(head);

    const main = el('div', 'menu-day-main');
    if (day.kind === 'meal') {
      main.append(el('p', 'menu-dish', day.title));
      if (day.category) main.append(el('p', 'menu-cat', t(`category.${day.category}`)));
    } else if (day.kind === 'leftovers') {
      main.append(el('p', 'menu-icon', '🔁'), el('p', 'menu-note', t('menus.leftovers', { title: day.title })));
    } else if (day.kind === 'out') {
      main.append(el('p', 'menu-icon', '🍽️'), el('p', 'menu-note', t('menus.out')));
    } else {
      main.append(el('p', 'menu-none', t('menus.none')));
    }
    card.append(main);
    return card;
  }

  ctx.onTick((now) => {
    if (s.data && !root.hidden && today(cfg.tz, now) !== s.shownDay) render();
  });

  return {
    el: root,
    show() {
      refresh();
    },
    hide() {},
  };
}
