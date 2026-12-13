// Ingredient quantities: reads what people type ("200 g", "1 1/2 cups", "½",
// "2 cans", and French ones like "50 cl", "2 boîtes", "1 c. à s."), scales it
// for the number of people and shows it in metric or US units. Anything it
// can't read is shown exactly as typed and never scaled.

const MASS = { g: 1, kg: 1000, oz: 28.3495, lb: 453.592 };
const VOL = { ml: 1, cl: 10, dl: 100, l: 1000, tsp: 4.929, tbsp: 14.787, cup: 236.588, floz: 29.574, pt: 473.176, qt: 946.353 };
const SPOONS = new Set(['tsp', 'tbsp']);
// Counted units, always shown in English: [one, several].
const COUNT = {
  can: ['can', 'cans'], jar: ['jar', 'jars'], slice: ['slice', 'slices'], clove: ['clove', 'cloves'],
  bunch: ['bunch', 'bunches'], pack: ['pack', 'packs'], pinch: ['pinch', 'pinches'], sprig: ['sprig', 'sprigs'],
  bottle: ['bottle', 'bottles'], sheet: ['sheet', 'sheets'], ball: ['ball', 'balls'], head: ['head', 'heads'], bag: ['bag', 'bags'],
};

const ALIASES = [
  [/^(g|gr|grs|grammes?|grams?)$/, 'g'],
  [/^(kg|kgs|kilos?|kilogrammes?|kilograms?)$/, 'kg'],
  [/^(oz|ounces?)$/, 'oz'],
  [/^(lbs?|pounds?)$/, 'lb'],
  [/^(ml|millilitres?|milliliters?)$/, 'ml'],
  [/^(cl|centilitres?|centiliters?)$/, 'cl'],
  [/^(dl|décilitres?|decilitres?|deciliters?)$/, 'dl'],
  [/^(l|litres?|liters?)$/, 'l'],
  [/^(tsp|teaspoons?|c\.? ?à ?c|cac|càc|cc)$/, 'tsp'],
  [/^(tbsp|tbs|tablespoons?|c\.? ?à ?s|cas|càs|cs)$/, 'tbsp'],
  [/^(cups?|tasses?)$/, 'cup'],
  [/^(fl\.? ?oz|fluid ounces?)$/, 'floz'],
  [/^(pints?|pt)$/, 'pt'],
  [/^(quarts?|qt)$/, 'qt'],
  [/^(cans?|tins?|boîtes?|boites?)$/, 'can'],
  [/^(jars?|pots?|bocal|bocaux)$/, 'jar'],
  [/^(slices?|tranches?)$/, 'slice'],
  [/^(cloves?|gousses?)$/, 'clove'],
  [/^(bunch|bunches|bottes?)$/, 'bunch'],
  [/^(packs?|packets?|packages?|sachets?|paquets?)$/, 'pack'],
  [/^(pinch|pinches|pincées?)$/, 'pinch'],
  [/^(sprigs?|brins?)$/, 'sprig'],
  [/^(bottles?|bouteilles?)$/, 'bottle'],
  [/^(sheets?)$/, 'sheet'],
  [/^(balls?|boules?)$/, 'ball'],
  [/^(heads?)$/, 'head'],
  [/^(bags?)$/, 'bag'],
];

const unitOf = (s) => {
  const t = s.toLowerCase().trim().replace(/\.$/, '');
  return ALIASES.find(([re]) => re.test(t))?.[1] || null;
};

const UNICODE = { '¼': 1 / 4, '½': 1 / 2, '¾': 3 / 4, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8 };

// Leading number: "2", "1.5", "1,5", "1/2", "1 1/2", "½", "1½", "1 ½".
function parseNumber(s) {
  let m = s.match(/^(\d+)\s+(\d+)\/(\d+)/);
  if (m && Number(m[3])) return [Number(m[1]) + m[2] / m[3], s.slice(m[0].length)];
  m = s.match(/^(\d+)\/(\d+)/);
  if (m && Number(m[2])) return [m[1] / m[2], s.slice(m[0].length)];
  m = s.match(/^(\d+(?:[.,]\d+)?)?\s*([¼½¾⅓⅔⅛⅜⅝⅞])?/);
  if (m && (m[1] || m[2])) return [(m[1] ? Number(m[1].replace(',', '.')) : 0) + (m[2] ? UNICODE[m[2]] : 0), s.slice(m[0].length)];
  return [null, s];
}

// "200 g" -> { n: 200, unit: 'g' }; "3" -> { n: 3, unit: '' };
// "a handful" -> { text: 'a handful' }; "" -> null.
export function parseQty(text) {
  const t = String(text ?? '').trim();
  if (!t) return null;
  const [n, rest] = parseNumber(t);
  if (n == null) return { text: t };
  const r = rest.trim();
  if (!r) return { n, unit: '' };
  const unit = unitOf(r);
  return unit ? { n, unit } : { text: t };
}

// A pasted line ("200 g de lardons", "2 c. à s. huile", "1 cup rice") split
// into its quantity and the ingredient.
export function splitIngredient(line) {
  const t = line.trim();
  const [n, rest] = parseNumber(t);
  if (n == null) return { qty: '', item: t };
  const num = t.slice(0, t.length - rest.length).trim();
  const words = rest.trim().split(/\s+/);
  const clean = (s) => s.replace(/^(of\s+|de\s+|d['’]\s*)/i, '').trim();
  for (let k = Math.min(3, words.length - 1); k >= 1; k--) {
    const u = words.slice(0, k).join(' ');
    if (unitOf(u)) return { qty: `${num} ${u}`, item: clean(words.slice(k).join(' ')) };
  }
  return { qty: num, item: clean(words.join(' ')) };
}

// ---------- showing numbers
const FRACTIONS = [[0, ''], [1 / 4, '¼'], [1 / 3, '⅓'], [1 / 2, '½'], [2 / 3, '⅔'], [3 / 4, '¾'], [1, '']];

export function frac(v) {
  let whole = Math.floor(v);
  const rest = v - whole;
  let [best, sym] = FRACTIONS[0];
  for (const [f, s] of FRACTIONS) if (Math.abs(rest - f) < Math.abs(rest - best)) [best, sym] = [f, s];
  if (best === 1) whole += 1;
  if (!whole && !sym) return v > 0 ? '¼' : '0';
  return whole && sym ? `${whole} ${sym}` : sym || String(whole);
}

const dec = (v, step) => (Math.round(v / step) * step).toFixed(2).replace(/\.?0+$/, '');
const round = (v, step) => Math.round(v / step) * step;
const plural = (v, one, many) => (v > 1 ? many : one);

function showMass(g, system) {
  if (system === 'us') {
    const oz = g / MASS.oz;
    const v = oz < 4 ? round(oz, 0.5) || 0.5 : Math.round(oz);
    if (v < 16) return `${frac(v)} oz`;
    const lb = round(g / MASS.lb, 0.25);
    return `${frac(lb)} lb`;
  }
  if (g < 1000) return `${g < 100 ? Math.max(1, Math.round(g)) : round(g, 5)} g`;
  return `${dec(g / 1000, 0.05)} kg`;
}

function showSpoons(ml) {
  if (ml < VOL.tbsp * 0.9) return `${frac(round(ml / VOL.tsp, 0.25) || 0.25)} tsp`;
  return `${frac(round(ml / VOL.tbsp, 0.5))} tbsp`;
}

function showVolume(ml, system, spoonsOnly) {
  if (system === 'us') {
    const cups = ml / VOL.cup;
    if (cups < 0.25) return showSpoons(ml);
    if (cups < 4) { const s = frac(cups); return `${s} ${plural(cups, 'cup', 'cups')}`; }
    const qt = round(ml / VOL.qt, 0.25);
    return `${frac(qt)} qt`;
  }
  if (spoonsOnly && ml < 60) return showSpoons(ml);
  if (ml < 1000) return `${ml < 100 ? round(ml, 5) || 5 : round(ml, 10)} ml`;
  return `${dec(ml / 1000, 0.05)} l`;
}

// Counted things: half an onion is fine, a third of an egg is not.
const roundCount = (n) => (n >= 5 ? Math.round(n) : Math.max(0.5, Math.round(n * 2) / 2));

function showCount(n, unit) {
  const v = roundCount(n);
  const c = COUNT[unit];
  return c ? `${frac(v)} ${plural(v, c[0], c[1])}` : frac(v);
}

function show(n, unit, system, spoonsOnly = SPOONS.has(unit)) {
  if (unit in MASS) return showMass(n * MASS[unit], system);
  if (unit in VOL) return showVolume(n * VOL[unit], system, spoonsOnly);
  return showCount(n, unit);
}

// One quantity, scaled and in the chosen units.
export function showQty(text, { factor = 1, system = getUnits() } = {}) {
  const q = parseQty(text);
  if (!q) return '';
  if (q.text) return q.text;
  return show(q.n * factor, q.unit, system);
}

// Several quantities of the same ingredient added up for the shopping list:
// weights together, volumes together, counts by unit; the rest listed as typed.
export function sumQty(entries, system = getUnits()) {
  let mass = 0;
  let vol = 0;
  let spoonsOnly = true;
  const counts = new Map();
  const loose = [];
  for (const { qty, factor = 1 } of entries) {
    const q = parseQty(qty);
    if (!q) continue;
    if (q.text) { if (!loose.includes(q.text)) loose.push(q.text); continue; }
    const n = q.n * factor;
    if (q.unit in MASS) mass += n * MASS[q.unit];
    else if (q.unit in VOL) { vol += n * VOL[q.unit]; if (!SPOONS.has(q.unit)) spoonsOnly = false; }
    else counts.set(q.unit, (counts.get(q.unit) || 0) + n);
  }
  const out = [];
  if (counts.has('')) out.push(showCount(counts.get(''), ''));
  for (const [u, n] of counts) if (u) out.push(showCount(n, u));
  if (mass) out.push(showMass(mass, 'us' === system ? 'us' : 'metric'));
  if (vol) out.push(showVolume(vol, system, spoonsOnly));
  return [...out, ...loose].join(' + ');
}

// ---------- the person's choice, kept on this device
const KEY = 'meals-units';
export const getUnits = () => {
  try { const v = localStorage.getItem(KEY); if (v === 'us' || v === 'metric') return v; } catch {}
  return navigator.language === 'en-US' ? 'us' : 'metric';
};
export const setUnits = (v) => { try { localStorage.setItem(KEY, v); } catch {} };
