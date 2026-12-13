// App state and the domain logic: plan, ratings, rotation scoring, family
// suggestions and the aggregated shopping list. Changes apply to the local
// state first, so the app feels instant, then are written to the backend; a
// failed write reloads everything so the screen never shows unsaved data.
import { SEED, STAPLES } from './seed.js';
import { sumQty } from './units.js';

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
export const DEFAULT_PEOPLE = 4;
export const MAX_NIGHTS = 3;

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
  plan: {}, // day -> { day, recipe_id, out, cooked, servings, nights }
  shopping: {}, // week -> { week, checked, extras }
  staples: [],
  household: DEFAULT_PEOPLE, // people a meal is planned for unless a day says otherwise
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
  S.household = Number(settings.servings) || DEFAULT_PEOPLE;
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
    servings: DEFAULT_PEOPLE,
    nights: r.nights || 1,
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
export const nightsOf = (row) => Math.min(MAX_NIGHTS, Math.max(1, row?.nights || 1));
export const peopleFor = (row) => row?.servings || S.household;
// How much to scale a recipe's ingredients for a planned meal.
export const scaleFor = (row, r) => peopleFor(row) / (r?.servings || DEFAULT_PEOPLE);

// A week as the screens see it. `days[i]` is the recipe id planned that day
// (or OUT, or null). A dish that lasts several nights covers the following
// free days with its leftovers: `left[i]` is then { recipe_id, from } where
// `from` is the day it was cooked. A meal planned on a covered day wins over
// the leftovers.
export function week(weekKey) {
  const days = [];
  const cooked = [];
  const rows = [];
  const left = [];
  let carry = null;
  for (let i = -(MAX_NIGHTS - 1); i < 7; i++) {
    const day = addDays(weekKey, i);
    const p = S.plan[day];
    let l = null;
    if (p) carry = p.recipe_id && !p.out && nightsOf(p) > 1 ? { recipe_id: p.recipe_id, from: day, more: nightsOf(p) - 1 } : null;
    else if (carry) {
      l = { recipe_id: carry.recipe_id, from: carry.from };
      carry = --carry.more ? carry : null;
    }
    if (i < 0) continue;
    days.push(p?.out ? OUT : p?.recipe_id || null);
    cooked.push(!!p?.cooked);
    rows.push(p || null);
    left.push(l);
  }
  return { days, cooked, rows, left };
}

// Days with nothing on them: no meal and no leftovers.
export const freeDays = (weekKey) => {
  const w = week(weekKey);
  return w.days.map((d, i) => (d || w.left[i] ? -1 : i)).filter((i) => i >= 0);
};

function planRow(day, value) {
  const r = value && value !== OUT ? recipe(value) : null;
  return {
    day, recipe_id: r ? r.id : null, out: value === OUT, cooked: false,
    servings: null, nights: r ? nightsOf(r) : 1, updated_at: new Date().toISOString(),
  };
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

// People and nights for one planned meal.
export function setDayOptions(weekKey, i, { servings, nights }) {
  const p = S.plan[addDays(weekKey, i)];
  if (!p) return;
  if (servings !== undefined) p.servings = servings === S.household ? null : servings;
  if (nights !== undefined) p.nights = nights;
  p.updated_at = new Date().toISOString();
  return persist(() => backend.upsert('plan', [p]));
}

// Cook day i's meal on day j instead, and day j's on day i. Leftovers follow
// the dish they come from.
export function swapDays(weekKey, i, j) {
  if (i === j) return;
  const a = addDays(weekKey, i);
  const b = addDays(weekKey, j);
  const ra = S.plan[a];
  const rb = S.plan[b];
  if (ra?.cooked || rb?.cooked) return;
  const now = new Date().toISOString();
  const writes = [];
  const removes = [];
  delete S.plan[a];
  delete S.plan[b];
  if (ra) writes.push((S.plan[b] = { ...ra, day: b, updated_at: now }));
  else removes.push(b);
  if (rb) writes.push((S.plan[a] = { ...rb, day: a, updated_at: now }));
  else removes.push(a);
  return persist(async () => {
    if (writes.length) await backend.upsert('plan', writes);
    for (const day of removes) await backend.remove('plan', { day });
  });
}

export function setHousehold(n) {
  S.household = n;
  return persist(() => backend.upsert('settings', [{ key: 'servings', value: n }]));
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

// Fills the free days: the family's most-voted suggestions first, then the
// rotation. A dish that lasts two nights leaves the next day to its leftovers.
export function suggestWeek(weekKey) {
  const rows = [];
  const empty = () => freeDays(weekKey);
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
export const isStaple = (item) => S.staples.some((s) => itemKey(s) === itemKey(item));

export function setStaples(list) {
  S.staples = list;
  return persist(() => backend.upsert('settings', [{ key: 'staples', value: list }]));
}

// Singular form, so "Onion" and "Onions" (or "Tomato"/"Tomatoes") are one line.
const itemKey = (item) => norm(item).split(/\s+/).map((w) => w
  .replace(/ies$/, 'y').replace(/oes$/, 'o').replace(/(ch|sh|ss|x)es$/, '$1').replace(/([^s])s$/, '$1').replace(/(eau|eu)x$/, '$1'),
).join(' ');

// Ingredients of the week's meals, each scaled for the people it's planned
// for, added up and shown in `system` units. Leftover days buy nothing.
export function shoppingList(weekKey, system) {
  const map = new Map();
  const w = week(weekKey);
  w.days.forEach((id, i) => {
    const r = id && id !== OUT && recipe(id);
    if (!r) return;
    const factor = scaleFor(w.rows[i], r);
    for (const ing of r.ingredients) {
      if (!ing.item?.trim()) continue;
      const key = itemKey(ing.item);
      const e = map.get(key) || { key, item: ing.item.trim(), aisle: ing.aisle || 'O', qtys: [], recipes: [] };
      e.qtys.push({ qty: ing.qty, factor });
      if (!e.recipes.includes(r.name)) e.recipes.push(r.name);
      map.set(key, e);
    }
  });
  for (const x of shop(weekKey).extras) {
    const key = 'x:' + x.id;
    map.set(key, { key, item: x.item, aisle: x.aisle || 'O', qtys: [], recipes: [], extraId: x.id });
  }
  const items = [...map.values()].map((e) => ({ ...e, qty: sumQty(e.qtys, system), staple: !e.extraId && isStaple(e.item) }));
  items.sort((a, b) => a.item.localeCompare(b.item, 'en'));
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
    servings: S.household,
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
  if (data.servings) await backend.upsert('settings', [{ key: 'servings', value: data.servings }]);
  await reload();
}
