// Gmail, read-only. Each person searches their own inbox; emails linked to the
// plan are copied (subject, sender, text) into the sheet so both can read them.
import { S, saveRow, deleteRow, newId, addDocument, saveSettings } from '../store.js';
import { hasGmail, signIn } from '../google.js';
import { esc, fmtDate, fmtBytes, firstName } from '../util.js';
import { ICONS, openModal, confirmDialog, options, toast, fileIcon, empty } from '../ui.js';
import { editTask, editEvent } from '../editors.js';
import { renderBlob } from './docs.js';

const st = { tab: 'label', q: '', results: null, next: null, loading: false, error: null, lastQuery: '' };
const QUICK = ['devis', 'déménagement', 'consulat', 'bail', 'Ameli', 'has:attachment', 'flight', 'quote'];

const labelQuery = () => `label:${(S.settings.gmail_label || 'Move France').trim().replace(/\s+/g, '-')}`;

export function render(el) {
  const gmailOk = S.backend.kind === 'demo' || hasGmail();
  el.innerHTML = `
    <div class="toolbar">
      <h1>Mail</h1>
      <div class="seg" role="tablist">
        ${[
          ['label', `Label: ${S.settings.gmail_label || 'Move France'}`],
          ['search', 'Search'],
          ['saved', `Saved (${S.data.emails.length})`],
        ]
          .map(([id, l]) => `<label><input type="radio" name="tab" value="${id}" ${st.tab === id ? 'checked' : ''}><span>${esc(l)}</span></label>`)
          .join('')}
      </div>
    </div>
    <div data-body></div>`;
  el.querySelectorAll('[name=tab]').forEach((r) => (r.onchange = () => {
    st.tab = r.value;
    st.results = null;
    render(el);
  }));
  const body = el.querySelector('[data-body]');

  if (st.tab === 'saved') return renderSaved(body);
  if (!gmailOk) {
    body.innerHTML = empty('Gmail access wasn’t granted when you signed in.', `<button class="btn btn-primary" data-grant>Allow Gmail access</button>`);
    body.querySelector('[data-grant]').onclick = async () => {
      try {
        await signIn({ consent: true });
        render(el);
      } catch (e) {
        toast(e.message, { error: true });
      }
    };
    return;
  }

  if (st.tab === 'label') {
    body.innerHTML = `
      <p class="muted small">Messages with the Gmail label <b>${esc(S.settings.gmail_label || 'Move France')}</b> in <b>your</b> inbox. Add that label in Gmail (or a filter that applies it) and they show up here. <a href="#" data-rename>Change label</a></p>
      <div data-results></div>`;
    body.querySelector('[data-rename]').onclick = async (e) => {
      e.preventDefault();
      const v = prompt('Gmail label to collect', S.settings.gmail_label || 'Move France');
      if (v && v.trim()) {
        await saveSettings({ gmail_label: v.trim() }).catch(() => {});
        st.results = null;
        render(el);
      }
    };
    runSearch(body.querySelector('[data-results]'), labelQuery());
  } else {
    body.innerHTML = `
      <div class="filters">
        <label class="search grow">${ICONS.search}<input type="search" placeholder="Search your Gmail (e.g. movers quote, from:consulat)" value="${esc(st.q)}" data-q enterkeyhint="search"></label>
        <button class="btn btn-primary" data-go>Search</button>
      </div>
      <div class="chips">${QUICK.map((q) => `<button class="chip chip-btn" data-quick="${esc(q)}">${esc(q)}</button>`).join('')}</div>
      <div data-results></div>`;
    const input = body.querySelector('[data-q]');
    const res = body.querySelector('[data-results]');
    const go = () => {
      st.q = input.value.trim();
      st.results = null;
      if (st.q) runSearch(res, st.q);
    };
    body.querySelector('[data-go]').onclick = go;
    input.onkeydown = (e) => e.key === 'Enter' && go();
    body.querySelectorAll('[data-quick]').forEach((b) => (b.onclick = () => {
      input.value = b.dataset.quick;
      go();
    }));
    if (st.q) runSearch(res, st.q);
    else res.innerHTML = '<p class="muted">Search runs in your own Gmail. Nothing is saved until you link an email to the plan.</p>';
  }
}

async function runSearch(host, q, more = false) {
  if (!more && st.results && st.lastQuery === q) return drawResults(host, q);
  if (!more) {
    st.results = null;
    st.next = null;
  }
  st.lastQuery = q;
  host.innerHTML = '<div class="spinner"></div>';
  try {
    const r = await S.backend.mailSearch(q, more ? st.next : undefined);
    st.results = [...(more ? st.results || [] : []), ...r.messages];
    st.next = r.nextPageToken || null;
    drawResults(host, q);
  } catch (e) {
    host.innerHTML = empty(e.message);
  }
}

function drawResults(host, q) {
  const saved = new Set(S.data.emails.map((e) => e.message_id));
  host.innerHTML = st.results.length
    ? `<div class="list mail-list">${st.results
        .map(
          (m) => `<button class="item mail" data-id="${esc(m.id)}">
            <span class="item-main">
              <span class="mail-top"><b>${esc(senderName(m.from))}</b><small>${esc(fmtDate(m.date))}</small></span>
              <span class="mail-subj">${saved.has(m.id) ? `<span class="tag tag-done">Saved</span> ` : ''}${esc(m.subject)}</span>
              <small class="mail-snip">${esc(m.snippet)}</small>
            </span>
          </button>`,
        )
        .join('')}</div>${st.next ? '<button class="btn more-btn" data-more>Load more</button>' : ''}`
    : empty(q.startsWith('label:') ? 'No emails with this label yet.' : 'No emails found.');
  host.querySelectorAll('[data-id]').forEach((b) => (b.onclick = () => openMessage(b.dataset.id)));
  host.querySelector('[data-more]')?.addEventListener('click', () => runSearch(host, q, true));
}

const senderName = (from) => (/^"?([^"<]+)"?\s*</.exec(from)?.[1] || from).trim();

function htmlToText(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('style,script').forEach((n) => n.remove());
  return (doc.body?.innerText || doc.body?.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
}

function emailFrame(html, showImages) {
  const csp = `default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data: cid:${showImages ? ' https: http:' : ''}`;
  const f = document.createElement('iframe');
  f.className = 'mail-frame';
  // No scripts, no same-origin: the email can't touch the app.
  f.setAttribute('sandbox', 'allow-popups allow-popups-to-escape-sandbox');
  f.setAttribute('referrerpolicy', 'no-referrer');
  f.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><base target="_blank"><style>body{font:15px/1.5 system-ui,sans-serif;margin:12px;color:#222;word-wrap:break-word}img{max-width:100%;height:auto}</style></head><body>${html}</body></html>`;
  return f;
}

// ---- One message from your own inbox
export async function openMessage(id) {
  const m = openModal({ title: 'Email', full: true, body: '<div class="spinner"></div>' });
  let msg;
  try {
    msg = await S.backend.mailGet(id);
  } catch (e) {
    m.$('.modal-body').innerHTML = empty(e.message);
    return;
  }
  m.el.querySelector('.modal-head h2').textContent = msg.subject;
  const existing = S.data.emails.find((e) => e.message_id === msg.id);
  const tasks = [...S.data.tasks].sort((a, b) => (a.end || '').localeCompare(b.end || ''));
  const gmailUrl = S.backend.gmailUrl(msg, S.user?.email);
  m.$('.modal-body').innerHTML = `
    <div class="mail-head">
      <div><b>${esc(msg.from)}</b><small>${esc(new Date(msg.date).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }))}</small></div>
      ${msg.to ? `<small class="muted">To: ${esc(msg.to)}</small>` : ''}
    </div>
    <div class="mail-actions">
      <select data-task aria-label="Task to link">${options(tasks.map((t) => ({ id: t.id, label: t.title })), existing?.task_id || '', { blank: 'Link to a task…' })}</select>
      <button type="button" class="btn btn-primary btn-sm" data-save>${ICONS.link}<span>${existing ? 'Update link' : 'Save to plan'}</span></button>
      <button type="button" class="btn btn-sm" data-new-task>${ICONS.plus}<span>New task</span></button>
      <button type="button" class="btn btn-sm" data-new-event>${ICONS.calendar}<span>New event</span></button>
      ${gmailUrl ? `<a class="btn btn-sm" href="${esc(gmailUrl)}" target="_blank" rel="noopener">${ICONS.external}<span>Gmail</span></a>` : ''}
    </div>
    ${
      msg.attachments.length
        ? `<div class="attachments"><h3>Attachments</h3>${msg.attachments
            .map(
              (a, i) => `<div class="att">${fileIcon(a.mimeType)}<span>${esc(a.filename)}<small>${esc(fmtBytes(a.size))}</small></span>
                <button type="button" class="btn btn-sm" data-preview="${i}">View</button>
                <button type="button" class="btn btn-sm" data-att="${i}">${ICONS.upload}<span>Save to Drive</span></button></div>`,
            )
            .join('')}${msg.attachments.length > 1 ? '<button type="button" class="btn btn-sm" data-att-all>Save all to Drive</button>' : ''}</div>`
        : ''
    }
    ${msg.html ? '<label class="check small"><input type="checkbox" data-imgs> Show remote images</label>' : ''}
    <div class="mail-body" data-body></div>`;

  const bodyEl = m.$('[data-body]');
  const drawBody = (imgs) => {
    if (msg.html) bodyEl.replaceChildren(emailFrame(msg.html, imgs));
    else {
      const pre = document.createElement('pre');
      pre.className = 'mail-text';
      pre.textContent = msg.text || '(empty message)';
      bodyEl.replaceChildren(pre);
    }
  };
  drawBody(false);
  m.$('[data-imgs]')?.addEventListener('change', (e) => drawBody(e.target.checked));

  const plain = () => (msg.text || htmlToText(msg.html || '')).slice(0, 8000);
  const linkTo = (taskId) => {
    const rec = {
      id: existing?.id || newId(),
      message_id: msg.id,
      thread_id: msg.threadId,
      subject: msg.subject,
      from: msg.from,
      date: msg.date,
      snippet: plain().slice(0, 200),
      body: plain(),
      task_id: taskId,
      mailbox: S.user?.email || '',
      added_at: existing?.added_at || new Date().toISOString(),
      added_by: S.user?.email || '',
    };
    return saveRow('emails', rec);
  };
  m.$('[data-save]').onclick = () => {
    linkTo(m.$('[data-task]').value)
      .then(() => toast('Email saved to the plan.'))
      .catch(() => {});
  };
  m.$('[data-new-task]').onclick = () => {
    m.close();
    editTask(null, { title: msg.subject, description: `From ${msg.from}, ${fmtDate(msg.date)}:\n\n${plain().slice(0, 600)}` });
  };
  m.$('[data-new-event]').onclick = () => {
    m.close();
    editEvent(null, { title: msg.subject, description: `From ${msg.from}` });
  };

  const saveAtt = async (a, btn) => {
    btn.disabled = true;
    try {
      const blob = await S.backend.mailAttachment(msg.id, a);
      await addDocument(blob, { name: a.filename, task_id: m.$('[data-task]').value, source: 'email', notes: `From: ${msg.subject}` });
      btn.innerHTML = `${ICONS.check}<span>Saved</span>`;
    } catch (e) {
      btn.disabled = false;
    }
  };
  m.$$('[data-att]').forEach((b) => (b.onclick = () => saveAtt(msg.attachments[b.dataset.att], b)));
  m.$('[data-att-all]')?.addEventListener('click', async (e) => {
    e.target.disabled = true;
    for (const b of m.$$('[data-att]')) if (!b.disabled) await saveAtt(msg.attachments[b.dataset.att], b);
    toast('Attachments saved to Drive.');
  });
  m.$$('[data-preview]').forEach((b) => (b.onclick = async () => {
    const a = msg.attachments[b.dataset.preview];
    const urls = [];
    const pm = openModal({ title: a.filename, full: true, body: '<div class="viewer" data-v><div class="spinner"></div></div>', onClose: () => urls.forEach((u) => URL.revokeObjectURL(u)) });
    try {
      const blob = await S.backend.mailAttachment(msg.id, a);
      await renderBlob(pm.$('[data-v]'), blob, { name: a.filename, mime_type: a.mimeType }, urls);
    } catch (e) {
      pm.$('[data-v]').innerHTML = empty(e.message);
    }
  }));
}

// ---- Emails saved in the sheet (from either inbox)
function renderSaved(body) {
  const list = [...S.data.emails].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  body.innerHTML = list.length
    ? `<div class="list mail-list">${list
        .map((e) => {
          const t = S.data.tasks.find((x) => x.id === e.task_id);
          return `<button class="item mail" data-id="${esc(e.id)}"><span class="item-main">
            <span class="mail-top"><b>${esc(senderName(e.from))}</b><small>${esc(fmtDate(e.date))}</small></span>
            <span class="mail-subj">${esc(e.subject)}</span>
            <small class="mail-snip">${t ? `${ICONS.tasks} ${esc(t.title)} · ` : ''}saved by ${esc(firstName(e.added_by))}</small>
          </span></button>`;
        })
        .join('')}</div>`
    : empty('No saved emails yet. Open an email and tap “Save to plan”.');
  body.querySelectorAll('[data-id]').forEach((b) => (b.onclick = () => openSavedEmail(S.data.emails.find((e) => e.id === b.dataset.id))));
}

export function openSavedEmail(rec) {
  if (!rec) return;
  const mine = rec.mailbox === S.user?.email || S.backend.kind === 'demo';
  const t = S.data.tasks.find((x) => x.id === rec.task_id);
  const m = openModal({
    title: rec.subject,
    full: true,
    body: `
      <div class="mail-head"><div><b>${esc(rec.from)}</b><small>${esc(fmtDate(rec.date, { day: 'numeric', month: 'long', year: 'numeric' }))}</small></div>
      <small class="muted">Saved by ${esc(rec.added_by)}${t ? ` · linked to “${esc(t.title)}”` : ''}</small></div>
      <pre class="mail-text">${esc(rec.body || rec.snippet)}</pre>
      ${mine ? '' : `<p class="muted small">This email is in ${esc(rec.mailbox)}’s inbox, so only the saved text is shown here.</p>`}`,
    footer: `
      <button type="button" class="btn btn-danger-ghost" data-del>${ICONS.trash}<span>Remove</span></button>
      ${t ? `<button type="button" class="btn btn-ghost" data-task>${ICONS.tasks}<span>Task</span></button>` : ''}
      <span class="spacer"></span>
      ${mine ? `<button type="button" class="btn btn-primary" data-full>Open full email</button>` : ''}`,
  });
  m.$('[data-full]')?.addEventListener('click', () => {
    m.close();
    openMessage(rec.message_id);
  });
  m.$('[data-task]')?.addEventListener('click', () => {
    m.close();
    editTask(t);
  });
  m.$('[data-del]').onclick = async () => {
    if (await confirmDialog('Remove this email from the plan? It stays in Gmail.', { ok: 'Remove', danger: true })) {
      m.close();
      deleteRow('emails', rec.id).catch(() => {});
    }
  };
}

