import { S, toDisplay, saveSettings } from '../store.js';
import { BUDGET_STATUSES } from '../schema.js';
import { esc, fmtMoney, fmtShortMoney, fmtDate } from '../util.js';
import { ICONS, empty } from '../ui.js';
import { editBudget } from '../editors.js';

const opt = { by: 'category' };

export function render(el) {
  const cur = S.settings.display_currency || 'EUR';
  const items = S.data.budget;
  const startBudget = toDisplay(S.settings.start_budget, S.settings.budget_currency || 'EUR');
  const val = (b) => toDisplay(b.amount, b.currency);
  const costs = items.filter((b) => b.type !== 'income');
  const incomes = items.filter((b) => b.type === 'income');
  const totalCost = costs.reduce((s, b) => s + val(b), 0);
  const totalIn = incomes.reduce((s, b) => s + val(b), 0);
  const paid = costs.filter((b) => b.status === 'paid').reduce((s, b) => s + val(b), 0);
  const end = startBudget - totalCost + totalIn;
  const rate = Number(S.settings.usd_to_eur) || 1;

  el.innerHTML = `
    <div class="toolbar">
      <h1>Budget</h1>
      <div class="toolbar-actions">
        <div class="seg seg-sm" role="radiogroup" aria-label="Currency">
          ${['EUR', 'USD'].map((c) => `<label><input type="radio" name="cur" value="${c}" ${cur === c ? 'checked' : ''}><span>${c === 'EUR' ? '€ EUR' : '$ USD'}</span></label>`).join('')}
        </div>
        <button class="btn btn-primary" data-new>${ICONS.plus}<span>Add line</span></button>
      </div>
    </div>
    <div class="tiles">
      <div class="tile"><small>Starting budget</small><b>${fmtMoney(startBudget, cur)}</b></div>
      <div class="tile"><small>Planned costs</small><b>${fmtMoney(totalCost, cur)}</b><span class="muted small">${fmtMoney(paid, cur)} paid</span></div>
      <div class="tile"><small>Money in</small><b>${fmtMoney(totalIn, cur)}</b></div>
      <div class="tile ${end < 0 ? 'tile-neg' : ''}"><small>Left at the end</small><b>${fmtMoney(end, cur)}</b></div>
    </div>
    <p class="muted small">1 USD = ${rate} EUR · <a href="#/settings">change rate or starting budget</a></p>

    <section class="card">
      <div class="card-head">
        <h2>Waterfall</h2>
        <div class="seg seg-sm" role="radiogroup" aria-label="Group">
          <label><input type="radio" name="by" value="category" ${opt.by === 'category' ? 'checked' : ''}><span>By category</span></label>
          <label><input type="radio" name="by" value="item" ${opt.by === 'item' ? 'checked' : ''}><span>Every line</span></label>
        </div>
      </div>
      <div class="wf-wrap" data-wf></div>
      <p class="wf-legend"><span><i class="sw sw-total"></i>Budget</span><span><i class="sw sw-cost"></i>Cost (−)</span><span><i class="sw sw-in"></i>Money in (+)</span></p>
    </section>

    <section class="card">
      <h2>All lines</h2>
      ${
        items.length
          ? `<div class="table-wrap"><table class="table">
          <thead><tr><th>What</th><th>Category</th><th>Status</th><th>Date</th><th class="num">Amount</th><th class="num">In ${cur}</th></tr></thead>
          <tbody>${[...items]
            .sort((a, b) => (a.type === b.type ? (a.category || '').localeCompare(b.category || '') || val(b) - val(a) : a.type === 'income' ? 1 : -1))
            .map(
              (b) => `<tr data-id="${esc(b.id)}" tabindex="0">
              <td><b>${esc(b.label)}</b></td>
              <td>${esc(b.category)}</td>
              <td><span class="tag tag-${esc(b.status)}">${esc(BUDGET_STATUSES.find((s) => s.id === b.status)?.label || 'Estimate')}</span></td>
              <td>${esc(fmtDate(b.date))}</td>
              <td class="num">${b.type === 'income' ? '+' : '−'}${fmtMoney(b.amount, b.currency || 'EUR')}</td>
              <td class="num ${b.type === 'income' ? 'pos' : ''}">${b.type === 'income' ? '+' : '−'}${fmtMoney(val(b), cur)}</td>
            </tr>`,
            )
            .join('')}</tbody></table></div>`
          : empty('No budget lines yet.')
      }
    </section>`;

  el.querySelectorAll('[name=cur]').forEach((r) => (r.onchange = () => saveSettings({ display_currency: r.value }).catch(() => {})));
  el.querySelectorAll('[name=by]').forEach((r) => (r.onchange = () => {
    opt.by = r.value;
    render(el);
  }));
  el.querySelector('[data-new]').onclick = () => editBudget();
  el.querySelectorAll('tr[data-id]').forEach((tr) => {
    const open = () => editBudget(items.find((b) => b.id === tr.dataset.id));
    tr.onclick = open;
    tr.onkeydown = (e) => e.key === 'Enter' && open();
  });

  // ---- Waterfall steps
  const group = (list) => {
    if (opt.by === 'item') return list.map((b) => ({ label: b.label, value: val(b), n: 1 })).sort((a, b) => b.value - a.value);
    const m = new Map();
    for (const b of list) {
      const k = b.category || 'Other';
      const g = m.get(k) || { label: k, value: 0, n: 0 };
      g.value += val(b);
      g.n++;
      m.set(k, g);
    }
    return [...m.values()].sort((a, b) => b.value - a.value);
  };
  const steps = [
    { label: 'Starting budget', kind: 'total', value: startBudget },
    ...group(costs).map((g) => ({ ...g, kind: 'cost' })),
    ...group(incomes).map((g) => ({ ...g, kind: 'in' })),
    { label: 'Left', kind: 'total', value: end },
  ];
  drawWaterfall(el.querySelector('[data-wf]'), steps, cur);
}

function drawWaterfall(host, steps, cur) {
  // Running balance: each bar spans from the balance before to after.
  let bal = 0;
  const bars = steps.map((s) => {
    let from;
    let to;
    if (s.kind === 'total') {
      from = 0;
      to = s.value;
      bal = s.value;
    } else {
      from = bal;
      bal += s.kind === 'cost' ? -s.value : s.value;
      to = bal;
    }
    return { ...s, from, to };
  });
  const vals = bars.flatMap((b) => [b.from, b.to, 0]);
  const max = Math.max(...vals);
  const min = Math.min(...vals);
  const span = max - min || 1;

  const BW = 44;
  const GAP = 18;
  const top = 26;
  const plotH = 240;
  const left = 56;
  const labelH = 86;
  const W = left + bars.length * (BW + GAP) + 10;
  const H = top + plotH + labelH;
  const y = (v) => top + ((max - v) / span) * plotH;

  // Recessive grid with ~4 round ticks.
  const step = niceStep(span / 4);
  let grid = '';
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) {
    grid += `<line x1="${left}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="wf-grid ${Math.abs(v) < 1e-9 ? 'zero' : ''}"/><text x="${left - 8}" y="${y(v) + 4}" text-anchor="end" class="wf-axis">${esc(fmtShortMoney(v, cur))}</text>`;
  }

  let marks = '';
  bars.forEach((b, i) => {
    const x = left + i * (BW + GAP) + GAP / 2;
    const y1 = y(Math.max(b.from, b.to));
    const h = Math.max(2, Math.abs(y(b.from) - y(b.to)));
    const cls = b.kind === 'total' ? (b.to < 0 ? 'wf-neg' : 'wf-total') : b.kind === 'cost' ? 'wf-cost' : 'wf-in';
    const sign = b.kind === 'cost' ? '−' : b.kind === 'in' ? '+' : '';
    const valueLabel = `${sign}${fmtShortMoney(Math.abs(b.kind === 'total' ? b.to : b.value), cur)}`;
    // Connector from this bar's end to the next bar.
    if (i < bars.length - 1) marks += `<line x1="${x + BW}" x2="${x + BW + GAP}" y1="${y(b.to)}" y2="${y(b.to)}" class="wf-conn"/>`;
    const tip = `${b.label}: ${b.kind === 'total' ? fmtMoney(b.to, cur) : `${sign}${fmtMoney(b.value, cur)}`}${b.n > 1 ? ` (${b.n} lines)` : ''}`;
    marks += `<g class="wf-bar" tabindex="0" data-tip="${esc(tip)}">
      <rect x="${x - GAP / 2}" y="${top}" width="${BW + GAP}" height="${plotH}" class="wf-hit"/>
      <rect x="${x}" y="${y1}" width="${BW}" height="${h}" rx="4" class="${cls}"/>
      <text x="${x + BW / 2}" y="${y1 - 6}" text-anchor="middle" class="wf-val">${esc(valueLabel)}</text>
      <text transform="translate(${x + BW / 2},${top + plotH + 14}) rotate(-35)" text-anchor="end" class="wf-label">${esc(trunc(b.label, 18))}</text>
    </g>`;
  });

  host.innerHTML = `<svg width="${W}" height="${H}" class="wf" role="img" aria-label="Budget waterfall from starting budget to money left">${grid}${marks}</svg><div class="wf-tip" hidden></div>`;
  const tipEl = host.querySelector('.wf-tip');
  const show = (g, ev) => {
    tipEl.textContent = g.dataset.tip;
    tipEl.hidden = false;
    const r = host.getBoundingClientRect();
    const gr = g.getBoundingClientRect();
    const cx = ev?.clientX ?? gr.left + gr.width / 2;
    tipEl.style.left = `${cx - r.left + host.scrollLeft}px`;
    tipEl.style.top = `${(ev?.clientY ?? gr.top + 40) - r.top - 44}px`;
  };
  host.querySelectorAll('.wf-bar').forEach((g) => {
    g.addEventListener('pointermove', (e) => show(g, e));
    g.addEventListener('pointerleave', () => (tipEl.hidden = true));
    g.addEventListener('focus', () => show(g));
    g.addEventListener('blur', () => (tipEl.hidden = true));
  });
}

function niceStep(raw) {
  const p = 10 ** Math.floor(Math.log10(raw || 1));
  const n = raw / p;
  return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * p;
}

const trunc = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
