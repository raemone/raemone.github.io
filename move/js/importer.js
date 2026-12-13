// Imports an existing planning spreadsheet (yours, in your own Google Drive)
// into the planner. Nothing about the sheet is hard-coded: the header row is
// found by its column names, in English or French, and every other tab that
// lists dated items can become calendar events.
import { TABLES } from './schema.js';
import { S } from './store.js';
import { esc, normDate, uid, fmtDateLong } from './util.js';
import { options, errorBox } from './ui.js';

const SYN = {
  title: ['task', 'tasks', 'tâche', 'tache', 'title', 'titre', 'what happens', 'what', 'action', 'item', 'to do', 'todo', 'à faire', 'a faire'],
  end: ['due', 'due date', 'deadline', 'échéance', 'echeance', 'end', 'end date', 'fin', 'date', 'by', 'when', 'quand'],
  start: ['start', 'start date', 'début', 'debut', 'from', 'begin'],
  phase: ['workstream', 'phase', 'category', 'catégorie', 'categorie', 'area', 'stream', 'domaine', 'thème', 'theme', 'topic', 'section'],
  owner: ['owner', 'who', 'responsable', 'qui', 'assignee', 'assigned to', 'lead'],
  status: ['status', 'statut', 'état', 'etat', 'state', 'progress'],
  notes: ['notes', 'note', 'comments', 'comment', 'commentaires', 'commentaire', 'remarks', 'remarques'],
  description: ['description', 'details', 'détails', 'detail'],
  date_type: ['date type', 'type de date', 'type'],
};
const FIELD_LABEL = { title: 'title', end: 'due date', start: 'start', phase: 'phase', owner: 'who', status: 'status', notes: 'notes', description: 'description', date_type: 'date type' };

const norm = (v) => String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const fieldOf = (h) => Object.keys(SYN).find((k) => SYN[k].includes(norm(h).replace(/[:*]$/, ''))) || null;
const blank = (row) => !row || row.every((c) => String(c ?? '').trim() === '');

export function mapStatus(v) {
  const s = norm(v);
  if (!s) return 'todo';
  if (/not started|pas commencé|pas commence|^à faire|^a faire|^to ?do|^todo|^open|^new/.test(s)) return 'todo';
  if (/^(done|fait|faite|terminé|termine|complete|completed|closed|ok|yes|oui|✓|✔)/.test(s)) return 'done';
  if (/block|bloqu|stuck|waiting on|at risk|risk|à risque|a risque/.test(s)) return 'blocked';
  if (/confirm|to check|à vérifier|a verifier|tbc|to be confirmed/.test(s)) return 'confirm';
  if (/progress|en cours|ongoing|started|doing|wip/.test(s)) return 'doing';
  return 'todo';
}

// Finds every table in a tab: a header row with a title column and a date
// column, followed by rows until the first blank one.
function tablesIn(tab) {
  const out = [];
  const v = tab.values;
  for (let r = 0; r < v.length; r++) {
    const row = v[r] || [];
    const map = {};
    row.forEach((h, c) => {
      const f = fieldOf(h);
      if (f && map[f] === undefined) map[f] = c;
    });
    if (map.title === undefined || (map.end === undefined && map.start === undefined)) continue;
    const rows = [];
    let k = r + 1;
    for (; k < v.length && !blank(v[k]); k++) {
      const cells = v[k];
      const o = {};
      for (const [f, c] of Object.entries(map)) o[f] = cells[c] ?? '';
      o.title = String(o.title || '').trim();
      o.end = normDate(o.end);
      o.start = normDate(o.start);
      if (o.title && (o.end || o.start)) rows.push(o);
    }
    if (rows.length) out.push({ tab: tab.title, header: row.map(String), map, rows });
    r = k;
  }
  return out;
}

// A labelled date such as "Flight date | 2027-06-07".
function findMoveDate(sheet, tasks) {
  const label = /(flight|flies|fly|move|moving|départ|depart|déménagement|demenagement|vol)\b.*date|date.*\b(flight|move|départ|depart|vol)\b/i;
  for (const tab of sheet.tabs) {
    for (const row of tab.values) {
      for (let c = 0; c < (row || []).length - 1; c++) {
        if (typeof row[c] === 'string' && label.test(row[c])) {
          const d = normDate(row[c + 1]);
          if (d) return { date: d, from: `“${row[c].trim()}” in ${tab.title}` };
        }
      }
    }
  }
  const t = tasks.find((x) => /\b(flies|fly|flight|move day|jour du départ|vol)\b/i.test(x.title));
  return t ? { date: t.end || t.start, from: `task “${t.title}”` } : null;
}

// The app's own tabs (when the planner and the plan share one spreadsheet).
const isAppTab = (tab) => Object.values(TABLES).some((t) => t.sheet === tab.title) && ['id', 'key'].includes(String(tab.values[0]?.[0] ?? '').trim());

export function analyse(sheet) {
  const tables = sheet.tabs.filter((t) => !isAppTab(t)).flatMap(tablesIn);
  // The task list: the biggest table, preferring ones with phase/owner/status.
  const score = (t) => t.rows.length + (t.map.phase !== undefined) * 50 + (t.map.status !== undefined) * 20 + (t.map.owner !== undefined) * 10;
  const ranked = [...tables].sort((a, b) => score(b) - score(a));
  return { tables: ranked, main: ranked[0] || null };
}

export function buildImport(sheet, main, eventTables, who) {
  const now = new Date().toISOString();
  const tasks = main.rows.map((r) => ({
    id: uid(),
    title: r.title,
    description: String(r.description || ''),
    phase: String(r.phase || '').trim() || 'Other',
    start: r.start || r.end,
    end: r.end || r.start,
    date_type: String(r.date_type || '').trim(),
    status: mapStatus(r.status),
    owner: String(r.owner || '').trim(),
    depends_on: '',
    notes: String(r.notes || ''),
    updated_at: now,
    updated_by: who,
  }));
  const same = (a, b) => {
    const x = norm(a).slice(0, 22);
    const y = norm(b).slice(0, 22);
    return x === y || norm(a).startsWith(y) || norm(b).startsWith(x);
  };
  const events = eventTables.flatMap((t) =>
    t.rows
      .filter((r) => !tasks.some((k) => (k.end === (r.end || r.start) || k.start === (r.end || r.start)) && same(k.title, r.title)))
      .map((r) => ({
        id: uid(),
        title: r.title,
        date: r.end || r.start,
        start_time: '',
        end_time: '',
        location: '',
        description: [r.date_type && `${r.date_type} date`, r.notes].filter(Boolean).join(' · '),
        task_id: '',
        updated_at: now,
        updated_by: who,
      })),
  );
  const phases = [...new Set(tasks.map((t) => t.phase))];
  return { tasks, events, phases, move: findMoveDate(sheet, tasks) };
}

// ---- Picker UI, used when creating the planner and from Settings.
// Returns { result() } giving the import, or null if nothing is selected.
export function mountImportPicker(host, { onMoveDate, include } = {}) {
  let sheet = null;
  let state = null;
  host.innerHTML = '<div class="spinner"></div>';

  const draw = () => {
    if (!sheet) return;
    const { tables } = state;
    if (!tables.length) {
      host.querySelector('[data-preview]').innerHTML = `<p class="error small">No task list found in “${esc(sheet.title)}”. The app looks for a header row with a task column (Task, Tâche, What…) and a date column (Due, Date, Échéance…).</p>`;
      return;
    }
    const main = tables[state.mainIdx];
    const others = tables.filter((t) => t !== main);
    const built = buildImport(sheet, main, others.filter((_, i) => state.events[i] !== false), S.user?.email || '');
    state.built = built;
    const counts = {};
    built.tasks.forEach((t) => (counts[t.status] = (counts[t.status] || 0) + 1));
    const label = { done: 'done', doing: 'in progress', confirm: 'to confirm', blocked: 'blocked', todo: 'not started' };
    const mapped = Object.entries(main.map)
      .map(([f, c]) => `<span class="tag">${esc(main.header[c])} → ${esc(FIELD_LABEL[f])}</span>`)
      .join(' ');
    host.querySelector('[data-preview]').innerHTML = `
      <div class="import-box">
        ${
          tables.length > 1
            ? `<label class="field"><span>Task list</span><select data-main>${options(
                tables.map((t, i) => ({ id: i, label: `${t.tab}: ${t.rows.length} rows` })),
                state.mainIdx,
              )}</select></label>`
            : ''
        }
        <p><b>${built.tasks.length} tasks</b> from <b>${esc(main.tab)}</b> in ${built.phases.length} phases:
          ${Object.entries(counts).map(([k, n]) => `${n} ${label[k]}`).join(', ')}.</p>
        <p class="small muted">Columns: ${mapped}</p>
        ${others
          .map(
            (t, i) => `<label class="check small"><input type="checkbox" data-ev="${i}" ${state.events[i] !== false ? 'checked' : ''}>
              Add the ${t.rows.length} dated rows of <b>${esc(t.tab)}</b> to the calendar (rows that repeat a task are skipped)</label>`,
          )
          .join('<br>')}
        ${built.move && onMoveDate ? `<p class="small">Move day set to <b>${esc(fmtDateLong(built.move.date))}</b> (from ${esc(built.move.from)}).</p>` : ''}
        <p class="small muted">${
          include && sheet.id === include.id
            ? `The “${esc(main.tab)}” tab is only read, never changed. The planner’s Tasks tab gets a copy, which you then edit in the app.`
            : 'Your sheet is only read, never changed. The planner gets its own copy, which you then edit in the app.'
        }</p>
      </div>`;
    host.querySelector('[data-main]')?.addEventListener('change', (e) => {
      state.mainIdx = Number(e.target.value);
      state.events = {};
      draw();
    });
    host.querySelectorAll('[data-ev]').forEach((cb) => (cb.onchange = () => {
      state.events[cb.dataset.ev] = cb.checked;
      draw();
    }));
    if (built.move) onMoveDate?.(built.move.date);
  };

  const load = async (id) => {
    host.querySelector('[data-preview]').innerHTML = '<div class="spinner"></div>';
    try {
      sheet = await S.backend.readSpreadsheet(id);
      sheet.id = id;
      const a = analyse(sheet);
      state = { tables: a.tables, mainIdx: 0, events: {} };
      draw();
    } catch (e) {
      sheet = null;
      const box = host.querySelector('[data-preview]');
      box.innerHTML = errorBox(e) + '<button type="button" class="btn btn-sm" data-retry>Try again</button>';
      box.querySelector('[data-retry]').onclick = () => load(id);
    }
  };

  const list = () =>
    S.backend
    .listSpreadsheets()
    .then((files) => {
      // `include`: a spreadsheet to offer first (the planner's own file, when
      // its plan lives in another tab of it).
      if (include) files = [{ id: include.id, name: `${include.title || 'This spreadsheet'} (this file)` }, ...files.filter((f) => f.id !== include.id)];
      if (!files.length) {
        host.innerHTML = '<p class="muted small">No spreadsheets found in your Drive.</p>';
        return;
      }
      const guess = (include && files[0]) || files.find((f) => /plan|retro|move|france|déménag|demenag|checklist/i.test(f.name)) || files[0];
      host.innerHTML = `
        <label class="field"><span>Your planning sheet</span><select data-sheet>${options(files.map((f) => ({ id: f.id, label: f.name })), guess.id)}</select></label>
        <div data-preview></div>`;
      host.querySelector('[data-sheet]').onchange = (e) => load(e.target.value);
      load(guess.id);
    })
    .catch((e) => {
      host.innerHTML = errorBox(e) + '<button type="button" class="btn btn-sm" data-retry>Try again</button>';
      host.querySelector('[data-retry]').onclick = () => {
        host.innerHTML = '<div class="spinner"></div>';
        list();
      };
    });
  list();

  return {
    result: () => (state?.built && state.built.tasks.length ? { ...state.built, sourceId: sheet.id, sourceName: sheet.title } : null),
  };
}
