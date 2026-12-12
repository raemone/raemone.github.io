// Waterfall / Gantt timeline: tasks as bars grouped by phase, with arrows from
// each task to the tasks that wait on it. In "Edit dates" mode, drag a bar to
// move it or drag its right end to change the due date.
import { S } from '../store.js';
import { phaseColor, phaseOrder, statusLabel } from '../schema.js';
import { esc, today, addDays, diffDays, parseISO, fmtRange, fmtDate, splitList } from '../util.js';
import { ICONS, options, empty } from '../ui.js';
import { editTask, saveTaskWithCascade } from '../editors.js';

const opt = { zoom: 'week', edit: false, hideDone: false, phase: '' };
const ZOOM = { day: 28, week: 11, month: 4 };
const ROW = 34;
const PHASE_ROW = 30;
const HEAD = 46;
let scrolled = false;
let scrollX = 0; // kept across redraws (edit toggle, saves, filters)

export function render(el) {
  const all = S.data.tasks.filter((t) => t.start || t.end);
  const phases = phaseOrder(all.map((t) => t.phase || 'Other'));
  el.innerHTML = `
    <div class="toolbar">
      <h1>Timeline</h1>
      <div class="toolbar-actions">
        <div class="seg seg-sm" role="radiogroup" aria-label="Zoom">
          ${['day', 'week', 'month'].map((z) => `<label><input type="radio" name="zoom" value="${z}" ${opt.zoom === z ? 'checked' : ''}><span>${z[0].toUpperCase() + z.slice(1)}</span></label>`).join('')}
        </div>
        <button class="btn ${opt.edit ? 'btn-primary' : ''}" data-edit aria-pressed="${opt.edit}">${ICONS.edit}<span>${opt.edit ? 'Editing dates' : 'Edit dates'}</span></button>
      </div>
    </div>
    <div class="filters">
      <select data-phase aria-label="Phase">${options(phases, opt.phase, { blank: 'All phases' })}</select>
      <label class="check"><input type="checkbox" data-hide ${opt.hideDone ? 'checked' : ''}> Hide done</label>
      <button class="btn btn-sm" data-today>Jump to today</button>
      <span class="legend">
        <span><i class="lg lg-todo"></i>To do</span><span><i class="lg lg-confirm"></i>To confirm</span><span><i class="lg lg-doing"></i>In progress</span><span><i class="lg lg-done"></i>Done</span><span><i class="lg lg-late"></i>Late</span>
      </span>
    </div>
    ${opt.edit ? '<p class="hint">Drag a bar to move it. Drag its right end to change the due date. Tasks that wait on it can follow.</p>' : ''}
    <div data-chart></div>`;

  el.querySelectorAll('[name=zoom]').forEach((r) => (r.onchange = () => {
    opt.zoom = r.value;
    scrolled = false;
    render(el);
  }));
  el.querySelector('[data-edit]').onclick = () => {
    opt.edit = !opt.edit;
    render(el);
  };
  el.querySelector('[data-phase]').onchange = (e) => {
    opt.phase = e.target.value;
    render(el);
  };
  el.querySelector('[data-hide]').onchange = (e) => {
    opt.hideDone = e.target.checked;
    render(el);
  };

  const tasks = all.filter((t) => (!opt.phase || (t.phase || 'Other') === opt.phase) && (!opt.hideDone || t.status !== 'done'));
  const chart = el.querySelector('[data-chart]');
  if (!tasks.length) {
    chart.innerHTML = empty('No tasks with dates to show.');
    return;
  }
  drawChart(chart, tasks, el);
}

function drawChart(chart, tasks, viewEl) {
  const t0 = today();
  const px = ZOOM[opt.zoom];
  const move = S.settings.move_date;
  for (const t of tasks) {
    t._s = t.start || t.end;
    t._e = t.end && t.end >= t._s ? t.end : t._s;
  }
  const dates = [...tasks.flatMap((t) => [t._s, t._e]), t0, move].filter(Boolean).sort();
  let start = addDays(dates[0], -7);
  start = addDays(start, -((parseISO(start).getDay() + 6) % 7)); // Monday
  const end = addDays(dates[dates.length - 1], 21);
  const nDays = diffDays(start, end) + 1;
  const W = nDays * px;
  const x = (iso) => diffDays(start, iso) * px;

  // Rows
  const rows = [];
  const yOf = {};
  let y = HEAD;
  for (const p of phaseOrder(tasks.map((t) => t.phase || 'Other'))) {
    rows.push({ type: 'phase', name: p, y, h: PHASE_ROW });
    y += PHASE_ROW;
    for (const t of tasks.filter((t) => (t.phase || 'Other') === p).sort((a, b) => a._s.localeCompare(b._s) || a._e.localeCompare(b._e))) {
      rows.push({ type: 'task', t, y, h: ROW });
      yOf[t.id] = y + ROW / 2;
      y += ROW;
    }
  }
  const H = y + 8;

  // Header: months on top, then weeks or days.
  let head = '';
  let grid = '';
  for (let i = 0; i < nDays; i++) {
    const d = addDays(start, i);
    const dt = parseISO(d);
    const xi = i * px;
    // Label the partial first month only if the next month isn't about to start.
    const firstLabel = i === 0 && new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate() - dt.getDate() > 120 / px;
    if (dt.getDate() === 1 || firstLabel) {
      const label = dt.toLocaleDateString('en-GB', opt.zoom === 'month' ? { month: 'short', year: '2-digit' } : { month: 'long', year: 'numeric' });
      head += `<text x="${xi + 4}" y="16" class="g-month">${esc(label)}</text>`;
      if (dt.getDate() === 1) grid += `<line x1="${xi}" x2="${xi}" y1="0" y2="${H}" class="g-month-line"/>`;
    }
    if (opt.zoom === 'day') {
      if (dt.getDay() === 0 || dt.getDay() === 6) grid += `<rect x="${xi}" y="${HEAD}" width="${px}" height="${H - HEAD}" class="g-weekend"/>`;
      head += `<text x="${xi + px / 2}" y="38" class="g-tick" text-anchor="middle">${dt.getDate()}</text>`;
    } else if (dt.getDay() === 1) {
      grid += `<line x1="${xi}" x2="${xi}" y1="${HEAD - 14}" y2="${H}" class="g-week-line"/>`;
      if (opt.zoom === 'week') head += `<text x="${xi + 3}" y="38" class="g-tick">${dt.getDate()}</text>`;
    }
  }

  // Row backgrounds, bars, arrows
  let rowsSvg = '';
  let bars = '';
  let arrows = '';
  const byId = Object.fromEntries(tasks.map((t) => [t.id, t]));
  for (const r of rows) {
    if (r.type === 'phase') {
      rowsSvg += `<rect x="0" y="${r.y}" width="${W}" height="${r.h}" class="g-phase-row"/>`;
      continue;
    }
    const t = r.t;
    const c = phaseColor(t.phase);
    const bx = x(t._s);
    const bw = Math.max(px, (diffDays(t._s, t._e) + 1) * px);
    const late = t.status !== 'done' && t._e < t0;
    const label = esc(t.title);
    // Labels sit right of the bar in text ink, never on the series colour.
    const textInside = false;
    bars += `<g class="bar st-${esc(t.status || 'todo')} ${late ? 'late' : ''}" data-id="${esc(t.id)}" style="--c:${c}">
      <title>${label}\n${esc(fmtRange(t._s, t._e))} · ${esc(statusLabel(t.status))}${t.date_type ? ` · ${esc(t.date_type)} date` : ''}</title>
      <rect class="bar-body" x="${bx}" y="${r.y + 7}" width="${bw}" height="${ROW - 14}" rx="5"/>
      ${opt.edit ? `<rect class="bar-handle" x="${bx + bw - 8}" y="${r.y + 7}" width="10" height="${ROW - 14}" rx="3"/>` : ''}
      <text class="bar-text ${textInside ? 'in' : 'out'}" x="${textInside ? bx + 8 : bx + bw + 6}" y="${r.y + ROW / 2 + 4}">${t.status === 'done' ? '✓ ' : ''}${label}</text>
    </g>`;
    for (const depId of splitList(t.depends_on)) {
      const d = byId[depId];
      if (!d || yOf[depId] === undefined) continue;
      const x1 = x(d._e) + px;
      const y1 = yOf[depId];
      const x2 = x(t._s);
      const y2 = yOf[t.id];
      let path;
      if (x2 - x1 >= 12) path = `M${x1},${y1} H${x1 + 6} V${y2} H${x2 - 1}`;
      else {
        const midY = y2 + (y2 > y1 ? -ROW / 2 : ROW / 2);
        path = `M${x1},${y1} h6 V${midY} H${x2 - 8} V${y2} H${x2 - 1}`;
      }
      arrows += `<path d="${path}" class="g-arrow ${x2 < x1 ? 'conflict' : ''}" marker-end="url(#arr)"/>`;
    }
  }

  const todayLine = `<line x1="${x(t0) + px / 2}" x2="${x(t0) + px / 2}" y1="${HEAD - 6}" y2="${H}" class="g-today"/><text x="${x(t0) + px / 2 + 3}" y="${HEAD - 4}" class="g-today-t">Today</text>`;
  const moveLine = move
    ? `<line x1="${x(move) + px / 2}" x2="${x(move) + px / 2}" y1="${HEAD - 6}" y2="${H}" class="g-move"/><text x="${x(move) + px / 2 + 3}" y="${H - 4}" class="g-move-t">✈ Move day</text>`
    : '';

  const labels = rows
    .map((r) =>
      r.type === 'phase'
        ? `<div class="gl gl-phase" style="height:${r.h}px"><span class="dot" style="--c:${phaseColor(r.name)}"></span>${esc(r.name)}</div>`
        : `<button class="gl gl-task ${r.t.status === 'done' ? 'is-done' : ''}" style="height:${r.h}px" data-open="${esc(r.t.id)}" title="${esc(r.t.title)}"><span>${esc(r.t.title)}</span><small>${esc(fmtDate(r.t._e))}</small></button>`,
    )
    .join('');

  chart.innerHTML = `
    <div class="gantt ${opt.edit ? 'editing' : ''}">
      <div class="gantt-labels"><div style="height:${HEAD}px" class="gl-head">Task</div>${labels}</div>
      <div class="gantt-scroll">
        <svg width="${W}" height="${H}" class="gantt-svg">
          <defs><marker id="arr" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L8,4 L0,8 z" class="g-arrow-head"/></marker>
          <pattern id="stripes" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3" height="6" fill="rgba(255,255,255,.35)"/></pattern></defs>
          <rect x="0" y="0" width="${W}" height="${HEAD}" class="g-head-bg"/>
          ${rowsSvg}${grid}${head}${moveLine}${todayLine}${arrows}${bars}
        </svg>
      </div>
    </div>`;

  const scroller = chart.querySelector('.gantt-scroll');
  const jump = () => (scroller.scrollLeft = Math.max(0, x(t0) - 60));
  if (!scrolled) {
    jump();
    scrolled = true;
  } else scroller.scrollLeft = scrollX;
  scrollX = scroller.scrollLeft;
  scroller.addEventListener('scroll', () => (scrollX = scroller.scrollLeft), { passive: true });
  viewEl.querySelector('[data-today]').onclick = jump;
  chart.querySelectorAll('[data-open]').forEach((b) => (b.onclick = () => editTask(S.data.tasks.find((t) => t.id === b.dataset.open))));

  // ---- Click to open, drag to reschedule
  const svg = chart.querySelector('svg');
  let drag = null;
  svg.addEventListener('pointerdown', (e) => {
    const g = e.target.closest('.bar');
    if (!g) return;
    const t = byId[g.dataset.id];
    if (!opt.edit) {
      drag = { g, t, click: true, x0: e.clientX, y0: e.clientY };
      return;
    }
    e.preventDefault();
    const body = g.querySelector('.bar-body');
    drag = {
      g,
      t,
      body,
      mode: e.target.classList.contains('bar-handle') ? 'resize' : 'move',
      x0: e.clientX,
      w0: Number(body.getAttribute('width')),
      dd: 0,
      moved: false,
    };
    g.setPointerCapture(e.pointerId);
    g.classList.add('dragging');
  });
  svg.addEventListener('pointermove', (e) => {
    if (!drag || drag.click) return;
    const dx = e.clientX - drag.x0;
    if (Math.abs(dx) > 3) drag.moved = true;
    const minDd = drag.mode === 'resize' ? -diffDays(drag.t._s, drag.t._e) : -Infinity;
    drag.dd = Math.max(minDd, Math.round(dx / px));
    if (drag.mode === 'move') drag.g.setAttribute('transform', `translate(${drag.dd * px},0)`);
    else {
      drag.body.setAttribute('width', Math.max(px, drag.w0 + drag.dd * px));
      const h = drag.g.querySelector('.bar-handle');
      if (h) h.setAttribute('x', Number(drag.body.getAttribute('x')) + Math.max(px, drag.w0 + drag.dd * px) - 8);
    }
    showTip(chart, e, drag);
  });
  const finish = (e) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    hideTip(chart);
    if (d.click) {
      if (Math.abs(e.clientX - d.x0) < 6 && Math.abs(e.clientY - d.y0) < 6) editTask(S.data.tasks.find((t) => t.id === d.t.id));
      return;
    }
    d.g.classList.remove('dragging');
    if (!d.moved || d.dd === 0) {
      d.g.removeAttribute('transform');
      if (!d.moved) editTask(S.data.tasks.find((t) => t.id === d.t.id));
      return;
    }
    const orig = S.data.tasks.find((t) => t.id === d.t.id);
    const next = { ...orig };
    if (d.mode === 'move') {
      next.start = addDays(d.t._s, d.dd);
      next.end = addDays(d.t._e, d.dd);
    } else {
      next.start = d.t._s;
      next.end = addDays(d.t._e, d.dd);
    }
    saveTaskWithCascade(next).catch(() => {});
  };
  svg.addEventListener('pointerup', finish);
  svg.addEventListener('pointercancel', () => {
    if (drag?.g) drag.g.removeAttribute('transform');
    drag = null;
    hideTip(chart);
  });
}

function showTip(chart, e, d) {
  let tip = chart.querySelector('.g-tip');
  if (!tip) {
    tip = document.createElement('div');
    tip.className = 'g-tip';
    chart.appendChild(tip);
  }
  const s = d.mode === 'move' ? addDays(d.t._s, d.dd) : d.t._s;
  const en = addDays(d.t._e, d.dd);
  tip.textContent = `${fmtRange(s, en)} (${d.dd > 0 ? '+' : ''}${d.dd}d)`;
  const r = chart.getBoundingClientRect();
  tip.style.left = `${e.clientX - r.left + 12}px`;
  tip.style.top = `${e.clientY - r.top - 36}px`;
}

function hideTip(chart) {
  chart.querySelector('.g-tip')?.remove();
}
