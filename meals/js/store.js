// App state and the domain logic: plan, ratings, rotation scoring, family
// suggestions and the aggregated shopping list. Changes apply to the local
// state first, so the app feels instant, then are written to the backend; a
// failed write reloads everything so the screen never shows unsaved data.
import { SEED, STAPLES } from './seed.js';

export const SOURCES = {
  nyt: { label: 'NYT Cooking', short: 'NYT', search: 'https://cooking.nytimes.com/search?q=' },
  cookomix: { label: 'Cookomix', short: 'Cookomix', search: 'https://www.cookomix.com/?s=' },
  yummix: { label: 'Yummix', short: 'Yummix', search: 'https://www.yummix.fr/?s=' },
  home: { label: 'Family recipe', short: 'Home', search: '' },
  other: { label: 'Other', short: 'Other', search: '' },
};

export const CATEGORIES = {
  soup: 'Soup',
  pasta: 'Pasta & gnocchi',
  bake: 'Bakes & gratins',
  meat: 'Meat & poultry',
  fish: 'Fish',
  veggie: 'Veggie & rice',
  salad: 'Salads',
  texmex: 'Tex-Mex',
  fun: 'Fun night',
};

// Store walk order for the shopping list.
export const AISLES = { P: 'Produce', M: 'Meat & fish', D: 'Dairy & chilled', B: 'Bakery', S: 'Pantry', F: 'Frozen', O: 'Drinks & other' };
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const OUT = 'out'; // a day marked "leftovers / eating out"

// ---------- dates (local time, keys are YYYY-MM-DD)
export const toKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (k, n) => { const d = fromKey(k); d.setDate(d.getDate() + n); return toKey(d); };
export const mondayOf = (d = new Date()) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return toKey(x); };
export const todayKey = () => toKey(new Date());
const daysBetween = (a, b) => Math.round((fromKey(b) - fromKey(a)) / 86400000);

export const uid = () => crypto.randomUUID();
export const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, "'").trim();

// ---------- state
export const S = {
  me: null,
  members: [],
  recipes: [],
  cooks: [],
  plan: {}, // day -> { day, recipe_id, out, cooked }
  shopping: {}, // week -> { week, checked, extras }
  staples: [],
  seeded: false,
  suggestions: [],
  votes: [],
};

let backend = null;
let onError = (e) => console.error(e);
const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);
const emit = () => listeners.forEach((fn) => fn());

export function init(b, { error } = {}) {
  backend = b;
  if (error) onError = error;
}
export const getBackend = () => backend;

// `quiet` (background refresh): only re-render when something changed, so a
// refresh never interrupts typing.
let lastLoaded = '';
export async function reload({ quiet = false } = {}) {
  const t = await backend.loadAll();
  const sig = JSON.stringify(t);
  const same = sig === lastLoaded;
  lastLoaded = sig;
  if (quiet && same) return;
  S.members = t.members;
  S.me = t.members.find((m) => m.id === S.me?.id) || S.me;
  S.recipes = t.recipes;
  S.cooks = t.cooks;
  S.plan = Object.fromEntries(t.plan.map((r) => [r.day, r]));
  S.shopping = Object.fromEntries(t.shopping.map((r) => [r.week, r]));
  const settings = Object.fromEntries(t.settings.map((r) => [r.key, r.value]));
  S.staples = settings.staples || [...STAPLES];
  S.seeded = !!settings.seeded;
  S.suggestions = t.suggestions;
  S.votes = t.votes;
  emit();
}

// Runs a backend write; the local state was already changed by the caller.
function persist(fn) {
  emit();
  return Promise.resolve()
    .then(fn)
    .catch(async (e) => {
      onError(e);
      try { await reload(); } catch {}
    });
}

export const isParent = () => S.me?.role === 'parent';
export const member = (id) => S.members.find((m) => m.id === id);

// First sign-in of a parent: load the starter recipes.
export async function seedIfEmpty() {
  if (!isParent() || S.recipes.length || S.seeded) return;
  const recipes = SEED.map((r) => ({
    id: uid(),
    name: r.name,
    source: r.src || 'home',
    url: '',
    category: r.cat,
    tags: r.tags || [],
    notes: r.notes || '',
    ingredients: r.ing.map((line) => { const [qty, item, aisle] = line.split('|'); return { qty, item, aisle }; }),
  }));
  // Ticked off in the paper plan: logged as cooked last week, unrated.
  const lastWeek = addDays(mondayOf(), -4);
  const cooks = SEED.flatMap((r, i) => (r.cooked ? [{ id: uid(), recipe_id: recipes[i].id, date: lastWeek, rating: null, note: '', member_id: null }] : []));
  S.recipes = recipes;
  S.cooks = cooks;
  S.staples = [...STAPLES];
  S.seeded = true;
  await persist(async () => {
    await backend.upsert('recipes', recipes);
    if (cooks.length) await backend.upsert('cooks', cooks);
    await backend.upsert('settings', [{ key: 'staples', value: S.staples }, { key: 'seeded', value: true }]);
  });
}

// ---------- recipes & ratings
export const recipe = (id) => S.recipes.find((r) => r.id === id);
export const historyOf = (id) => S.cooks.filter((c) => c.recipe_id === id).sort((a, b) => b.date.localeCompare(a.date) || (b.created_at || '').localeCompare(a.created_at || ''));

export function ratingOf(id) {
  const rated = S.cooks.filter((c) => c.recipe_id === id && c.rating);
  if (!rated.length) return null;
  return rated.reduce((n, c) => n + c.rating, 0) / rated.length;
}

export const ratingsOn = (recipeId, date) => S.cooks.filter((c) => c.recipe_id === recipeId && c.date === date && c.rating);
export const myRating = (recipeId, date) => S.cooks.find((c) => c.recipe_id === recipeId && c.date === date && c.member_id === S.me?.id);

export function lastCooked(id) {
  let last = null;
  for (const c of S.cooks) if (c.recipe_id === id && (!last || c.date > last)) last = c.date;
  for (const p of Object.values(S.plan)) if (p.recipe_id === id && p.cooked && (!last || p.day > last)) last = p.day;
  return last;
}

export function upsertRecipe(r) {
  const i = S.recipes.findIndex((x) => x.id === r.id);
  if (i >= 0) S.recipes[i] = r;
  else S.recipes.push(r);
  const { created_at, updated_at, ...row } = r;
  return persist(() => backend.upsert('recipes', [{ ...row, updated_at: new Date().toISOString() }]));
}

export function deleteRecipe(id) {
  S.recipes = S.recipes.filter((r) => r.id !== id);
  S.cooks = S.cooks.filter((c) => c.recipe_id !== id);
  S.suggestions = S.suggestions.filter((s) => s.recipe_id !== id);
  for (const p of Object.values(S.plan)) if (p.recipe_id === id) p.recipe_id = null;
  return persist(() => backend.remove('recipes', { id }));
}

// One rating per person per meal: rating again replaces it.
export function rate({ recipe_id, date, rating, note }) {
  const existing = myRating(recipe_id, date);
  const row = { id: existing?.id || uid(), recipe_id, date, rating: rating || null, note: note || '', member_id: S.me.id };
  if (existing) Object.assign(existing, row);
  else S.cooks.push(row);
  return persist(() => backend.upsert('cooks', [row]));
}

export function deleteCook(id) {
  S.cooks = S.cooks.filter((c) => c.id !== id);
  return persist(() => backend.remove('cooks', { id }));
}

// ---------- the plan
export function week(weekKey) {
  const days = [];
  const cooked = [];
  for (let i = 0; i < 7; i++) {
    const p = S.plan[addDays(weekKey, i)];
    days.push(p?.out ? OUT : p?.recipe_id || null);
    cooked.push(!!p?.cooked);
  }
  return { days, cooked };
}

function planRow(day, value) {
  return { day, recipe_id: value && value !== OUT ? value : null, out: value === OUT, cooked: false, updated_at: new Date().toISOString() };
}

export function setDay(weekKey, i, value) {
  const day = addDays(weekKey, i);
  if (!value) {
    delete S.plan[day];
    return persist(() => backend.remove('plan', { day }));
  }
  S.plan[day] = planRow(day, value);
  return persist(() => backend.upsert('plan', [S.plan[day]]));
}

export function setCooked(weekKey, i, cooked) {
  const p = S.plan[addDays(weekKey, i)];
  if (!p) return;
  p.cooked = cooked;
  p.updated_at = new Date().toISOString();
  return persist(() => backend.upsert('plan', [p]));
}

export function clearWeek(weekKey) {
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(weekKey, i)).filter((d) => S.plan[d]);
  days.forEach((d) => delete S.plan[d]);
  return persist(() => Promise.all(days.map((day) => backend.remove('plan', { day }))));
}

// Most recent date a recipe was cooked or planned before `beforeKey`.
function lastSeen(id, beforeKey) {
  let last = null;
  for (const c of S.cooks) if (c.recipe_id === id && c.date < beforeKey && (!last || c.date > last)) last = c.date;
  for (const p of Object.values(S.plan)) if (p.recipe_id === id && p.day < beforeKey && (!last || p.day > last)) last = p.day;
  return last;
}

// How much a recipe deserves a slot in a week. Favours good ratings, dishes
// not had for a while and what the family voted for; avoids repeats and the
// same kind of dish twice in a week.
export function score(r, weekKey) {
  const w = week(weekKey);
  if (w.days.includes(r.id)) return 0;
  const rating = ratingOf(r.id) ?? 3.6;
  if (rating < 2.5) return 0.02;
  const seen = lastSeen(r.id, weekKey);
  const since = seen ? daysBetween(seen, weekKey) : 60;
  let s = (rating / 5) ** 2 * (0.4 + Math.min(since, 90) / 30);
  if (since < 14) s *= 0.08;
  const sameCat = w.days.filter((d) => d && d !== OUT && recipe(d)?.category === r.category).length;
  s *= 0.3 ** sameCat;
  const sug = S.suggestions.find((x) => x.week === weekKey && x.recipe_id === r.id);
  if (sug) s *= 3 + 2 * votesFor(sug.id).length;
  return s;
}

// Weekend dishes are only suggested for Saturday and Sunday (still pickable by hand).
export const fitsDay = (r, i) => !(i < 5 && r.tags?.includes('weekend'));

function pick(weekKey, i, exclude = null) {
  const scored = S.recipes.filter((r) => r.id !== exclude && fitsDay(r, i)).map((r) => [r, score(r, weekKey)]).filter(([, s]) => s > 0);
  const total = scored.reduce((n, [, s]) => n + s, 0);
  let x = Math.random() * total;
  for (const [r, s] of scored) if ((x -= s) <= 0) return r.id;
  return scored.at(-1)?.[0].id ?? null;
}

export function suggestDay(weekKey, i) {
  const day = addDays(weekKey, i);
  const previous = S.plan[day]?.recipe_id;
  delete S.plan[day];
  return setDay(weekKey, i, pick(weekKey, i, previous));
}

// Fills the empty days: the family's most-voted suggestions first, then the
// rotation.
export function suggestWeek(weekKey) {
  const rows = [];
  const empty = () => week(weekKey).days.map((d, i) => (d ? -1 : i)).filter((i) => i >= 0);
  const place = (i, id) => {
    const day = addDays(weekKey, i);
    S.plan[day] = planRow(day, id);
    rows.push(S.plan[day]);
  };
  for (const s of suggestionsFor(weekKey)) {
    const r = s.recipe_id && recipe(s.recipe_id);
    if (!r || week(weekKey).days.includes(r.id)) continue;
    const i = empty().find((d) => fitsDay(r, d));
    if (i != null) place(i, r.id);
  }
  for (const i of empty()) {
    const id = pick(weekKey, i);
    if (id) place(i, id);
  }
  return persist(() => rows.length && backend.upsert('plan', rows));
}

// ---------- family suggestions
export const votesFor = (suggestionId) => S.votes.filter((v) => v.suggestion_id === suggestionId);

export function suggestionsFor(weekKey) {
  return S.suggestions
    .filter((s) => s.week === weekKey)
    .map((s) => ({ ...s, votes: votesFor(s.id) }))
    .sort((a, b) => b.votes.length - a.votes.length || (a.created_at || '').localeCompare(b.created_at || ''));
}

// Suggesting something already suggested counts as a vote for it.
export function suggest({ week: weekKey, recipe_id = null, idea = null, note = '' }) {
  if (recipe_id) {
    const existing = S.suggestions.find((s) => s.week === weekKey && s.recipe_id === recipe_id);
    if (existing) {
      if (!votesFor(existing.id).some((v) => v.member_id === S.me.id)) toggleVote(existing.id);
      return { already: true };
    }
  }
  const row = { id: uid(), week: weekKey, recipe_id, idea, note, member_id: S.me.id, created_at: new Date().toISOString() };
  const vote = { suggestion_id: row.id, member_id: S.me.id };
  S.suggestions.push(row);
  S.votes.push(vote);
  persist(async () => {
    await backend.upsert('suggestions', [row]);
    await backend.upsert('votes', [vote]);
  });
  return { already: false };
}

export function withdraw(id) {
  S.suggestions = S.suggestions.filter((s) => s.id !== id);
  S.votes = S.votes.filter((v) => v.suggestion_id !== id);
  return persist(() => backend.remove('suggestions', { id }));
}

export function toggleVote(suggestionId) {
  const mine = S.votes.find((v) => v.suggestion_id === suggestionId && v.member_id === S.me.id);
  if (mine) {
    S.votes = S.votes.filter((v) => v !== mine);
    return persist(() => backend.remove('votes', { suggestion_id: suggestionId, member_id: S.me.id }));
  }
  const vote = { suggestion_id: suggestionId, member_id: S.me.id };
  S.votes.push(vote);
  return persist(() => backend.upsert('votes', [vote]));
}

// ---------- shopping
export function shop(weekKey) {
  return S.shopping[weekKey] || (S.shopping[weekKey] = { week: weekKey, checked: {}, extras: [] });
}

export const saveShop = (weekKey) => persist(() => backend.upsert('shopping', [shop(weekKey)]));
export const isStaple = (item) => S.staples.some((s) => norm(s) === norm(item));

export function setStaples(list) {
  S.staples = list;
  return persist(() => backend.upsert('settings', [{ key: 'staples', value: list }]));
}

// Adds up quantities that share a unit ("200 g" + "300 g" = "500 g") and lists
// the rest side by side; this is a high-level list, not a precise one.
function sumQty(qtys) {
  const units = new Map();
  const loose = [];
  let bare = 0;
  for (const q of qtys) {
    const t = String(q || '').trim();
    if (!t) continue;
    const m = t.replace(',', '.').match(/^(\d+(?:\.\d+)?|\d+\/\d+)\s*(g|kg|ml|cl|l)?$/i);
    if (!m) { loose.push(t); continue; }
    const n = m[1].includes('/') ? m[1].split('/').reduce((a, b) => a / b) : Number(m[1]);
    if (!m[2]) { bare += n; continue; }
    let unit = m[2].toLowerCase();
    let v = n;
    if (unit === 'kg') { unit = 'g'; v *= 1000; }
    if (unit === 'l') { unit = 'ml'; v *= 1000; }
    if (unit === 'cl') { unit = 'ml'; v *= 10; }
    units.set(unit, (units.get(unit) || 0) + v);
  }
  const fmt = (v) => String(Math.round(v * 100) / 100).replace('.', ',');
  const out = [];
  if (bare) out.push(fmt(bare));
  for (const [u, v] of units) {
    if (u === 'g') out.push(v >= 1000 ? `${fmt(v / 1000)} kg` : `${fmt(v)} g`);
    else out.push(v >= 1000 ? `${fmt(v / 1000)} l` : v % 10 === 0 ? `${fmt(v / 10)} cl` : `${fmt(v)} ml`);
  }
  return [...out, ...loose].join(' + ');
}

export function shoppingList(weekKey) {
  const map = new Map();
  for (const id of week(weekKey).days) {
    const r = id && id !== OUT && recipe(id);
    if (!r) continue;
    for (const ing of r.ingredients) {
      if (!ing.item?.trim()) continue;
      const key = norm(ing.item).replace(/(s|x)\b/g, ''); // oignon = oignons
      const e = map.get(key) || { key, item: ing.item.trim(), aisle: ing.aisle || 'O', qtys: [], recipes: [] };
      e.qtys.push(ing.qty);
      if (!e.recipes.includes(r.name)) e.recipes.push(r.name);
      map.set(key, e);
    }
  }
  for (const x of shop(weekKey).extras) {
    const key = 'x:' + x.id;
    map.set(key, { key, item: x.item, aisle: x.aisle || 'O', qtys: [], recipes: [], extraId: x.id });
  }
  const items = [...map.values()].map((e) => ({ ...e, qty: sumQty(e.qtys), staple: !e.extraId && isStaple(e.item) }));
  items.sort((a, b) => a.item.localeCompare(b.item, 'fr'));
  return items;
}

// ---------- backup
export function backup() {
  return {
    app: 'meals',
    version: 2,
    exported_at: new Date().toISOString(),
    recipes: S.recipes,
    cooks: S.cooks,
    plan: Object.values(S.plan),
    shopping: Object.values(S.shopping),
    staples: S.staples,
  };
}

// Adds a backup's recipes, history, plan and lists to the family's data.
// People are not part of a backup; ratings by someone no longer in the family
// are kept without a name.
export async function restore(data) {
  if (data?.app !== 'meals' || !Array.isArray(data.recipes)) throw new Error('not a backup');
  const ids = new Set(S.members.map((m) => m.id));
  const cooks = (data.cooks || []).map((c) => ({ ...c, member_id: ids.has(c.member_id) ? c.member_id : null }));
  const strip = ({ created_at, updated_at, ...r }) => r;
  await backend.upsert('recipes', data.recipes.map(strip));
  if (cooks.length) await backend.upsert('cooks', cooks.map(({ created_at, ...c }) => c));
  if (data.plan?.length) await backend.upsert('plan', data.plan);
  if (data.shopping?.length) await backend.upsert('shopping', data.shopping);
  if (data.staples) await backend.upsert('settings', [{ key: 'staples', value: data.staples }, { key: 'seeded', value: true }]);
  await reload();
}
