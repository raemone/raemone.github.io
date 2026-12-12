// Documents: uploaded to the shared Drive folder, listed from the sheet and
// shown inside the app (images, PDFs, Google Docs exported as PDF, text).
import { S, addDocument, removeDocument, saveRow } from '../store.js';
import { DOC_CATEGORIES } from '../schema.js';
import { esc, fmtBytes, fmtDate, download, firstName } from '../util.js';
import { ICONS, openModal, confirmDialog, formValues, options, toast, fileIcon, empty } from '../ui.js';
import { editTask } from '../editors.js';

const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/';
const f = { q: '', category: '' };

const taskOptions = () => [...S.data.tasks].sort((a, b) => (a.end || '').localeCompare(b.end || '')).map((t) => ({ id: t.id, label: t.title }));
const categories = () => [...new Set([...DOC_CATEGORIES, ...S.data.documents.map((d) => d.category).filter(Boolean)])];

export function render(el) {
  el.innerHTML = `
    <div class="toolbar">
      <h1>Documents</h1>
      <div class="toolbar-actions">
        ${S.backend.folderUrl(S.settings.docs_folder_id) ? `<a class="btn" target="_blank" rel="noopener" href="${esc(S.backend.folderUrl(S.settings.docs_folder_id))}">${ICONS.external}<span>Drive folder</span></a>` : ''}
        <button class="btn btn-primary" data-upload>${ICONS.upload}<span>Upload</span></button>
      </div>
    </div>
    <div class="filters">
      <label class="search">${ICONS.search}<input type="search" placeholder="Search documents" value="${esc(f.q)}" data-q></label>
      <select data-cat aria-label="Category">${options(categories(), f.category, { blank: 'All categories' })}</select>
    </div>
    <div data-grid></div>`;
  const grid = el.querySelector('[data-grid]');
  const draw = () => {
    const q = f.q.toLowerCase();
    const docs = S.data.documents
      .filter((d) => (!f.category || d.category === f.category) && (!q || `${d.name} ${d.notes} ${d.category}`.toLowerCase().includes(q)))
      .sort((a, b) => String(b.added_at).localeCompare(String(a.added_at)));
    grid.innerHTML = docs.length
      ? `<div class="doc-grid">${docs
          .map((d) => {
            const t = S.data.tasks.find((x) => x.id === d.task_id);
            return `<button class="doc" data-id="${esc(d.id)}">
              <span class="doc-ico">${fileIcon(d.mime_type)}</span>
              <span class="doc-name">${esc(d.name)}</span>
              <span class="doc-meta">${esc(d.category || 'Uncategorised')}${t ? ` · ${esc(t.title)}` : ''}</span>
              <span class="doc-meta">${esc(fmtDate(d.added_at))}${d.added_by ? ` · ${esc(firstName(d.added_by))}` : ''}${d.source === 'email' ? ' · from email' : ''}</span>
            </button>`;
          })
          .join('')}</div>`
      : empty(S.data.documents.length ? 'No document matches.' : 'No documents yet. Upload passports, contracts, quotes, certificates…', `<button class="btn btn-primary" data-upload2>${ICONS.upload}<span>Upload a document</span></button>`);
    grid.querySelector('[data-upload2]')?.addEventListener('click', () => uploadDialog());
  };
  draw();
  el.querySelector('[data-upload]').onclick = () => uploadDialog({ category: f.category });
  el.querySelector('[data-q]').oninput = (e) => {
    f.q = e.target.value;
    draw();
  };
  el.querySelector('[data-cat]').onchange = (e) => {
    f.category = e.target.value;
    draw();
  };
  grid.addEventListener('click', (e) => {
    const b = e.target.closest('[data-id]');
    if (b) openDoc(S.data.documents.find((d) => d.id === b.dataset.id));
  });
}

// ---- Upload
export function uploadDialog(defaults = {}) {
  const m = openModal({
    title: 'Upload documents',
    body: `
      <label class="drop" data-drop>
        ${ICONS.upload}
        <b>Choose files or take a photo</b>
        <small>PDFs, photos, scans, Office files…</small>
        <input type="file" multiple data-files>
      </label>
      <ul class="file-list" data-list></ul>
      <label class="field"><span>Category</span><select name="category">${options(categories(), defaults.category || '', { blank: 'Uncategorised' })}</select></label>
      <label class="field"><span>Related task</span><select name="task_id">${options(taskOptions(), defaults.task_id || '', { blank: 'None' })}</select></label>
      <label class="field"><span>Notes</span><input name="notes" placeholder="Optional"></label>`,
    footer: `<span class="spacer"></span><button type="button" class="btn" data-cancel>Cancel</button><button type="button" class="btn btn-primary" data-go disabled>Upload</button>`,
  });
  let files = [];
  const list = m.$('[data-list]');
  const setFiles = (fl) => {
    files = [...files, ...fl];
    list.innerHTML = files.map((x, i) => `<li data-i="${i}">${fileIcon(x.type)}<span>${esc(x.name)}</span><small>${fmtBytes(x.size)}</small></li>`).join('');
    m.$('[data-go]').disabled = !files.length;
  };
  m.$('[data-files]').onchange = (e) => setFiles(e.target.files);
  const drop = m.$('[data-drop]');
  drop.addEventListener('dragover', (e) => {
    e.preventDefault();
    drop.classList.add('over');
  });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('over');
    setFiles(e.dataTransfer.files);
  });
  m.$('[data-cancel]').onclick = () => m.close();
  m.$('[data-go]').onclick = async () => {
    const v = formValues(m.el.querySelector('.modal-body'));
    const btn = m.$('[data-go]');
    btn.disabled = true;
    let ok = 0;
    for (const [i, file] of files.entries()) {
      const li = list.querySelector(`[data-i="${i}"]`);
      li.classList.add('busy');
      try {
        await addDocument(file, { name: file.name, category: v.category, task_id: v.task_id, notes: v.notes });
        li.classList.replace('busy', 'ok');
        ok++;
      } catch (e) {
        li.classList.replace('busy', 'fail');
      }
    }
    if (ok) toast(`${ok} document${ok > 1 ? 's' : ''} uploaded.`);
    if (ok === files.length) m.close();
    else btn.disabled = false;
  };
}

// ---- Viewer
export async function openDoc(doc) {
  if (!doc) return;
  const task = S.data.tasks.find((t) => t.id === doc.task_id);
  const driveUrl = S.backend.fileUrl(doc.file_id);
  const m = openModal({
    title: doc.name,
    full: true,
    body: `
      <div class="viewer" data-viewer><div class="spinner" aria-label="Loading"></div></div>
      <details class="doc-details">
        <summary>Details</summary>
        <label class="field"><span>Name</span><input name="name" value="${esc(doc.name)}"></label>
        <div class="grid2">
          <label class="field"><span>Category</span><select name="category">${options(categories(), doc.category, { blank: 'Uncategorised' })}</select></label>
          <label class="field"><span>Related task</span><select name="task_id">${options(taskOptions(), doc.task_id, { blank: 'None' })}</select></label>
        </div>
        <label class="field"><span>Notes</span><input name="notes" value="${esc(doc.notes)}"></label>
        <p class="muted small">Added ${esc(fmtDate(doc.added_at, { day: 'numeric', month: 'long', year: 'numeric' }))}${doc.added_by ? ` by ${esc(doc.added_by)}` : ''} · ${esc(fmtBytes(doc.size))}</p>
        <button type="button" class="btn btn-sm" data-save-meta>Save details</button>
      </details>`,
    footer: `
      <button type="button" class="btn btn-danger-ghost" data-del>${ICONS.trash}<span>Delete</span></button>
      ${task ? `<button type="button" class="btn btn-ghost" data-task>${ICONS.tasks}<span>Task</span></button>` : ''}
      <span class="spacer"></span>
      ${driveUrl ? `<a class="btn" href="${esc(driveUrl)}" target="_blank" rel="noopener">${ICONS.external}<span>Drive</span></a>` : ''}
      <button type="button" class="btn" data-dl>${ICONS.download}<span>Download</span></button>`,
    onClose: () => urls.forEach((u) => URL.revokeObjectURL(u)),
  });
  const urls = [];
  let blob = null;
  const viewer = m.$('[data-viewer]');

  m.$('[data-save-meta]').onclick = () => {
    const v = formValues(m.$('.doc-details'));
    saveRow('documents', { ...doc, ...v, name: v.name || doc.name }).then(() => toast('Saved.')).catch(() => {});
  };
  m.$('[data-del]').onclick = async () => {
    const own = !doc.added_by || doc.added_by === S.user?.email;
    if (await confirmDialog(`Delete “${doc.name}”? ${own ? 'The file also goes to the Drive trash.' : 'It is removed from the app; the file stays in Drive because someone else added it.'}`, { ok: 'Delete', danger: true })) {
      m.close();
      removeDocument(doc, { trash: own }).catch(() => {});
    }
  };
  m.$('[data-task]')?.addEventListener('click', () => {
    m.close();
    editTask(task);
  });
  m.$('[data-dl]').onclick = async () => {
    try {
      blob = blob || (await S.backend.getFileBlob(doc.file_id, doc.mime_type));
      download(blob, doc.mime_type.startsWith('application/vnd.google-apps.') ? `${doc.name}.pdf` : doc.name);
    } catch (e) {
      toast(e.message, { error: true });
    }
  };

  try {
    blob = await S.backend.getFileBlob(doc.file_id, doc.mime_type);
    await renderBlob(viewer, blob, doc, urls);
  } catch (e) {
    viewer.innerHTML = `<div class="empty"><p>${esc(e.message || 'Could not open this file.')}</p>${driveUrl ? `<a class="btn" href="${esc(driveUrl)}" target="_blank" rel="noopener">Open in Google Drive</a>` : ''}</div>`;
  }
}

export async function renderBlob(viewer, blob, { name = '', mime_type = '' } = {}, urls = []) {
  const type = blob.type || mime_type;
  const isPdf = type === 'application/pdf' || mime_type.startsWith('application/vnd.google-apps.') || /\.pdf$/i.test(name);
  if (type.startsWith('image/') && type !== 'image/svg+xml' && !/hei[cf]/.test(type)) {
    const u = URL.createObjectURL(blob);
    urls.push(u);
    viewer.innerHTML = `<img src="${u}" alt="${esc(name)}" class="viewer-img">`;
  } else if (isPdf) {
    await renderPdf(viewer, blob);
  } else if (type.startsWith('text/') || /\.(txt|csv|md|json)$/i.test(name)) {
    const pre = document.createElement('pre');
    pre.className = 'viewer-text';
    pre.textContent = (await blob.text()).slice(0, 200000);
    viewer.replaceChildren(pre);
  } else {
    viewer.innerHTML = `<div class="empty">${fileIcon(type)}<p>This file type can’t be previewed in the app. Download it or open it in Google Drive.</p></div>`;
  }
}

let pdfjsPromise = null;
function loadPdfJs() {
  pdfjsPromise ||= import(`${PDFJS}pdf.min.mjs`).then((lib) => {
    lib.GlobalWorkerOptions.workerSrc = `${PDFJS}pdf.worker.min.mjs`;
    return lib;
  });
  return pdfjsPromise;
}

async function renderPdf(viewer, blob) {
  const lib = await loadPdfJs();
  const pdf = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false }).promise;
  viewer.innerHTML = `<div class="pdf-pages"></div><p class="muted small center">${pdf.numPages} page${pdf.numPages > 1 ? 's' : ''}</p>`;
  const host = viewer.querySelector('.pdf-pages');
  const width = Math.min(viewer.clientWidth || 800, 1000) - 8;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  for (let i = 1; i <= Math.min(pdf.numPages, 60); i++) {
    const page = await pdf.getPage(i);
    const base = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: (width / base.width) * dpr });
    const canvas = document.createElement('canvas');
    canvas.width = vp.width;
    canvas.height = vp.height;
    canvas.style.width = `${vp.width / dpr}px`;
    host.appendChild(canvas);
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp, canvas }).promise;
  }
}
