// Demo backend: same interface as GoogleBackend, data kept in this browser.
// Lets you try the app (or test it) before the Google setup is done.
import { buildSeed } from './seed.js';
import { SETTING_DEFAULTS, TABLES } from './schema.js';
import { addDays, today, uid } from './util.js';

const KEY = 'move.demo.v1';
const files = new Map(); // fileId -> Blob (session only)

export class DemoBackend {
  constructor() {
    this.kind = 'demo';
    this.db = JSON.parse(localStorage.getItem(KEY) || 'null');
  }

  async getUser() {
    return { email: 'demo@example.com', name: 'Demo user', picture: '' };
  }

  async plannerInfo(id) {
    return { id, ready: true };
  }

  async findPlanners() {
    return this.db ? [{ id: 'demo', name: 'Demo planner' }] : [];
  }

  forget() {
    localStorage.removeItem(KEY);
    this.db = null;
  }

  async createPlanner(seed, settings) {
    this.db = {
      tasks: seed.tasks,
      events: seed.events,
      budget: seed.budget,
      documents: [],
      emails: [],
      settings: { ...SETTING_DEFAULTS, ...settings, root_folder_id: 'demo-root', docs_folder_id: 'demo-docs' },
    };
    this.persist();
    return 'demo';
  }

  async open() {
    return 'Demo planner';
  }

  sheetUrl() {
    return '';
  }

  persist() {
    localStorage.setItem(KEY, JSON.stringify(this.db));
  }

  async loadAll() {
    const { settings, ...data } = structuredClone(this.db);
    return { data, settings };
  }

  async saveRows(table, rows) {
    if (table === 'settings') {
      rows.forEach((r) => (this.db.settings[r.key] = r.value));
    } else {
      const list = this.db[table];
      for (const r of rows) {
        const i = list.findIndex((x) => x.id === r.id);
        if (i >= 0) list[i] = { ...r };
        else list.push({ ...r });
      }
    }
    this.persist();
  }

  async deleteRows(table, keys) {
    this.db[table] = this.db[table].filter((r) => !keys.includes(r[TABLES[table].cols[0]]));
    this.persist();
  }

  async uploadFile(blob, name, mimeType) {
    const id = 'demo-' + uid();
    files.set(id, blob);
    return { id, name, mimeType: mimeType || blob.type, size: blob.size };
  }

  async getFileBlob(fileId) {
    const b = files.get(fileId) || sampleFile(fileId);
    if (!b) throw new Error('Demo files only live until you reload the page.');
    return b;
  }

  async trashFile(fileId) {
    files.delete(fileId);
  }

  fileUrl() {
    return '';
  }

  folderUrl() {
    return '';
  }

  async listAccess() {
    return [{ id: '1', emailAddress: 'demo@example.com', role: 'owner', displayName: 'Demo user' }];
  }

  async share() {
    throw new Error('Sharing is not available in the demo.');
  }

  async listSpreadsheets() {
    return [{ id: 'demo-sheet', name: 'Our moving plan (sample)', modifiedTime: new Date().toISOString() }];
  }

  async readSpreadsheet() {
    return SAMPLE_SHEET();
  }

  async mailSearch(q) {
    const terms = q.toLowerCase().replace(/label:\S+/g, '').split(/\s+/).filter(Boolean);
    const messages = DEMO_MAIL()
      .filter((m) => terms.every((t) => (m.subject + m.from + m.text).toLowerCase().includes(t.replace(/^has:attachment$/, ''))))
      .map(({ id, threadId, subject, from, date, text }) => ({ id, threadId, subject, from, date, snippet: text.slice(0, 120) }));
    return { messages };
  }

  async mailGet(id) {
    return DEMO_MAIL().find((m) => m.id === id);
  }

  async mailAttachment(messageId, att) {
    return sampleFile(att.attachmentId) || new Blob(['Demo attachment'], { type: 'text/plain' });
  }

  gmailUrl() {
    return '';
  }
}

export function demoSettings(moveDate) {
  return { ...SETTING_DEFAULTS, move_date: moveDate, from_city: 'Seattle', to_city: 'Lyon' };
}

export function demoSeed(moveDate) {
  const seed = buildSeed(moveDate, 'demo@example.com');
  // Show some progress so the dashboard and timeline look lived-in.
  const t = today();
  for (const task of seed.tasks) {
    if (task.end < t) task.status = 'done';
    else if (task.start <= t) task.status = 'doing';
  }
  seed.tasks.slice(0, 6).forEach((x, i) => (x.owner = i % 2 ? 'Partner' : 'Me'));
  return seed;
}

// A one-page PDF so the document viewer has something to show.
function samplePdf(title) {
  const text = title.replace(/[()\\]/g, '');
  const content = `BT /F1 20 Tf 72 720 Td (${text}) Tj ET BT /F1 12 Tf 72 690 Td (Sample document for the demo.) Tj ET`;
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offs = [];
  objs.forEach((o, i) => {
    offs.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([pdf], { type: 'application/pdf' });
}

function sampleFile(id) {
  if (id === 'sample-quote') return samplePdf('Moving quote - 40ft container');
  if (id === 'sample-lease') return samplePdf('Lease application checklist');
  return null;
}

const DEMO_MAIL = () => [
  {
    id: 'm1', threadId: 'm1', subject: 'Your moving quote: Seattle → Lyon', from: 'Atlas Global Movers <quotes@example.com>', to: 'demo@example.com',
    date: new Date(Date.now() - 2 * 86400000).toISOString(),
    text: 'Hello,\n\nThank you for the home survey. Please find attached our quote for a door-to-door move in a 40 ft container, including French customs clearance.\n\nTotal: 8,450 USD. Valid 30 days.\n\nBest regards,\nAtlas Global Movers',
    html: '', attachments: [{ filename: 'Quote-40ft.pdf', mimeType: 'application/pdf', size: 1200, attachmentId: 'sample-quote' }],
  },
  {
    id: 'm2', threadId: 'm2', subject: 'Consulat général : rendez-vous confirmé', from: 'Consulat de France <no-reply@example.org>', to: 'demo@example.com',
    date: new Date(Date.now() - 5 * 86400000).toISOString(),
    text: `Bonjour,\n\nVotre rendez-vous pour le certificat de changement de résidence est confirmé le ${addDays(today(), 12)} à 9h30.\n\nMerci d’apporter vos passeports et un justificatif de départ.`,
    html: '', attachments: [],
  },
  {
    id: 'm3', threadId: 'm3', subject: 'Dossier de location — pièces à fournir', from: 'Agence Bellecour <location@example.fr>', to: 'demo@example.com',
    date: new Date(Date.now() - 9 * 86400000).toISOString(),
    text: 'Bonjour,\n\nPour l’appartement rue Victor Hugo, merci de nous envoyer votre dossier complet (pièces listées en PJ).\n\nCordialement',
    html: '<p>Bonjour,</p><p>Pour l’appartement <b>rue Victor Hugo</b>, merci de nous envoyer votre dossier complet (pièces listées en PJ).</p><p>Cordialement</p>',
    attachments: [{ filename: 'Pieces-a-fournir.pdf', mimeType: 'application/pdf', size: 1100, attachmentId: 'sample-lease' }],
  },
];

// A small, made-up planning sheet in the shape people often use, so the
// import can be tried in the demo.
const SAMPLE_SHEET = () => {
  const d = (n) => addDays(today(), n);
  return {
    title: 'Our moving plan (sample)',
    tabs: [
      {
        title: 'Plan',
        values: [
          ['Our move: plan'],
          [],
          ['Due', 'Start', 'Workstream', 'Task', 'Owner', 'Status', 'Date type', 'Notes'],
          [d(-20), '', 'Jobs', 'Ask for a transfer to the French office', 'Alex', 'Done', 'Target', ''],
          [d(10), d(-5), 'Taxes', 'Meet a cross-border tax advisor', 'Both', 'In progress', 'Target', ''],
          [d(25), '', 'Schools', 'International school application due', 'Both', 'Not started', 'Fixed', 'Online form'],
          [d(40), d(20), 'Belongings', 'Quotes from 3 movers', '', 'To confirm', 'Target', ''],
          [d(60), '', 'House', 'List the house for sale', '', 'Not started', 'Tentative', ''],
          [d(75), '', 'Move', 'Family flies to France', 'Family', 'Not started', 'To set', ''],
          [d(90), d(80), 'First weeks', 'Carte Vitale and mutuelle', '', 'Not started', 'Target', ''],
        ],
      },
      {
        title: 'Key dates',
        values: [
          ['Flight date', d(75)],
          [],
          ['Date', 'What happens', 'Date type'],
          [d(25), 'School application deadline', 'Fixed'],
          [d(70), 'Movers pick up the boxes', 'Tentative'],
        ],
      },
    ],
  };
};
