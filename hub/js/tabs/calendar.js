// Calendar tab: Week (7 agenda columns, not a time grid) and Day views.
// Data: GET /hub/calendar?start&end, every 5 minutes and when the screen wakes.
import { t } from '../i18n.js';
import { addDays, clockParts, daysBetween, formatDay, formatTime, startOfWeek, today, zoned } from '../time.js';
import { load } from '../api.js';
import { button, el, message, onSwipe, textOn, tint } from './shared.js';

const POLL_MS = 5 * 60 * 1000;

export function createCalendar(ctx) {
  const cfg = ctx.cfg;
  const root = el('section');
  const s = { mode: 'week', anchor: today(cfg.tz), data: null, seq: 0, shownDay: today(cfg.tz), shownKey: '' };

  const toolbar = el('div', 'toolbar');
  const seg = el('div', 'seg');
  const weekBtn = button('seg-btn', t('cal.week'), () => setMode('week'));
  const dayBtn = button('seg-btn', t('cal.day'), () => setMode('day'));
  seg.append(weekBtn, dayBtn);
  const title = el('h1', 'toolbar-title');
  const prev = button('icon-btn', '◀', () => move(-1), t('cal.prev'));
  const next = button('icon-btn', '▶', () => move(1), t('cal.next'));
  const todayBtn = button('btn', t('cal.today'), () => {
    s.anchor = today(cfg.tz);
    refresh();
  });
  toolbar.append(seg, el('div', 'toolbar-spacer'), prev, title, next, el('div', 'toolbar-spacer'), todayBtn);

  const body = el('div', 'cal-body');
  root.append(toolbar, body);
  onSwipe(body, move);

  function range() {
    if (s.mode === 'day') return { start: s.anchor, days: 1 };
    return { start: startOfWeek(s.anchor, cfg.weekStartsOn), days: 7 };
  }

  function setMode(mode) {
    s.mode = mode;
    refresh();
  }

  function move(dir) {
    s.anchor = addDays(s.anchor, dir * (s.mode === 'week' ? 7 : 1));
    refresh();
  }

  function renderToolbar() {
    const r = range();
    weekBtn.setAttribute('aria-pressed', String(s.mode === 'week'));
    dayBtn.setAttribute('aria-pressed', String(s.mode === 'day'));
    const short = { month: 'short', day: 'numeric' };
    title.textContent = s.mode === 'day'
      ? formatDay(r.start, cfg.locale, { weekday: 'long', month: 'long', day: 'numeric' })
      : `${formatDay(r.start, cfg.locale, short)} – ${formatDay(addDays(r.start, 6), cfg.locale, short)}`;
  }

  async function refresh() {
    renderToolbar();
    const r = range();
    const seq = ++s.seq;
    if (!s.data) body.replaceChildren(message('loading', t('state.loading')));
    try {
      const res = await load('calendar', { start: r.start, end: addDays(r.start, r.days) }, { cfg });
      if (seq !== s.seq) return;
      ctx.setSource('calendar', res);
      // A poll that brings nothing new leaves the screen (and its scroll positions) alone.
      const key = `${s.mode}|${r.start}|${JSON.stringify(res.data)}`;
      s.data = res.data;
      if (key !== s.shownKey) {
        s.shownKey = key;
        render();
      }
    } catch (e) {
      if (seq !== s.seq) return;
      ctx.report('calendar', e);
      s.shownKey = '';
      body.replaceChildren(message('error', t('state.error'), refresh));
    }
  }

  function render() {
    const r = range();
    const now = new Date();
    const days = [];
    for (let i = 0; i < r.days; i++) days.push(addDays(r.start, i));
    const { spans, timed } = sortEvents(s.data, cfg.tz, days);
    s.shownDay = today(cfg.tz, now);
    body.replaceChildren(s.mode === 'week'
      ? weekView(days, spans, timed, now)
      : dayView(days[0], spans, timed, now));
  }

  function weekView(days, spans, timed, now) {
    const todayIso = today(cfg.tz, now);
    const grid = el('div', 'week');
    for (const d of days) {
      const head = el('div', 'week-head');
      if (d === todayIso) head.classList.add('is-today');
      if (d < todayIso) head.classList.add('is-past');
      head.append(
        el('span', 'week-head-wd', formatDay(d, cfg.locale, { weekday: 'short' })),
        el('span', 'week-head-day', formatDay(d, cfg.locale, { day: 'numeric' })),
      );
      grid.append(head);
    }

    if (spans.length) {
      const lane = el('div', 'week-spans');
      for (const ev of spans) {
        const from = Math.max(0, daysBetween(days[0], ev.first));
        const to = Math.min(7, daysBetween(days[0], ev.endExcl));
        if (to <= from) continue;
        const bar = spanBar(ev);
        bar.style.gridColumn = `${from + 1} / ${to + 1}`;
        if (ev.first < days[0]) bar.classList.add('cont-left');
        if (ev.endExcl > addDays(days[0], 7)) bar.classList.add('cont-right');
        lane.append(bar);
      }
      grid.append(lane);
    }

    for (const d of days) {
      const col = el('div', 'week-col');
      if (d === todayIso) col.classList.add('is-today');
      const list = timed.filter((ev) => ev.day === d);
      if (!list.length) col.append(el('p', 'week-empty', '—'));
      for (const ev of list) col.append(card(ev, now));
      grid.append(col);
    }
    return grid;
  }

  function dayView(day, spans, timed, now) {
    const todayIso = today(cfg.tz, now);
    const wrap = el('div', 'day');
    const bars = spans.filter((ev) => ev.first <= day && ev.endExcl > day);
    if (bars.length) {
      const lane = el('div', 'day-spans');
      for (const ev of bars) lane.append(spanBar(ev));
      wrap.append(lane);
    }
    const list = timed.filter((ev) => ev.day === day);
    if (!list.length && !bars.length) {
      wrap.append(message('empty', day === todayIso ? t('cal.emptyDay') : t('cal.emptyOtherDay')));
      return wrap;
    }
    const ol = el('ol', 'day-list');
    let nowShown = day !== todayIso;
    for (const ev of list) {
      if (!nowShown && ev.end > now) {
        ol.append(nowLine(now));
        nowShown = true;
      }
      ol.append(dayItem(ev, now));
    }
    if (!nowShown && list.length) ol.append(nowLine(now));
    wrap.append(ol);
    return wrap;
  }

  function calendarOf(ev) {
    return (s.data.calendars || []).find((c) => c.id === ev.calendarId) || { color: '#777777', emoji: '' };
  }

  function spanBar(ev) {
    const c = calendarOf(ev);
    const bar = el('div', 'span-bar');
    bar.style.backgroundColor = c.color;
    bar.style.color = textOn(c.color);
    bar.textContent = `${c.emoji ? c.emoji + ' ' : ''}${ev.title}`;
    return bar;
  }

  function card(ev, now) {
    const c = calendarOf(ev);
    const box = el('div', 'ev');
    box.style.borderLeftColor = c.color;
    box.style.backgroundColor = tint(c.color, 0.1);
    if (ev.end <= now) box.classList.add('is-past');
    box.append(el('div', 'ev-time', formatTime(ev.start, cfg)), el('div', 'ev-title', `${c.emoji ? c.emoji + ' ' : ''}${ev.title}`));
    return box;
  }

  function dayItem(ev, now) {
    const c = calendarOf(ev);
    const li = el('li', 'day-ev');
    li.style.borderLeftColor = c.color;
    li.style.backgroundColor = tint(c.color, 0.1);
    if (ev.end <= now) li.classList.add('is-past');
    const { time, suffix } = clockParts(ev.start, cfg);
    const when = el('div', 'day-ev-time', time);
    if (suffix) when.append(el('small', '', suffix));
    const main = el('div', 'day-ev-main');
    main.append(el('div', 'day-ev-title', `${c.emoji ? c.emoji + ' ' : ''}${ev.title}`));
    const sub = [t('cal.until', { time: formatTime(ev.end, cfg) })];
    if (ev.location) sub.push(ev.location);
    main.append(el('div', 'day-ev-sub', sub.join(' · ')));
    li.append(when, main);
    return li;
  }

  function nowLine(now) {
    const li = el('li', 'now-line');
    li.append(el('span', 'now-line-label', `${t('cal.now')} · ${formatTime(now, cfg)}`));
    return li;
  }

  // Poll while the tab is showing; catch up when the screen wakes or the tab is shown again.
  setInterval(() => {
    if (!root.hidden && document.visibilityState === 'visible') refresh();
  }, POLL_MS);
  document.addEventListener('visibilitychange', () => {
    if (!root.hidden && document.visibilityState === 'visible') refresh();
  });

  ctx.onTick((now) => {
    // Re-render when the day turns, and every minute in Day view for the "now" line and dimming.
    if (!s.data || root.hidden) return;
    if (today(cfg.tz, now) !== s.shownDay || s.mode === 'day') render();
  });

  return {
    el: root,
    show() {
      refresh();
    },
    hide() {},
  };
}

/**
 * Splits events into spans (all-day and multi-day, drawn as bars) and timed
 * events (cards), each tagged with its local days in tz.
 */
export function sortEvents(data, tz, days) {
  const spans = [];
  const timed = [];
  for (const e of (data && data.events) || []) {
    if (e.allDay) {
      const first = e.start.slice(0, 10);
      let endExcl = (e.end || '').slice(0, 10);
      if (!endExcl || endExcl <= first) endExcl = addDays(first, 1);
      spans.push({ ...e, first, endExcl });
      continue;
    }
    const start = new Date(e.start);
    const end = new Date(e.end || e.start);
    const day = zoned(start, tz).date;
    const lastDay = zoned(new Date(Math.max(start.getTime(), end.getTime() - 1)), tz).date;
    if (lastDay !== day) spans.push({ ...e, start, end, first: day, endExcl: addDays(lastDay, 1) });
    else if (days.indexOf(day) !== -1) timed.push({ ...e, start, end, day });
  }
  spans.sort((a, b) => (a.first < b.first ? -1 : a.first > b.first ? 1 : daysBetween(b.first, b.endExcl) - daysBetween(a.first, a.endExcl)));
  timed.sort((a, b) => a.start - b.start);
  return { spans, timed };
}
