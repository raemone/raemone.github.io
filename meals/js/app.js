// Views: Week (plan + suggestions), Recipes (library + ratings), Shopping
// (aggregated list for the week) and Data (backup, staples).
import {
  AISLES, CATEGORIES, DAYS, OUT, SOURCES, S,
  addDays, addRating, clearWeek, deleteHistory, deleteRecipe, fromKey, historyOf, isStaple, lastCooked,
  mondayOf, norm, onChange, ratingOf, recipe, replaceAll, save, score, setDay, shop, shoppingList,
  starter, suggestDay, suggestWeek, todayKey, uid, upsertRecipe, week,
} from './store.js';

const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const I = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  week: I('<rect x="3" y="4.5" width="18" height="16.5" rx="2"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>'),
  book: I('<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 21.5A2.5 2.5 0 0 1 6.5 19H20v3H6.5"/>'),
  cart: I('<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2.5 3h3l2.6 12.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.2L21.5 7H6.2"/>'),
  gear: I('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9 7 7M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/>'),
  left: I('<path d="m15 18-6-6 6-6"/>'),
  right: I('<path d="m9 18 6-6-6-6"/>'),
  plus: I('<path d="M12 5v14M5 12h14"/>'),
  x: I('<path d="M18 6 6 18M6 6l12 12"/>'),
  shuffle: I('<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>'),
  spark: I('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>'),
  check: I('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  link: I('<path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>'),
  edit: I('<path d="M4 20h4L19 9l-4-4L4 16z"/>'),
  trash: I('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  search: I('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  copy: I('<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>'),
  share: I('<path d="M12 3v13M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>'),
  pantry: I('<path d="M5 3h14v18H5zM5 9h14M5 15h14"/>'),
};

const TABS = [
  ['week', 'Week', ICON.week],
  ['recipes', 'Recipes', ICON.book],
  ['shop', 'Shopping', ICON.cart],
  ['data', 'Data', ICON.gear],
];

const ui = { weekKey: mondayOf(), q: '', cat: '', sort: 'rotation', showPantry: false };

// ---------- small renderers
const stars = (v, { empty = true } = {}) => {
  if (v == null) return empty ? '<span class="muted small">Not rated</span>' : '';
  const full = Math.round(v);
  return `<span class="stars" aria-label="${v.toFixed(1)} out of 5">${'★'.repeat(full)}<span class="off">${'★'.repeat(5 - full)}</span></span>`;
};
const srcTag = (r) => `<span class="tag tag-${esc(r.source)}">${esc(SOURCES[r.source]?.short || 'Other')}</span>`;
const fmtDate = (k, opts = { day: 'numeric', month: 'short' }) => fromKey(k).toLocaleDateString('en-GB', opts);
const ago = (k) => {
  if (!k) return 'never cooked';
  const d = Math.round((fromKey(todayKey()) - fromKey(k)) / 86400000);
  if (d <= 0) return 'today';
  if (d < 7) return `${d}d ago`;
  if (d < 60) return `${Math.round(d / 7)}w ago`;
  return `${Math.round(d / 30)}mo ago`;
};
const recipeLink = (r) => r.url || (SOURCES[r.source]?.search ? SOURCES[r.source].search + encodeURIComponent(r.name) : '');

function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.classList.add('out'), 2400);
  setTimeout(() => el.remove(), 2800);
}

// ---------- modal
function modal(title, body, { footer = '', onMount } = {}) {
  const dlg = document.createElement('dialog');
  dlg.className = 'modal';
  dlg.innerHTML = `<div class="modal-inner">
      <header class="modal-head"><h2>${esc(title)}</h2><button type="button" class="icon-btn" data-close aria-label="Close">${ICON.x}</button></header>
      <div class="modal-body">${body}</div>
      ${footer ? `<footer class="modal-foot">${footer}</footer>` : ''}
    </div>`;
  document.body.appendChild(dlg);
  const close = () => { dlg.close(); dlg.remove(); };
  dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-close]')) close(); });
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  dlg.showModal();
  onMount?.(dlg, close);
  return { dlg, close };
}

// ---------- shell
function shell() {
  const view = location.hash.slice(1) || 'week';
  $('#app').innerHTML = `
    <header class="top">
      <div class="brand">🍲 <span>Meal rotation</span></div>
      <nav class="tabs">${TABS.map(([id, label, icon]) => `<a href="#${id}" class="${view === id ? 'on' : ''}">${icon}<span>${label}</span></a>`).join('')}</nav>
    </header>
    <main id="view"></main>`;
  ({ week: renderWeek, recipes: renderRecipes, shop: renderShop, data: renderData }[view] || renderWeek)($('#view'));
}

function weekNav() {
  const k = ui.weekKey;
  const isNow = k === mondayOf();
  return `<div class="weeknav">
    <button class="icon-btn" data-act="prev" aria-label="Previous week">${ICON.left}</button>
    <div class="grow center"><strong>Week of ${fmtDate(k, { day: 'numeric', month: 'long' })}</strong>
      <div class="small muted">${isNow ? 'This week' : `<button class="linkbtn" data-act="today">Back to this week</button>`}</div></div>
    <button class="icon-btn" data-act="next" aria-label="Next week">${ICON.right}</button>
  </div>`;
}

function bindWeekNav(root) {
  root.addEventListener('click', (e) => {
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (a === 'prev') ui.weekKey = addDays(ui.weekKey, -7);
    else if (a === 'next') ui.weekKey = addDays(ui.weekKey, 7);
    else if (a === 'today') ui.weekKey = mondayOf();
    else return;
    shell();
  });
}

// ---------- Week
function renderWeek(root) {
  const k = ui.weekKey;
  const w = week(k);
  const today = todayKey();
  const planned = w.days.filter((d) => d && d !== OUT).length;
  root.innerHTML = `
    ${weekNav()}
    <div class="btn-row mb">
      <button class="btn btn-primary" data-act="suggest">${ICON.spark} ${planned ? 'Fill empty days' : 'Suggest a week'}</button>
      <a class="btn" href="#shop">${ICON.cart} Shopping list${planned ? ` <span class="count">${planned}</span>` : ''}</a>
      ${planned ? `<button class="btn btn-ghost" data-act="clear">Clear</button>` : ''}
    </div>
    <ol class="days">${w.days.map((id, i) => dayRow(k, i, id, w.cooked[i], addDays(k, i) === today)).join('')}</ol>
    <p class="small muted">Suggestions favour well-rated dishes you haven’t had for a while, mix up the kinds of dish, and keep weekend dishes for Saturday and Sunday.</p>`;

  bindWeekNav(root);
  root.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const i = Number(el.dataset.i);
    switch (el.dataset.act) {
      case 'suggest': suggestWeek(k); break;
      case 'clear': if (confirm('Clear every day of this week?')) clearWeek(k); break;
      case 'pick': pickRecipe(k, i); break;
      case 'reroll': suggestDay(k, i); break;
      case 'remove': setDay(k, i, null); break;
      case 'out': setDay(k, i, OUT); break;
      case 'open': openRecipe(w.days[i]); break;
      case 'cooked': rateSheet(w.days[i], addDays(k, i), (h) => { week(k).cooked[i] = h.id; save(); }); break;
    }
  });
}

function dayRow(k, i, id, cookedId, isToday) {
  const date = addDays(k, i);
  const head = `<div class="day-name"><strong>${DAYS[i].slice(0, 3)}</strong><span>${fromKey(date).getDate()}</span></div>`;
  if (!id) {
    return `<li class="day empty ${isToday ? 'today' : ''}">${head}
      <button class="day-pick" data-act="pick" data-i="${i}">${ICON.plus} Pick a recipe</button>
      <button class="icon-btn" data-act="reroll" data-i="${i}" title="Suggest one" aria-label="Suggest a recipe for ${DAYS[i]}">${ICON.spark}</button>
    </li>`;
  }
  if (id === OUT) {
    return `<li class="day out ${isToday ? 'today' : ''}">${head}
      <div class="grow muted">Leftovers / eating out</div>
      <button class="icon-btn" data-act="remove" data-i="${i}" aria-label="Clear ${DAYS[i]}">${ICON.x}</button>
    </li>`;
  }
  const r = recipe(id);
  if (!r) return `<li class="day">${head}<div class="grow muted">Deleted recipe</div><button class="icon-btn" data-act="remove" data-i="${i}">${ICON.x}</button></li>`;
  const h = cookedId && S.history.find((x) => x.id === cookedId);
  return `<li class="day ${h ? 'done' : ''} ${isToday ? 'today' : ''}">${head}
    <button class="day-main" data-act="open" data-i="${i}">
      <span class="day-title">${esc(r.name)}</span>
      <span class="meta">${srcTag(r)} <span class="tag">${esc(CATEGORIES[r.category] || '')}</span> ${stars(ratingOf(r.id), { empty: false })}</span>
    </button>
    <div class="day-actions">
      ${h ? `<span class="cooked" title="Cooked">${ICON.check}${h.rating ? `<span class="stars">${'★'.repeat(h.rating)}</span>` : ''}</span>`
        : `<button class="icon-btn" data-act="cooked" data-i="${i}" title="Cooked it — rate it" aria-label="Mark ${esc(r.name)} cooked">${ICON.check}</button>
           <button class="icon-btn" data-act="reroll" data-i="${i}" title="Swap for another suggestion" aria-label="Swap">${ICON.shuffle}</button>
           <button class="icon-btn" data-act="remove" data-i="${i}" title="Remove" aria-label="Remove">${ICON.x}</button>`}
    </div>
  </li>`;
}

function pickRecipe(k, i) {
  const ranked = S.recipes.map((r) => ({ r, s: score(r, k, i) })).sort((a, b) => b.s - a.s);
  const body = `
    <div class="searchbox">${ICON.search}<input type="search" placeholder="Search recipes" data-q autofocus></div>
    <button class="btn btn-sm btn-ghost mb" data-out>Leftovers / eating out</button>
    <ul class="pick-list">${ranked.map(({ r, s }) => `
      <li data-name="${esc(norm(r.name))}"><button data-id="${r.id}" ${s === 0 ? 'class="dim"' : ''}>
        <span class="grow"><span class="day-title">${esc(r.name)}</span>
        <span class="meta">${srcTag(r)} ${stars(ratingOf(r.id), { empty: false })} <span class="small muted">${ago(lastCooked(r.id))}${s === 0 ? ' · already this week' : ''}</span></span></span>
      </button></li>`).join('')}</ul>`;
  modal(`${DAYS[i]} ${fmtDate(addDays(k, i))}`, body, {
    onMount(dlg, close) {
      $('[data-q]', dlg).addEventListener('input', (e) => {
        const q = norm(e.target.value);
        dlg.querySelectorAll('.pick-list li').forEach((li) => { li.hidden = q && !li.dataset.name.includes(q); });
      });
      $('[data-out]', dlg).onclick = () => { setDay(k, i, OUT); close(); };
      dlg.addEventListener('click', (e) => {
        const b = e.target.closest('[data-id]');
        if (b) { setDay(k, i, b.dataset.id); close(); }
      });
    },
  });
}

// ---------- rating
function rateSheet(recipeId, date, after) {
  const r = recipe(recipeId);
  let rating = 0;
  const body = `
    <p class="muted">${esc(r.name)}</p>
    <div class="rate" role="radiogroup" aria-label="Rating">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-n="${n}" aria-label="${n} star${n > 1 ? 's' : ''}">★</button>`).join('')}</div>
    <div class="rate-hint small muted">Tap the stars</div>
    <label class="field"><span>Date</span><input type="date" data-date value="${esc(date || todayKey())}"></label>
    <label class="field"><span>Notes for next time</span><textarea rows="3" data-note placeholder="Kids loved it, double the sauce…"></textarea></label>`;
  modal('How was it?', body, {
    footer: `<button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" data-save>Save</button>`,
    onMount(dlg, close) {
      const hints = ['', 'Not again', 'Meh', 'Good', 'Really good', 'A favourite'];
      dlg.querySelectorAll('[data-n]').forEach((b) => (b.onclick = () => {
        rating = Number(b.dataset.n);
        dlg.querySelectorAll('[data-n]').forEach((x) => x.classList.toggle('on', Number(x.dataset.n) <= rating));
        $('.rate-hint', dlg).textContent = hints[rating];
      }));
      $('[data-save]', dlg).onclick = () => {
        const h = addRating({ recipeId, date: $('[data-date]', dlg).value || todayKey(), rating, note: $('[data-note]', dlg).value.trim() });
        close();
        after?.(h);
        toast(rating ? 'Rating saved' : 'Marked as cooked');
      };
    },
  });
}

// ---------- Recipes
function renderRecipes(root) {
  root.innerHTML = `
    <div class="toolbar">
      <div class="searchbox grow">${ICON.search}<input type="search" placeholder="Search ${S.recipes.length} recipes or ingredients" value="${esc(ui.q)}" data-q></div>
      <select data-sort aria-label="Sort">
        <option value="rotation">Due for a comeback</option>
        <option value="rating">Best rated</option>
        <option value="name">A–Z</option>
      </select>
      <button class="btn btn-primary" data-new>${ICON.plus} New</button>
    </div>
    <div class="chips">
      <button class="chip ${ui.cat === '' ? 'on' : ''}" data-cat="">All</button>
      ${Object.entries(CATEGORIES).map(([id, l]) => `<button class="chip ${ui.cat === id ? 'on' : ''}" data-cat="${id}">${l}</button>`).join('')}
      ${Object.entries(SOURCES).filter(([id]) => S.recipes.some((r) => r.source === id)).map(([id, s]) => `<button class="chip ${ui.cat === 'src:' + id ? 'on' : ''}" data-cat="src:${id}">${s.short}</button>`).join('')}
    </div>
    <ul class="cards" data-list></ul>`;
  $('[data-sort]', root).value = ui.sort;
  const draw = () => {
    const q = norm(ui.q);
    let list = S.recipes.filter((r) => {
      if (ui.cat.startsWith('src:') ? r.source !== ui.cat.slice(4) : ui.cat && r.category !== ui.cat) return false;
      return !q || norm(r.name).includes(q) || r.ingredients.some((i) => norm(i.item).includes(q)) || (r.tags || []).some((t) => norm(t).includes(q));
    });
    const last = (r) => lastCooked(r.id) || '0000';
    if (ui.sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    else if (ui.sort === 'rating') list.sort((a, b) => (ratingOf(b.id) ?? 0) - (ratingOf(a.id) ?? 0) || a.name.localeCompare(b.name, 'fr'));
    else list.sort((a, b) => last(a).localeCompare(last(b)) || (ratingOf(b.id) ?? 3.6) - (ratingOf(a.id) ?? 3.6));
    $('[data-list]', root).innerHTML = list.length ? list.map((r) => {
      const n = historyOf(r.id).length;
      return `<li><button class="card" data-id="${r.id}">
        <span class="day-title">${esc(r.name)}</span>
        <span class="meta">${srcTag(r)} <span class="tag">${esc(CATEGORIES[r.category] || '')}</span>${(r.tags || []).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</span>
        <span class="meta">${stars(ratingOf(r.id))}<span class="small muted">${n ? `${n}× · ` : ''}${ago(lastCooked(r.id))}</span></span>
      </button></li>`;
    }).join('') : '<li class="muted center pad">No recipe matches.</li>';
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

function openRecipe(id) {
  const r = recipe(id);
  if (!r) return;
  const hist = historyOf(id);
  const link = recipeLink(r);
  const k = ui.weekKey;
  const w = week(k);
  const body = `
    <div class="meta mb">${srcTag(r)} <span class="tag">${esc(CATEGORIES[r.category] || '')}</span>${(r.tags || []).map((t) => `<span class="tag">${esc(t)}</span>`).join('')} ${stars(ratingOf(id))}</div>
    ${link ? `<a class="btn btn-sm mb" href="${esc(link)}" target="_blank" rel="noopener">${ICON.link} ${r.url ? 'Open recipe' : `Search on ${esc(SOURCES[r.source].label)}`}</a>` : ''}
    ${r.notes ? `<p class="notes">${esc(r.notes)}</p>` : ''}
    <h3>Ingredients</h3>
    <ul class="ing">${r.ingredients.map((i) => `<li><span>${esc(i.item)}</span><span class="muted">${esc(i.qty)}</span></li>`).join('') || '<li class="muted">None yet. Edit to add them.</li>'}</ul>
    <h3>Add to week of ${fmtDate(k)}</h3>
    <div class="daypick">${DAYS.map((d, i) => `<button class="chip ${w.days[i] === id ? 'on' : ''}" data-day="${i}" title="${w.days[i] && w.days[i] !== id ? 'Replaces ' + esc(w.days[i] === OUT ? 'leftovers' : recipe(w.days[i])?.name || '') : ''}">${d.slice(0, 3)}${w.days[i] && w.days[i] !== id ? ' •' : ''}</button>`).join('')}</div>
    <h3>History</h3>
    <ul class="hist">${hist.map((h) => `<li><span>${fmtDate(h.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span> ${h.rating ? `<span class="stars">${'★'.repeat(h.rating)}</span>` : '<span class="muted small">no rating</span>'}
      ${h.note ? `<div class="small">${esc(h.note)}</div>` : ''}<button class="icon-btn sm" data-del-h="${h.id}" aria-label="Delete entry">${ICON.trash}</button></li>`).join('') || '<li class="muted">Not cooked yet.</li>'}</ul>`;
  modal(r.name, body, {
    footer: `<button class="btn btn-ghost" data-edit>${ICON.edit} Edit</button><span class="grow"></span><button class="btn btn-primary" data-rate>${ICON.check} Cooked it</button>`,
    onMount(dlg, close) {
      dlg.addEventListener('click', (e) => {
        const day = e.target.closest('[data-day]');
        if (day) { setDay(k, Number(day.dataset.day), w.days[day.dataset.day] === id ? null : id); close(); toast(`Planned for ${DAYS[day.dataset.day]}`); }
        const dh = e.target.closest('[data-del-h]');
        if (dh && confirm('Delete this entry?')) { deleteHistory(dh.dataset.delH); close(); openRecipe(id); }
        if (e.target.closest('[data-edit]')) { close(); editRecipe(id); }
        if (e.target.closest('[data-rate]')) {
          close();
          // If it is planned this week, tick that day off too.
          const i = w.days.indexOf(id);
          rateSheet(id, i >= 0 ? addDays(k, i) : todayKey(), (h) => { if (i >= 0) { week(k).cooked[i] = h.id; save(); } });
        }
      });
    },
  });
}

function editRecipe(id) {
  const r = id ? structuredClone(recipe(id)) : { id: uid(), name: '', source: 'nyt', url: '', category: 'pasta', tags: [], notes: '', ingredients: [] };
  const ingRow = (i = { qty: '', item: '', aisle: 'P' }) => `<div class="ing-row">
      <input placeholder="Qty" value="${esc(i.qty)}" data-f="qty" aria-label="Quantity">
      <input placeholder="Ingredient" value="${esc(i.item)}" data-f="item" aria-label="Ingredient">
      <select data-f="aisle" aria-label="Aisle">${Object.entries(AISLES).map(([c, l]) => `<option value="${c}" ${i.aisle === c ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <button type="button" class="icon-btn sm" data-rm aria-label="Remove">${ICON.x}</button></div>`;
  const body = `
    <label class="field"><span>Name</span><input data-name value="${esc(r.name)}" required></label>
    <div class="grid2">
      <label class="field"><span>Source</span><select data-source>${Object.entries(SOURCES).map(([v, s]) => `<option value="${v}" ${r.source === v ? 'selected' : ''}>${s.label}</option>`).join('')}</select></label>
      <label class="field"><span>Kind of dish</span><select data-cat>${Object.entries(CATEGORIES).map(([v, l]) => `<option value="${v}" ${r.category === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    </div>
    <label class="field"><span>Recipe link</span><input type="url" data-url value="${esc(r.url)}" placeholder="https://cooking.nytimes.com/recipes/…"></label>
    <label class="check mb"><input type="checkbox" data-weekend ${r.tags?.includes('weekend') ? 'checked' : ''}> Weekend dish (takes time)</label>
    <label class="field"><span>Notes</span><textarea rows="2" data-notes>${esc(r.notes)}</textarea></label>
    <h3>Ingredients <span class="small muted">— for the shopping list</span></h3>
    <div data-ings>${r.ingredients.map(ingRow).join('')}</div>
    <button type="button" class="btn btn-sm" data-add-ing>${ICON.plus} Ingredient</button>
    <details class="mt"><summary class="small">Paste a list</summary>
      <p class="small muted">One ingredient per line, e.g. “200 g lardons”. Lines are added to the list above.</p>
      <textarea rows="4" data-paste></textarea><button type="button" class="btn btn-sm" data-parse>Add lines</button></details>`;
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
            const m = line.match(/^([\d.,/]+\s*(?:g|kg|ml|cl|l|tranches?|boîtes?|c\.?\s?à\s?s\.?|c\.?\s?à\s?c\.?)?)\s+(?:de\s+|d’|d')?(.+)$/i);
            box.insertAdjacentHTML('beforeend', ingRow({ qty: m ? m[1].trim() : '', item: cap(m ? m[2] : line), aisle: guessAisle(m ? m[2] : line) }));
          }
          ta.value = '';
        }
        if (e.target.closest('[data-delete]') && confirm(`Delete “${r.name}” and its history?`)) { deleteRecipe(id); close(); }
        if (e.target.closest('[data-save]')) {
          const name = $('[data-name]', dlg).value.trim();
          if (!name) { $('[data-name]', dlg).focus(); return; }
          const tags = (r.tags || []).filter((t) => t !== 'weekend');
          if ($('[data-weekend]', dlg).checked) tags.push('weekend');
          upsertRecipe({
            ...r, name, tags,
            source: $('[data-source]', dlg).value,
            category: $('[data-cat]', dlg).value,
            url: $('[data-url]', dlg).value.trim(),
            notes: $('[data-notes]', dlg).value.trim(),
            ingredients: [...box.querySelectorAll('.ing-row')].map((row) => ({
              qty: $('[data-f=qty]', row).value.trim(), item: $('[data-f=item]', row).value.trim(), aisle: $('[data-f=aisle]', row).value,
            })).filter((i) => i.item),
          });
          close();
          toast('Recipe saved');
        }
      });
    },
  });
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Best guess for pasted lines; the aisle stays editable.
function guessAisle(item) {
  const n = norm(item);
  const has = (words) => words.some((w) => n.includes(w));
  if (has(['surgel', 'frites', 'petits pois'])) return 'F';
  if (has(['poulet', 'boeuf', 'bœuf', 'porc', 'dinde', 'saucisse', 'steak', 'poisson', 'saumon', 'cabillaud', 'crevette', 'agneau', 'veau'])) return 'M';
  if (has(['lait', 'creme', 'beurre', 'fromage', 'oeuf', 'œuf', 'yaourt', 'mozza', 'parmesan', 'gruyere', 'emmental', 'comte', 'cheddar', 'feta', 'lardon', 'jambon', 'pate a', 'pate feuill', 'pate bris', 'burrata', 'ricotta'])) return 'D';
  if (has(['pain', 'baguette', 'bagel', 'brioche'])) return 'B';
  if (has(['vin', 'biere', 'jus', 'couche', 'papier', 'lessive', 'savon'])) return 'O';
  if (has(['riz', 'pates', 'spaghetti', 'farine', 'sucre', 'huile', 'boite', 'conserve', 'sauce', 'epice', 'lentille', 'pois chiche', 'haricots rouges', 'tomates concass', 'passata', 'bouillon', 'thon', 'coco', 'cafe', 'the ', 'cereale', 'biscuit', 'chocolat', 'confiture'])) return 'S';
  return 'P';
}

// ---------- Shopping
function renderShop(root) {
  const k = ui.weekKey;
  const sh = shop(k);
  const items = shoppingList(k);
  const buy = items.filter((i) => !i.staple);
  const pantry = items.filter((i) => i.staple);
  const done = buy.filter((i) => sh.checked[i.key]).length;
  const meals = week(k).days.filter((d) => d && d !== OUT).map(recipe).filter(Boolean);

  const row = (i) => `<li class="${sh.checked[i.key] ? 'got' : ''}">
      <label><input type="checkbox" data-key="${esc(i.key)}" ${sh.checked[i.key] ? 'checked' : ''}>
      <span class="grow"><span class="item">${esc(i.item)}</span>${i.qty ? ` <span class="qty">${esc(i.qty)}</span>` : ''}
      ${i.recipes.length ? `<span class="from">${i.recipes.map(esc).join(' · ')}</span>` : '<span class="from">Added by hand</span>'}</span></label>
      ${i.extraId ? `<button class="icon-btn sm" data-rm-extra="${i.extraId}" aria-label="Remove">${ICON.x}</button>`
        : `<button class="icon-btn sm" data-staple="${esc(i.item)}" title="${i.staple ? 'Put back on the list' : 'Always have it: move to pantry check'}" aria-label="Toggle pantry">${ICON.pantry}</button>`}
    </li>`;

  const groups = Object.entries(AISLES).map(([c, label]) => {
    const list = buy.filter((i) => i.aisle === c).sort((a, b) => !!sh.checked[a.key] - !!sh.checked[b.key]);
    return list.length ? `<section class="aisle"><h3>${label}</h3><ul class="shop">${list.map(row).join('')}</ul></section>` : '';
  }).join('');

  root.innerHTML = `
    ${weekNav()}
    ${meals.length ? `<p class="small muted">${meals.length} meal${meals.length > 1 ? 's' : ''}: ${meals.map((r) => esc(r.name)).join(' · ')}</p>` : ''}
    <div class="btn-row mb">
      <button class="btn" data-copy>${ICON.copy} Copy</button>
      ${navigator.share ? `<button class="btn" data-share>${ICON.share} Share</button>` : ''}
      ${done ? `<button class="btn btn-ghost" data-reset>Uncheck all</button>` : ''}
      <span class="grow"></span>${buy.length ? `<span class="small muted">${done}/${buy.length} in the basket</span>` : ''}
    </div>
    <form class="add-extra" data-extra>
      <input placeholder="Add something else (lait, couches, café…)" data-extra-item aria-label="Extra item">
      <button class="btn">${ICON.plus}</button>
    </form>
    ${buy.length ? groups : `<div class="empty-state">Nothing to buy yet. <a href="#week">Plan some meals</a> and their ingredients appear here.</div>`}
    ${pantry.length ? `<details class="pantry" ${ui.showPantry ? 'open' : ''}><summary><strong>Pantry check</strong> <span class="muted small">— ${pantry.length} staples you usually have</span></summary>
      <ul class="shop">${pantry.map(row).join('')}</ul></details>` : ''}`;

  bindWeekNav(root);
  root.addEventListener('change', (e) => {
    const key = e.target.dataset.key;
    if (key == null) return;
    if (e.target.checked) sh.checked[key] = true;
    else delete sh.checked[key];
    save();
  });
  root.querySelector('.pantry')?.addEventListener('toggle', (e) => { ui.showPantry = e.target.open; });
  $('[data-extra]', root).addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('[data-extra-item]', root).value.trim();
    if (!v) return;
    sh.extras.push({ id: uid(), item: v, aisle: guessAisle(v) });
    save();
    $('[data-extra-item]')?.focus();
  });
  root.addEventListener('click', async (e) => {
    const t = e.target;
    if (t.closest('[data-staple]')) {
      const item = t.closest('[data-staple]').dataset.staple;
      S.staples = isStaple(item) ? S.staples.filter((s) => norm(s) !== norm(item)) : [...S.staples, item];
      save();
      toast(isStaple(item) ? `${item}: moved to pantry check` : `${item}: back on the list`);
    }
    if (t.closest('[data-rm-extra]')) { sh.extras = sh.extras.filter((x) => x.id !== t.closest('[data-rm-extra]').dataset.rmExtra); save(); }
    if (t.closest('[data-reset]')) { sh.checked = {}; save(); }
    if (t.closest('[data-copy]') || t.closest('[data-share]')) {
      const text = listText(k, buy.filter((i) => !sh.checked[i.key]));
      if (t.closest('[data-share]')) { try { await navigator.share({ title: 'Courses', text }); } catch {} }
      else { await navigator.clipboard.writeText(text); toast('List copied'); }
    }
  });
}

function listText(k, items) {
  const lines = [`Courses — semaine du ${fromKey(k).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`];
  for (const [c, label] of Object.entries(AISLES)) {
    const list = items.filter((i) => i.aisle === c);
    if (!list.length) continue;
    lines.push('', label.toUpperCase(), ...list.map((i) => `☐ ${i.item}${i.qty ? ` (${i.qty})` : ''}`));
  }
  return lines.join('\n');
}

// ---------- Data
function renderData(root) {
  const cooked = S.history.length;
  root.innerHTML = `
    <section class="panel">
      <h2>Backup and sharing</h2>
      <p class="small muted">Everything is saved in this browser only (${S.recipes.length} recipes, ${cooked} meals logged). Download a backup now and then, or to move your plan to another phone: open the app there and choose “Restore”.</p>
      <div class="btn-row"><button class="btn" data-export>Download backup</button><label class="btn">Restore from file<input type="file" accept="application/json,.json" data-import hidden></label></div>
    </section>
    <section class="panel">
      <h2>Pantry staples</h2>
      <p class="small muted">Shown as a pantry check instead of on the shopping list. One per line.</p>
      <textarea rows="7" data-staples>${esc(S.staples.join('\n'))}</textarea>
      <button class="btn btn-sm mt" data-save-staples>Save staples</button>
    </section>
    <section class="panel">
      <h2>Start over</h2>
      <p class="small muted">Replace everything with the starter list of recipes. Ratings, history and plans are lost.</p>
      <button class="btn btn-danger-ghost" data-reset>Reset to starter recipes</button>
    </section>`;
  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-export]')) {
      const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `meals-backup-${todayKey()}.json` });
      a.click();
      URL.revokeObjectURL(a.href);
    }
    if (e.target.closest('[data-save-staples]')) {
      S.staples = $('[data-staples]', root).value.split('\n').map((s) => s.trim()).filter(Boolean);
      save();
      toast('Staples saved');
    }
    if (e.target.closest('[data-reset]') && confirm('Replace everything with the starter recipes? Ratings and plans will be lost.')) {
      replaceAll(starter());
      toast('Back to the starter recipes');
    }
  });
  $('[data-import]', root).addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!Array.isArray(data.recipes)) throw new Error('not a backup');
      if (!confirm(`Replace this device’s data with the backup (${data.recipes.length} recipes)?`)) return;
      replaceAll(data);
      toast('Backup restored');
    } catch {
      toast('That file is not a meal backup');
    }
  });
}

// ---------- boot
onChange(() => { if (!document.querySelector('dialog[open]')) shell(); else pendingRender = true; });
let pendingRender = false;
new MutationObserver(() => {
  if (pendingRender && !document.querySelector('dialog[open]')) { pendingRender = false; shell(); }
}).observe(document.body, { childList: true });
window.addEventListener('hashchange', () => { shell(); window.scrollTo(0, 0); });
save(); // persists the starter data on first visit
shell();

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
