// App state and every change to the data. Changes apply locally first so the
// app feels instant, then are written to the backend one at a time.
import { SETTING_DEFAULTS, TABLES, isFixed, setPhaseOrder } from './schema.js';
import { addDays, diffDays, splitList, uid } from './util.js';

export const S = {
  backend: null,
  user: null,
  data: { tasks: [], events: [], budget: [], documents: [], emails: [] },
  settings: { ...SETTING_DEFAULTS },
  loadedAt: 0,
  pending: 0,
  error: null,
};

const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);
export const emit = () => listeners.forEach((fn) => fn());

let queue = Promise.resolve();
let onError = (e) => console.error(e);
export const setErrorHandler = (fn) => (onError = fn);

// Runs a backend write after the ones before it. A failed write reloads the
// data so the screen never shows something that was not saved.
function write(fn) {
  S.pending++;
  emit();
  const p = queue.then(fn);
  queue = p.catch(() => {}).finally(() => {
    S.pending--;
    emit();
  });
  return p.catch(async (e) => {
    onError(e);
    // Already reported to the person; callers may still await and react.
    if (e && typeof e === 'object') e.handled = true;
    try {
      await reload();
    } catch {}
    throw e;
  });
}

export async function reload() {
  const { data, settings } = await S.backend.loadAll();
  S.data = { tasks: [], events: [], budget: [], documents: [], emails: [], ...data };
  S.settings = { ...SETTING_DEFAULTS, ...settings };
  setPhaseOrder(splitList(S.settings.phase_order));
  S.loadedAt = Date.now();
  emit();
}

const stamp = (row) => ({ ...row, updated_at: new Date().toISOString(), updated_by: S.user?.email || '' });

function upsertLocal(table, rows) {
  const list = S.data[table];
  for (const r of rows) {
    const i = list.findIndex((x) => x.id === r.id);
    if (i >= 0) list[i] = r;
    else list.push(r);
  }
}

export function saveRows(table, rows) {
  const stamped = rows.map((r) => (TABLES[table].cols.includes('updated_at') ? stamp(r) : r));
  upsertLocal(table, stamped);
  emit();
  return write(() => S.backend.saveRows(table, stamped));
}

export const saveRow = (table, row) => saveRows(table, [row]);

export function deleteRow(table, id) {
  S.data[table] = S.data[table].filter((r) => r.id !== id);
  emit();
  return write(() => S.backend.deleteRows(table, [id]));
}

export function newId() {
  return uid();
}

// ---- Tasks

// Every task that (directly or indirectly) depends on `id`.
export function downstream(id) {
  const out = new Set();
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop();
    for (const t of S.data.tasks) {
      if (!out.has(t.id) && splitList(t.depends_on).includes(cur)) {
        out.add(t.id);
        stack.push(t.id);
      }
    }
  }
  out.delete(id);
  return [...out].map((x) => S.data.tasks.find((t) => t.id === x));
}

// Saves a task. If its end date moved and other tasks wait on it, offers to
// shift those by the same number of days (the "waterfall"). Tasks with a
// Fixed date stay where they are.
export async function saveTask(task, { confirmCascade } = {}) {
  const before = S.data.tasks.find((t) => t.id === task.id);
  const rows = [task];
  if (before && before.end && task.end && before.end !== task.end) {
    const delta = diffDays(before.end, task.end);
    const all = downstream(task.id);
    const deps = all.filter((d) => !isFixed(d));
    if (deps.length && confirmCascade && (await confirmCascade(deps, delta, all.length - deps.length))) {
      for (const d of deps) rows.push({ ...d, start: addDays(d.start, delta), end: addDays(d.end, delta) });
    }
  }
  return saveRows('tasks', rows);
}

export function deleteTask(id) {
  // Unlink it from anything that pointed to it.
  const touched = S.data.tasks
    .filter((t) => splitList(t.depends_on).includes(id))
    .map((t) => ({ ...t, depends_on: splitList(t.depends_on).filter((x) => x !== id).join(',') }));
  if (touched.length) saveRows('tasks', touched);
  return deleteRow('tasks', id);
}

export function shiftAllTasks(delta) {
  const rows = S.data.tasks.filter((t) => !isFixed(t)).map((t) => ({ ...t, start: t.start && addDays(t.start, delta), end: t.end && addDays(t.end, delta) }));
  const events = S.data.events.map((e) => ({ ...e, date: e.date && addDays(e.date, delta) }));
  saveRows('events', events);
  return saveRows('tasks', rows);
}

// ---- Settings
export function saveSettings(obj) {
  Object.assign(S.settings, obj);
  if ('phase_order' in obj) setPhaseOrder(splitList(obj.phase_order));
  emit();
  const rows = Object.entries(obj).map(([key, value]) => ({ key, value: String(value ?? '') }));
  return write(() => S.backend.saveRows('settings', rows));
}

// ---- Money
export function toDisplay(amount, currency) {
  const v = Number(amount) || 0;
  const rate = Number(S.settings.usd_to_eur) || 1;
  const disp = S.settings.display_currency || 'EUR';
  if (currency === disp) return v;
  if (currency === 'USD' && disp === 'EUR') return v * rate;
  if (currency === 'EUR' && disp === 'USD') return v / rate;
  return v;
}

// ---- Documents
export async function addDocument(blob, { name, category = '', task_id = '', source = 'upload', notes = '' }) {
  const mime = blob.type || 'application/octet-stream';
  const f = await write(() => S.backend.uploadFile(blob, name, mime, S.settings.docs_folder_id));
  const rec = {
    id: uid(),
    name: f.name || name,
    file_id: f.id,
    mime_type: f.mimeType || mime,
    size: Number(f.size) || blob.size,
    category,
    task_id,
    source,
    notes,
    added_at: new Date().toISOString(),
    added_by: S.user?.email || '',
  };
  await saveRow('documents', rec);
  return rec;
}

export async function removeDocument(doc, { trash = true } = {}) {
  await deleteRow('documents', doc.id);
  if (trash && doc.file_id) await write(() => S.backend.trashFile(doc.file_id));
}

export const taskById = (id) => S.data.tasks.find((t) => t.id === id);
