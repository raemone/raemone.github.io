// The planner's data model. Each table is one tab of the Google Sheet; the
// first row holds these column names. Column A is the row id and must stay
// first; the other columns are matched by name, so they can be reordered and
// extra columns added in the sheet without breaking the app.
export const TABLES = {
  tasks: {
    sheet: 'Tasks',
    cols: ['id', 'title', 'description', 'phase', 'start', 'end', 'status', 'owner', 'depends_on', 'notes', 'updated_at', 'updated_by'],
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

// Phase colours use the validated categorical order (see css --p1..--p8,
// which also carry the dark-mode steps).
export const PHASES = [
  { name: 'Paperwork', color: 'var(--p1)' },
  { name: 'Moving & shipping', color: 'var(--p2)' },
  { name: 'Housing', color: 'var(--p3)' },
  { name: 'Money', color: 'var(--p4)' },
  { name: 'Health', color: 'var(--p5)' },
  { name: 'Family & school', color: 'var(--p6)' },
  { name: 'Car & transport', color: 'var(--p7)' },
  { name: 'Arrival', color: 'var(--p8)' },
];
// Phases you add yourselves share one neutral colour rather than new hues.
const EXTRA = ['var(--p-other)'];

export function phaseColor(name) {
  return PHASES.find((x) => x.name === name)?.color || EXTRA[0];
}

export function phaseOrder(names) {
  const known = PHASES.map((p) => p.name);
  const extra = [...new Set(names)].filter((n) => !known.includes(n)).sort();
  return [...known.filter((n) => names.includes(n)), ...extra];
}

export const STATUSES = [
  { id: 'todo', label: 'To do' },
  { id: 'doing', label: 'In progress' },
  { id: 'blocked', label: 'Blocked' },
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
};
