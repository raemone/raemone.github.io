import { S } from '../store.js';
import { phaseColor } from '../schema.js';
import { esc, today, toISO, parseISO, fmtDate, fmtDateLong, addDays, download } from '../util.js';
import { ICONS } from '../ui.js';
import { editTask, editEvent } from '../editors.js';

let cursor = null; // first day of the shown month (ISO)
let selected = null;

function itemsOn(day) {
  const out = [];
  if (S.settings.move_date === day) out.push({ kind: 'move', title: 'Move day', color: 'var(--red)' });
  for (const e of S.data.events) if (e.date === day) out.push({ kind: 'event', id: e.id, title: e.title, time: e.start_time, color: 'var(--blue)' });
  for (const t of S.data.tasks) {
    if (t.end === day) out.push({ kind: 'due', id: t.id, title: t.title, done: t.status === 'done', color: phaseColor(t.phase) });
    else if (t.start === day) out.push({ kind: 'start', id: t.id, title: t.title, done: t.status === 'done', color: phaseColor(t.phase) });
  }
  const rank = { move: 0, event: 1, due: 2, start: 3 };
  return out.sort((a, b) => rank[a.kind] - rank[b.kind] || (a.time || '').localeCompare(b.time || ''));
}

export function render(el) {
  const t0 = today();
  if (!cursor) cursor = t0.slice(0, 8) + '01';
  if (!selected) selected = t0;
  const first = parseISO(cursor);
  const monthName = first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  // Weeks start on Monday.
  const lead = (first.getDay() + 6) % 7;
  const gridStart = addDays(cursor, -lead);
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const weeks = Math.ceil((lead + daysInMonth) / 7);

  let cells = '';
  for (let i = 0; i < weeks * 7; i++) {
    const day = addDays(gridStart, i);
    const inMonth = day.slice(0, 7) === cursor.slice(0, 7);
    const items = itemsOn(day);
    const shown = items.slice(0, 3);
    cells += `<button class="day ${inMonth ? '' : 'out'} ${day === t0 ? 'is-today' : ''} ${day === selected ? 'is-sel' : ''} ${items.some((x) => x.kind === 'move') ? 'is-move' : ''}" data-day="${day}">
      <span class="day-n">${parseISO(day).getDate()}</span>
      <span class="day-items">${shown.map((x) => `<span class="ev ev-${x.kind} ${x.done ? 'done' : ''}" style="--c:${x.color}">${esc(x.title)}</span>`).join('')}${items.length > 3 ? `<span class="ev-more">+${items.length - 3}</span>` : ''}</span>
      <span class="day-dots">${items.slice(0, 4).map((x) => `<i style="--c:${x.color}"></i>`).join('')}</span>
    </button>`;
  }

  const sel = itemsOn(selected);
  el.innerHTML = `
    <div class="toolbar">
      <h1>Calendar</h1>
      <div class="toolbar-actions">
        <button class="btn" data-ics title="Download an .ics file to import into Google, Apple or Outlook calendar">${ICONS.download}<span>Export .ics</span></button>
        <button class="btn btn-primary" data-new>${ICONS.plus}<span>Event</span></button>
      </div>
    </div>
    <div class="cal-nav">
      <button class="icon-btn" data-prev aria-label="Previous month">${ICONS.left}</button>
      <h2>${esc(monthName)}</h2>
      <button class="icon-btn" data-next aria-label="Next month">${ICONS.right}</button>
      <button class="btn btn-sm" data-today>Today</button>
      ${S.settings.move_date ? `<button class="btn btn-sm" data-moveday>${ICONS.flag}<span>Move day</span></button>` : ''}
    </div>
    <div class="cal">
      ${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<div class="dow">${d}</div>`).join('')}
      ${cells}
    </div>
    <section class="card agenda">
      <h2>${esc(fmtDateLong(selected))}</h2>
      ${
        sel.length
          ? `<div class="list">${sel
              .map((x) =>
                x.kind === 'move'
                  ? `<div class="item"><span class="item-ico red">${ICONS.flag}</span><span class="item-main"><b>Move day</b></span></div>`
                  : `<button class="item" data-${x.kind === 'event' ? 'event' : 'task'}="${esc(x.id)}"><span class="dot" style="--c:${x.color}"></span><span class="item-main"><b class="${x.done ? 'strike' : ''}">${esc(x.title)}</b><small>${x.kind === 'event' ? `Event${x.time ? ` · ${esc(x.time)}` : ''}` : x.kind === 'due' ? 'Task due' : 'Task starts'}</small></span></button>`,
              )
              .join('')}</div>`
          : '<p class="muted">Nothing on this day.</p>'
      }
      <button class="btn btn-sm" data-add-here>${ICONS.plus}<span>Add an event on ${esc(fmtDate(selected))}</span></button>
    </section>`;

  const go = (iso) => {
    cursor = iso.slice(0, 8) + '01';
    render(el);
  };
  el.querySelector('[data-prev]').onclick = () => {
    const d = parseISO(cursor);
    go(toISO(new Date(d.getFullYear(), d.getMonth() - 1, 1)));
  };
  el.querySelector('[data-next]').onclick = () => {
    const d = parseISO(cursor);
    go(toISO(new Date(d.getFullYear(), d.getMonth() + 1, 1)));
  };
  el.querySelector('[data-today]').onclick = () => {
    selected = t0;
    go(t0);
  };
  el.querySelector('[data-moveday]')?.addEventListener('click', () => {
    selected = S.settings.move_date;
    go(selected);
  });
  el.querySelector('.cal').addEventListener('click', (e) => {
    const d = e.target.closest('[data-day]')?.dataset.day;
    if (!d) return;
    selected = d;
    if (d.slice(0, 7) !== cursor.slice(0, 7)) cursor = d.slice(0, 8) + '01';
    render(el);
    el.querySelector('.agenda')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  el.querySelector('[data-new]').onclick = () => editEvent(null, { date: selected });
  el.querySelector('[data-add-here]').onclick = () => editEvent(null, { date: selected });
  el.querySelectorAll('.agenda [data-task]').forEach((b) => (b.onclick = () => editTask(S.data.tasks.find((t) => t.id === b.dataset.task))));
  el.querySelectorAll('.agenda [data-event]').forEach((b) => (b.onclick = () => editEvent(S.data.events.find((x) => x.id === b.dataset.event))));
  el.querySelector('[data-ics]').onclick = exportIcs;
}

// ---- iCalendar export (events, task due dates, move day)
function icsEscape(s) {
  return String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, (c) => '\\' + c);
}

function exportIcs() {
  const ymd = (d) => d.replace(/-/g, '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Move to France//Planner//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Move to France'];
  const add = (uidv, summary, date, { start, end, desc = '', loc = '' } = {}) => {
    lines.push('BEGIN:VEVENT', `UID:${uidv}@move-planner`, `DTSTAMP:${stamp}`);
    if (start) {
      lines.push(`DTSTART:${ymd(date)}T${start.replace(':', '')}00`, `DTEND:${ymd(date)}T${(end || start).replace(':', '')}00`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${ymd(date)}`, `DTEND;VALUE=DATE:${ymd(addDays(date, 1))}`);
    }
    lines.push(`SUMMARY:${icsEscape(summary)}`);
    if (desc) lines.push(`DESCRIPTION:${icsEscape(desc)}`);
    if (loc) lines.push(`LOCATION:${icsEscape(loc)}`);
    lines.push('END:VEVENT');
  };
  if (S.settings.move_date) add('moveday', '✈ Move day', S.settings.move_date);
  for (const e of S.data.events) if (e.date) add(`ev-${e.id}`, e.title, e.date, { start: e.start_time, end: e.end_time, desc: e.description, loc: e.location });
  for (const t of S.data.tasks) if (t.end && t.status !== 'done') add(`task-${t.id}`, `Due: ${t.title}`, t.end, { desc: t.description });
  download(new Blob([lines.join('\r\n')], { type: 'text/calendar' }), 'move-to-france.ics');
}
