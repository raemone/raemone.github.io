// The planner's data model. Each table is one tab of the Google Sheet; the
// first row holds these column names. Column A is the row id and must stay
// first; the other columns are matched by name, so they can be reordered and
// extra columns added in the sheet without breaking the app.
export const TABLES = {
  tasks: {
    sheet: 'Tasks',
    cols: ['id', 'title', 'description', 'phase', 'start', 'end', 'date_type', 'status', 'owner', 'depends_on', 'notes', 'updated_at', 'updated_by'],
  },
  events: {
    sheet: 'Events',
    cols: ['id', 'title', 'date', 'start_time', 'end_time', 'location', 'description', 'task_id', 'updated_at', 'updated_by'],
  },
  budget: {
    sheet: 'Budget',
    cols: ['id', 'label', 'category', 'type', 'amount', 'currency', 'date', 'status', 'task_id', 'notes', 'updated_at', 'updated_by'],
  },
  documents: {
    sheet: 'Documents',
    cols: ['id', 'name', 'file_id', 'mime_type', 'size', 'category', 'task_id', 'source', 'notes', 'added_at', 'added_by'],
  },
  emails: {
    sheet: 'Emails',
    cols: ['id', 'message_id', 'thread_id', 'subject', 'from', 'date', 'snippet', 'body', 'task_id', 'mailbox', 'added_at', 'added_by'],
  },
  settings: {
    sheet: 'Settings',
    cols: ['key', 'value'],
  },
};

export const DATE_COLS = new Set(['start', 'end', 'date']);

// Default phases for the starter checklist. A planner imported from your own
// sheet uses its own phases (Settings → phase_order) instead.
export const PHASES = [
  { name: 'Paperwork' },
  { name: 'Moving & shipping' },
  { name: 'Housing' },
  { name: 'Money' },
  { name: 'Health' },
  { name: 'Family & school' },
  { name: 'Car & transport' },
  { name: 'Arrival' },
];

let customOrder = [];
export function setPhaseOrder(list) {
  customOrder = [...new Set(list.filter(Boolean))];
}
export const basePhases = () => (customOrder.length ? customOrder : PHASES.map((p) => p.name));

// Colours follow the phase, never its rank in a filtered view: the first
// eight phases of the planner's order get the validated categorical hues
// (css --p1..--p8, with dark-mode steps); any further phase shares a neutral.
export function phaseColor(name) {
  const i = basePhases().indexOf(name);
  return i >= 0 && i < 8 ? `var(--p${i + 1})` : 'var(--p-other)';
}

export function phaseOrder(names) {
  const known = basePhases();
  const extra = [...new Set(names)].filter((n) => !known.includes(n)).sort();
  return [...known.filter((n) => names.includes(n)), ...extra];
}

// Fixed dates (an exam, a tax deadline) never move when the plan shifts.
export const DATE_TYPES = ['Target', 'Fixed', 'Tentative', 'To set'];
export const isFixed = (t) => String(t?.date_type || '').trim().toLowerCase() === 'fixed';

export const STATUSES = [
  { id: 'todo', label: 'To do' },
  { id: 'confirm', label: 'To confirm' },
  { id: 'doing', label: 'In progress' },
  { id: 'blocked', label: 'Blocked / at risk' },
  { id: 'done', label: 'Done' },
];
export const statusLabel = (id) => STATUSES.find((s) => s.id === id)?.label || 'To do';

export const BUDGET_STATUSES = [
  { id: 'estimated', label: 'Estimate' },
  { id: 'committed', label: 'Committed' },
  { id: 'paid', label: 'Paid' },
];

export const DOC_CATEGORIES = ['Identity & civil status', 'Visa & residence', 'Moving & customs', 'Housing', 'Money & taxes', 'Health', 'School', 'Car', 'Pets', 'Other'];

export const SETTING_DEFAULTS = {
  move_date: '',
  from_city: '',
  to_city: '',
  start_budget: '30000',
  budget_currency: 'EUR',
  usd_to_eur: '0.86',
  display_currency: 'EUR',
  gmail_label: 'Move France',
  root_folder_id: '',
  docs_folder_id: '',
  phase_order: '',
  import_source: '',
  import_source_name: '',
};
