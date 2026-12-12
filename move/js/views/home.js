import { S, toDisplay } from '../store.js';
import { phaseColor } from '../schema.js';
import { esc, today, addDays, diffDays, fmtDate, fmtDateLong, fmtMoney, relDays } from '../util.js';
import { ICONS, fileIcon } from '../ui.js';
import { editTask, editEvent } from '../editors.js';
import { openDoc, uploadDialog } from './docs.js';

export function render(el) {
  const t0 = today();
  const { tasks, events, budget, documents } = S.data;
  const move = S.settings.move_date;
  const days = move ? diffDays(t0, move) : null;
  const done = tasks.filter((t) => t.status === 'done').length;
  const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0;

  const open = tasks.filter((t) => t.status !== 'done');
  const overdue = open.filter((t) => t.end && t.end < t0).sort((a, b) => a.end.localeCompare(b.end));
  const horizon = addDays(t0, 14);
  const upcoming = [
    ...open.filter((t) => t.end >= t0 && t.end <= horizon).map((t) => ({ kind: 'task', date: t.end, item: t })),
    ...events.filter((e) => e.date >= t0 && e.date <= horizon).map((e) => ({ kind: 'event', date: e.date, item: e })),
  ].sort((a, b) => a.date.localeCompare(b.date) || (a.item.start_time || '').localeCompare(b.item.start_time || ''));
  const doing = open.filter((t) => ['doing', 'blocked', 'confirm'].includes(t.status)).sort((a, b) => (a.end || '9').localeCompare(b.end || '9'));

  const cur = S.settings.display_currency || 'EUR';
  const startBudget = toDisplay(S.settings.start_budget, S.settings.budget_currency || 'EUR');
  const costs = budget.filter((b) => b.type !== 'income').reduce((s, b) => s + toDisplay(b.amount, b.currency), 0);
  const income = budget.filter((b) => b.type === 'income').reduce((s, b) => s + toDisplay(b.amount, b.currency), 0);
  const paid = budget.filter((b) => b.type !== 'income' && b.status === 'paid').reduce((s, b) => s + toDisplay(b.amount, b.currency), 0);
  const left = startBudget - costs + income;

  const recentDocs = [...documents].sort((a, b) => String(b.added_at).localeCompare(String(a.added_at))).slice(0, 4);

  const row = (u) =>
    u.kind === 'task'
      ? `<button class="item" data-task="${esc(u.item.id)}"><span class="dot" style="--c:${phaseColor(u.item.phase)}"></span><span class="item-main"><b>${esc(u.item.title)}</b><small>Due ${esc(relDays(u.date))} · ${esc(fmtDate(u.date))}${u.item.owner ? ` · ${esc(u.item.owner)}` : ''}</small></span></button>`
      : `<button class="item" data-event="${esc(u.item.id)}"><span class="item-ico">${ICONS.calendar}</span><span class="item-main"><b>${esc(u.item.title)}</b><small>${esc(fmtDate(u.date, { weekday: 'short', day: 'numeric', month: 'short' }))}${u.item.start_time ? ` · ${esc(u.item.start_time)}` : ''}${u.item.location ? ` · ${esc(u.item.location)}` : ''}</small></span></button>`;

  el.innerHTML = `
    <section class="hero">
      <div class="hero-main">
        <p class="eyebrow">${esc([S.settings.from_city, S.settings.to_city].filter(Boolean).join(' → ') || 'Moving back to France')}</p>
        ${
          move
            ? `<h1>${days > 0 ? `<span class="big">${days}</span> days to go` : days === 0 ? 'Move day is today!' : `<span class="big">${-days}</span> days in France`}</h1>
               <p class="muted">Move day: ${esc(fmtDateLong(move))}</p>`
            : `<h1>Set your move date</h1><p><a href="#/settings">Open settings</a></p>`
        }
      </div>
      <div class="hero-progress">
        <div class="ring" style="--p:${pct}"><span>${pct}%</span></div>
        <small>${done} of ${tasks.length} tasks done</small>
      </div>
    </section>

    <div class="quick">
      <button class="btn" data-new-task>${ICONS.plus}<span>Task</span></button>
      <button class="btn" data-new-event>${ICONS.calendar}<span>Event</span></button>
      <button class="btn" data-upload>${ICONS.upload}<span>Document</span></button>
    </div>

    <div class="cards">
      ${
        overdue.length
          ? `<section class="card card-alert"><h2>Overdue <span class="count">${overdue.length}</span></h2>
              <div class="list">${overdue.slice(0, 6).map((t) => row({ kind: 'task', date: t.end, item: t })).join('')}</div>
              ${overdue.length > 6 ? `<a class="more" href="#/tasks">See all</a>` : ''}</section>`
          : ''
      }
      <section class="card"><h2>Next two weeks</h2>
        ${upcoming.length ? `<div class="list">${upcoming.slice(0, 10).map(row).join('')}</div>` : '<p class="muted">Nothing due in the next 14 days.</p>'}
      </section>
      <section class="card"><h2>In progress & to confirm</h2>
        ${
          doing.length
            ? `<div class="list">${doing.slice(0, 8).map((t) => `<button class="item" data-task="${esc(t.id)}"><span class="dot" style="--c:${phaseColor(t.phase)}"></span><span class="item-main"><b>${esc(t.title)}</b><small>${t.status === 'blocked' ? '<span class="tag tag-red">Blocked</span> ' : t.status === 'confirm' ? '<span class="tag tag-confirm">To confirm</span> ' : ''}Due ${esc(fmtDate(t.end))}${t.owner ? ` · ${esc(t.owner)}` : ''}</small></span></button>`).join('')}</div>`
            : '<p class="muted">Nothing in progress or waiting for confirmation.</p>'
        }
      </section>
      <section class="card"><h2>Budget</h2>
        <dl class="kv">
          <div><dt>Planned costs</dt><dd>${fmtMoney(costs, cur)}</dd></div>
          <div><dt>Already paid</dt><dd>${fmtMoney(paid, cur)}</dd></div>
          <div><dt>Money in</dt><dd>${fmtMoney(income, cur)}</dd></div>
          <div><dt>Left from ${fmtMoney(startBudget, cur)}</dt><dd class="${left < 0 ? 'neg' : 'pos'}">${fmtMoney(left, cur)}</dd></div>
        </dl>
        <a class="more" href="#/budget">Open budget</a>
      </section>
      <section class="card"><h2>Latest documents</h2>
        ${
          recentDocs.length
            ? `<div class="list">${recentDocs.map((d) => `<button class="item" data-doc="${esc(d.id)}"><span class="item-ico">${fileIcon(d.mime_type)}</span><span class="item-main"><b>${esc(d.name)}</b><small>${esc(d.category || 'Uncategorised')}</small></span></button>`).join('')}</div>`
            : '<p class="muted">No documents yet.</p>'
        }
        <a class="more" href="#/docs">All documents</a>
      </section>
    </div>`;

  el.querySelectorAll('[data-task]').forEach((b) => (b.onclick = () => editTask(S.data.tasks.find((t) => t.id === b.dataset.task))));
  el.querySelectorAll('[data-event]').forEach((b) => (b.onclick = () => editEvent(S.data.events.find((x) => x.id === b.dataset.event))));
  el.querySelectorAll('[data-doc]').forEach((b) => (b.onclick = () => openDoc(S.data.documents.find((x) => x.id === b.dataset.doc))));
  el.querySelector('[data-new-task]').onclick = () => editTask();
  el.querySelector('[data-new-event]').onclick = () => editEvent();
  el.querySelector('[data-upload]').onclick = () => uploadDialog();
}
