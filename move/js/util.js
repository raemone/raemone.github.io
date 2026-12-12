// Small shared helpers: escaping, dates, money, ids.

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

export const uid = () => Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 7);

// ---- Dates: always 'YYYY-MM-DD' strings, interpreted as local calendar days.
export function toISO(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseISO(s) {
  if (!s) return null;
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(s).trim());
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  const d = new Date(s);
  return isNaN(d) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

// Normalises anything date-like (ISO, Sheets serial number, "3/15/2027") to ISO.
export function normDate(v) {
  if (v === '' || v == null) return '';
  if (typeof v === 'number') {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  }
  const d = parseISO(v);
  return d ? toISO(d) : '';
}

export const today = () => toISO(new Date());

export function addDays(iso, n) {
  const d = parseISO(iso);
  if (!d) return iso;
  d.setDate(d.getDate() + n);
  return toISO(d);
}

// Days from a to b (b - a).
export function diffDays(a, b) {
  const A = parseISO(a), B = parseISO(b);
  if (!A || !B) return 0;
  return Math.round(
    (Date.UTC(B.getFullYear(), B.getMonth(), B.getDate()) - Date.UTC(A.getFullYear(), A.getMonth(), A.getDate())) / 86400000,
  );
}

export function fmtDate(iso, opts = { day: 'numeric', month: 'short' }) {
  const d = parseISO(iso);
  return d ? d.toLocaleDateString('en-GB', opts) : '';
}

export const fmtDateLong = (iso) => fmtDate(iso, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

export function fmtRange(a, b) {
  if (!a && !b) return '';
  if (!a || !b || a === b) return fmtDate(a || b);
  return `${fmtDate(a)} → ${fmtDate(b)}`;
}

export function relDays(iso) {
  const n = diffDays(today(), iso);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}

// ---- Money
export function fmtMoney(n, cur = 'EUR') {
  const v = Number(n) || 0;
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(v);
}

export function fmtShortMoney(n, cur = 'EUR') {
  const v = Number(n) || 0;
  const sym = cur === 'EUR' ? '€' : '$';
  const a = Math.abs(v);
  const s = a >= 10000 ? `${Math.round(a / 1000)}k` : a >= 1000 ? `${(a / 1000).toFixed(1).replace(/\.0$/, '')}k` : `${Math.round(a)}`;
  return `${v < 0 ? '−' : ''}${sym}${s}`;
}

// ---- Misc
export function fmtBytes(n) {
  const v = Number(n) || 0;
  if (v < 1024) return `${v} B`;
  if (v < 1048576) return `${Math.round(v / 1024)} KB`;
  return `${(v / 1048576).toFixed(1)} MB`;
}

export function debounce(fn, ms = 250) {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
}

export const splitList = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);

export function b64urlToBytes(s) {
  const b = atob(String(s).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}

// Runs fn over items with at most `limit` in flight.
export async function pmap(items, fn, limit = 6) {
  const out = new Array(items.length);
  let i = 0;
  const worker = async () => {
    while (i < items.length) {
      const k = i++;
      out[k] = await fn(items[k], k);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

export function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 1000);
}

export const firstName = (s) => String(s || '').split(/[\s@]/)[0];
