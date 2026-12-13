// Modals, toasts, confirm dialogs and icons.
import { esc } from './util.js';

const P = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICONS = {
  home: P('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>'),
  tasks: P('<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17"/>'),
  calendar: P('<rect x="3" y="4.5" width="18" height="16.5" rx="2"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>'),
  timeline: P('<path d="M4 5h8M7 10h9M10 15h10M4 20h6"/>'),
  budget: P('<path d="M4 20V10M9.5 20V4M15 20v-7M20.5 20v-11"/>'),
  docs: P('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>'),
  mail: P('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 6.5 8.5-6.5"/>'),
  settings: P('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  plus: P('<path d="M12 5v14M5 12h14"/>'),
  x: P('<path d="M18 6 6 18M6 6l12 12"/>'),
  left: P('<path d="m15 18-6-6 6-6"/>'),
  right: P('<path d="m9 18 6-6-6-6"/>'),
  search: P('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  clip: P('<path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>'),
  refresh: P('<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>'),
  download: P('<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>'),
  external: P('<path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>'),
  trash: P('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  check: P('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  flag: P('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>'),
  upload: P('<path d="M12 16V4M7 9l5-5 5 5M5 20h14"/>'),
  link: P('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  edit: P('<path d="M4 20h4L19 9l-4-4L4 16z"/>'),
  user: P('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  file: P('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>'),
  image: P('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>'),
  pdf: P('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 15h1.5a1.5 1.5 0 0 0 0-3H8v5M13 12v5h1a2 2 0 0 0 2-2v-1a2 2 0 0 0-2-2z"/>'),
  cal: P('<rect x="3" y="4.5" width="18" height="16.5" rx="2"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4M12 13v5M9.5 15.5h5"/>'),
};

// ---- Toasts
export function toast(msg, { error = false, ms = 3200 } = {}) {
  const host = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = 'toast' + (error ? ' toast-error' : '');
  el.setAttribute('role', error ? 'alert' : 'status');
  el.textContent = msg;
  host.appendChild(el);
  setTimeout(() => el.classList.add('out'), ms);
  setTimeout(() => el.remove(), ms + 400);
}

// ---- Modals: a <dialog> per modal; full screen on phones.
export function openModal({ title, body, footer = '', wide = false, full = false, onClose } = {}) {
  const dlg = document.createElement('dialog');
  dlg.className = 'modal' + (wide ? ' modal-wide' : '') + (full ? ' modal-full' : '');
  dlg.innerHTML = `
    <form method="dialog" class="modal-inner">
      <header class="modal-head">
        <h2>${esc(title)}</h2>
        <button type="button" class="icon-btn" data-close aria-label="Close">${ICONS.x}</button>
      </header>
      <div class="modal-body">${body}</div>
      ${footer ? `<footer class="modal-foot">${footer}</footer>` : ''}
    </form>`;
  document.body.appendChild(dlg);
  const close = () => dlg.close();
  dlg.querySelector('[data-close]').addEventListener('click', close);
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) close();
  });
  dlg.addEventListener('close', () => {
    onClose?.();
    dlg.remove();
  });
  // Plain Enter in a text field should not submit-and-close the dialog.
  dlg.querySelector('form').addEventListener('submit', (e) => e.preventDefault());
  dlg.showModal();
  return { el: dlg, close, $: (s) => dlg.querySelector(s), $$: (s) => [...dlg.querySelectorAll(s)] };
}

export function confirmDialog(message, { ok = 'OK', cancel = 'Cancel', danger = false, title = 'Please confirm' } = {}) {
  return new Promise((resolve) => {
    let result = false;
    const m = openModal({
      title,
      body: `<p class="confirm-text">${esc(message)}</p>`,
      footer: `<button type="button" class="btn" data-no>${esc(cancel)}</button><button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-yes>${esc(ok)}</button>`,
      onClose: () => resolve(result),
    });
    m.$('[data-no]').onclick = () => m.close();
    m.$('[data-yes]').onclick = () => {
      result = true;
      m.close();
    };
  });
}

// Reads all named fields of a container into an object.
export function formValues(root) {
  const o = {};
  root.querySelectorAll('[name]').forEach((el) => {
    if (el.type === 'checkbox') o[el.name] = el.checked;
    else o[el.name] = el.value.trim();
  });
  return o;
}

export function options(list, selected, { blank } = {}) {
  const items = list.map((x) => (typeof x === 'string' ? { id: x, label: x } : x));
  return (
    (blank !== undefined ? `<option value="">${esc(blank)}</option>` : '') +
    items.map((x) => `<option value="${esc(x.id)}"${String(x.id) === String(selected ?? '') ? ' selected' : ''}>${esc(x.label)}</option>`).join('')
  );
}

export function fileIcon(mime = '') {
  if (mime.startsWith('image/')) return ICONS.image;
  if (mime === 'application/pdf') return ICONS.pdf;
  return ICONS.file;
}

export function empty(text, action = '') {
  return `<div class="empty"><p>${esc(text)}</p>${action}</div>`;
}

// An error box with the fix: a link to turn on an API, or a button to sign in
// again with all permissions (handled by app.js through [data-regrant]).
export function errorBox(e) {
  const action =
    e?.kind === 'api_disabled'
      ? `<a class="btn btn-sm btn-primary" href="${esc(e.fixUrl)}" target="_blank" rel="noopener">Turn on the ${esc(e.apiName)}</a>`
      : e?.kind === 'scope'
        ? '<button type="button" class="btn btn-sm btn-primary" data-regrant>Grant access again</button>'
        : '';
  return `<div class="error-box"><p>${esc(e?.message || 'Something went wrong.')}</p>${action}</div>`;
}
