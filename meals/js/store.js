// State, persistence (localStorage) and the domain logic: ratings, rotation
// scoring for week suggestions, and the aggregated shopping list.
import { SEED, STAPLES } from './seed.js';

const KEY = 'meals-v1';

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
export const AISLES = {
  P: 'Produce',
  M: 'Meat & fish',
  D: 'Dairy & chilled',
  B: 'Bakery',
  S: 'Pantry',
  F: 'Frozen',
  O: 'Drinks & other',
};

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const OUT = 'out'; // a day marked "leftovers / eating out"

// ---------- dates (local time, keys are YYYY-MM-DD)
export const toKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (k, n) => { const d = fromKey(k); d.setDate(d.getDate() + n); return toKey(d); };
export const mondayOf = (d = new Date()) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return toKey(x); };
export const todayKey = () => toKey(new Date());
const daysBetween = (a, b) => Math.round((fromKey(b) - fromKey(a)) / 86400000);

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, "'").trim();

// ---------- state
export let S = load();
const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);
export function save() {
  localStorage.setItem(KEY, JSON.stringify(S));
  listeners.forEach((fn) => fn());
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return migrate(JSON.parse(raw));
  } catch (e) {
    console.error('Could not read saved data', e);
  }
  return starter();
}

function migrate(s) {
  return { version: 1, recipes: [], history: [], weeks: {}, shopping: {}, staples: [...STAPLES], ...s };
}

export function starter() {
  const recipes = SEED.map((r) => ({
    id: uid(),
    name: r.name,
    source: r.src || 'home',
    url: '',
    category: r.cat,
    tags: r.tags || [],
    notes: r.notes || '',
    ingredients: r.ing.map((line) => {
      const [qty, item, aisle] = line.split('|');
      return { qty, item, aisle };
    }),
  }));
  // Ticked off in the paper plan: logged as cooked last week, unrated.
  const lastWeek = addDays(mondayOf(), -4);
  const history = SEED.flatMap((r, i) => (r.cooked ? [{ id: uid(), recipeId: recipes[i].id, date: lastWeek, rating: null, note: '' }] : []));
  return { version: 1, recipes, history, weeks: {}, shopping: {}, staples: [...STAPLES] };
}

export function replaceAll(next) {
  S = migrate(next);
  save();
}

// ---------- recipes & ratings
export const recipe = (id) => S.recipes.find((r) => r.id === id);
export const historyOf = (id) => S.history.filter((h) => h.recipeId === id).sort((a, b) => b.date.localeCompare(a.date));

export function ratingOf(id) {
  const rated = S.history.filter((h) => h.recipeId === id && h.rating);
  if (!rated.length) return null;
  return rated.reduce((n, h) => n + h.rating, 0) / rated.length;
}

export function upsertRecipe(r) {
  const i = S.recipes.findIndex((x) => x.id === r.id);
  if (i >= 0) S.recipes[i] = r;
  else S.recipes.push(r);
  save();
}

export function deleteRecipe(id) {
  S.recipes = S.recipes.filter((r) => r.id !== id);
  S.history = S.history.filter((h) => h.recipeId !== id);
  for (const w of Object.values(S.weeks)) w.days = w.days.map((d) => (d === id ? null : d));
  save();
}

export function addRating({ recipeId, date, rating, note }) {
  const h = { id: uid(), recipeId, date, rating: rating || null, note: note || '' };
  S.history.push(h);
  save();
  return h;
}

export function deleteHistory(id) {
  S.history = S.history.filter((h) => h.id !== id);
  for (const w of Object.values(S.weeks)) w.cooked = w.cooked.map((c) => (c === id ? null : c));
  save();
}

// ---------- weeks
export function week(key) {
  if (!S.weeks[key]) S.weeks[key] = { days: Array(7).fill(null), cooked: Array(7).fill(null) };
  return S.weeks[key];
}

export function setDay(key, i, recipeId) {
  const w = week(key);
  w.days[i] = recipeId;
  w.cooked[i] = null;
  save();
}

// Most recent date a recipe was cooked or planned before `beforeKey`.
export function lastSeen(id, beforeKey) {
  let last = null;
  for (const h of S.history) if (h.recipeId === id && h.date < beforeKey && (!last || h.date > last)) last = h.date;
  for (const [wk, w] of Object.entries(S.weeks)) {
    w.days.forEach((d, i) => {
      const date = addDays(wk, i);
      if (d === id && date < beforeKey && (!last || date > last)) last = date;
    });
  }
  return last;
}

export function lastCooked(id) {
  const h = historyOf(id)[0];
  return h ? h.date : null;
}

// How much a recipe deserves a slot on a given day of a week. Favours good
// ratings and dishes not had for a while, avoids repeats and the same kind of
// dish twice in a week.
export function score(r, weekKey, dayIndex) {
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
  return s;
}

function pick(weekKey, dayIndex, exclude = null) {
  // Weekend dishes are only suggested for Saturday and Sunday (still pickable by hand).
  const scored = S.recipes.filter((r) => r.id !== exclude && !(dayIndex < 5 && r.tags?.includes('weekend'))).map((r) => [r, score(r, weekKey, dayIndex)]).filter(([, s]) => s > 0);
  const total = scored.reduce((n, [, s]) => n + s, 0);
  let x = Math.random() * total;
  for (const [r, s] of scored) if ((x -= s) <= 0) return r.id;
  return scored.at(-1)?.[0].id ?? null;
}

export function suggestDay(weekKey, i) {
  const w = week(weekKey);
  const previous = w.days[i];
  w.days[i] = null;
  w.days[i] = pick(weekKey, i, previous);
  w.cooked[i] = null;
  save();
}

export function suggestWeek(weekKey) {
  const w = week(weekKey);
  for (let i = 0; i < 7; i++) if (!w.days[i]) w.days[i] = pick(weekKey, i);
  save();
}

export function clearWeek(weekKey) {
  S.weeks[weekKey] = { days: Array(7).fill(null), cooked: Array(7).fill(null) };
  save();
}

// ---------- shopping
export function shop(weekKey) {
  if (!S.shopping[weekKey]) S.shopping[weekKey] = { checked: {}, extras: [] };
  return S.shopping[weekKey];
}

export const isStaple = (item) => S.staples.some((s) => norm(s) === norm(item));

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
  const w = week(weekKey);
  const map = new Map();
  w.days.forEach((id) => {
    const r = id && id !== OUT && recipe(id);
    if (!r) return;
    for (const ing of r.ingredients) {
      if (!ing.item?.trim()) continue;
      const key = norm(ing.item).replace(/(s|x)\b/g, ''); // oignon = oignons
      const e = map.get(key) || { key, item: ing.item.trim(), aisle: ing.aisle || 'O', qtys: [], recipes: [] };
      e.qtys.push(ing.qty);
      if (!e.recipes.includes(r.name)) e.recipes.push(r.name);
      map.set(key, e);
    }
  });
  for (const x of shop(weekKey).extras) {
    const key = 'x:' + x.id;
    map.set(key, { key, item: x.item, aisle: x.aisle || 'O', qtys: [], recipes: [], extraId: x.id });
  }
  const items = [...map.values()].map((e) => ({ ...e, qty: sumQty(e.qtys), staple: !e.extraId && isStaple(e.item) }));
  items.sort((a, b) => a.item.localeCompare(b.item, 'fr'));
  return items;
}
