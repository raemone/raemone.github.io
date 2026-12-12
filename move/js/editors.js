// Edit forms for tasks, events and budget lines.
import { S, saveTask, deleteTask, saveRow, deleteRow, newId, downstream, taskById, addDocument } from './store.js';
import { STATUSES, BUDGET_STATUSES, DATE_TYPES, basePhases, phaseOrder, phaseColor, statusLabel } from './schema.js';
import { openModal, confirmDialog, formValues, options, toast, ICONS, fileIcon } from './ui.js';
import { esc, today, splitList, fmtRange, fmtDate, firstName, fmtMoney, addDays } from './util.js';
import { openDoc, uploadDialog } from './views/docs.js';
import { openSavedEmail } from './views/mail.js';

const datalist = (id, items) => `<datalist id="${id}">${items.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`;

export function phaseNames() {
  return phaseOrder([...basePhases(), ...S.data.tasks.map((t) => t.phase).filter(Boolean)]);
}

export function ownerNames() {
  const names = new Set(S.data.tasks.map((t) => t.owner).filter(Boolean));
  if (S.user) names.add(firstName(S.user.name));
  names.add('Both');
  return [...names];
}

export function gcalLink({ title, date, endDate, start_time, end_time, details = '', location = '' }) {
  const ymd = (d) => d.replace(/-/g, '');
  let dates;
  if (start_time) {
    const st = `${ymd(date)}T${start_time.replace(':', '')}00`;
    const et = `${ymd(endDate || date)}T${(end_time || start_time).replace(':', '')}00`;
    dates = `${st}/${et}`;
  } else {
    dates = `${ymd(date)}/${ymd(addDays(endDate || date, 1))}`;
  }
  const p = new URLSearchParams({ action: 'TEMPLATE', text: title, dates, details, location });
  return `https://calendar.google.com/calendar/render?${p}`;
}

const cascadeConfirm = (deps, delta, fixed = 0) =>
  confirmDialog(
    `${deps.length} task${deps.length > 1 ? 's' : ''} wait${deps.length > 1 ? '' : 's'} on this one (${deps
      .slice(0, 3)
      .map((d) => d.title)
      .join(', ')}${deps.length > 3 ? '…' : ''}). Shift ${deps.length > 1 ? 'them' : 'it'} by ${delta > 0 ? '+' : ''}${delta} day${Math.abs(delta) > 1 ? 's' : ''} too?${fixed ? ` ${fixed} task${fixed > 1 ? 's' : ''} with a fixed date stay${fixed > 1 ? '' : 's'} put.` : ''}`,
    { ok: 'Shift them too', cancel: 'Only this task', title: 'Move dependent tasks?' },
  );

export function saveTaskWithCascade(task) {
  return saveTask(task, { confirmCascade: cascadeConfirm });
}

// ---------------------------------------------------------------- Tasks
export function editTask(task = null, defaults = {}) {
  const isNew = !task;
  const t = task
    ? { ...task }
    : { id: newId(), title: '', description: '', phase: '', start: today(), end: today(), date_type: 'Target', status: 'todo', owner: '', depends_on: '', notes: '', ...defaults };
  let deps = splitList(t.depends_on).filter((id) => taskById(id));
  // A task can't wait on itself or on anything that already waits on it.
  const blocked = new Set([t.id, ...downstream(t.id).map((x) => x.id)]);

  const docs = S.data.documents.filter((d) => d.task_id === t.id);
  const mails = S.data.emails.filter((m) => m.task_id === t.id);
  const money = S.data.budget.filter((b) => b.task_id === t.id);

  const m = openModal({
    title: isNew ? 'New task' : 'Edit task',
    wide: true,
    body: `
      <label class="field"><span>Title</span><input name="title" required value="${esc(t.title)}" placeholder="e.g. Book the movers"></label>
      <div class="grid2">
        <label class="field"><span>Phase</span><input name="phase" list="dl-phase" value="${esc(t.phase)}" placeholder="Pick or type a phase"></label>
        <label class="field"><span>Status</span><select name="status">${options(STATUSES, t.status || 'todo')}</select></label>
      </div>
      <div class="grid2">
        <label class="field"><span>Start</span><input type="date" name="start" value="${esc(t.start)}"></label>
        <label class="field"><span>Due</span><input type="date" name="end" value="${esc(t.end)}"></label>
      </div>
      <div class="grid2">
        <label class="field"><span>Who</span><input name="owner" list="dl-owner" value="${esc(t.owner)}" placeholder="Who is on it?"></label>
        <label class="field"><span>Date type</span><input name="date_type" list="dl-dtype" value="${esc(t.date_type || '')}" placeholder="Target, Fixed…"></label>
      </div>
      <label class="field"><span>Description</span><textarea name="description" rows="4">${esc(t.description)}</textarea></label>
      <div class="field"><span>Waits on</span>
        <div class="chips" data-deps></div>
        <select data-add-dep><option value="">+ Add a task this one waits on…</option></select>
      </div>
      <label class="field"><span>Notes</span><textarea name="notes" rows="3" placeholder="Phone numbers, references, follow-ups…">${esc(t.notes)}</textarea></label>
      ${
        isNew
          ? ''
          : `
      <section class="linked">
        <h3>Documents <button type="button" class="btn btn-sm" data-attach>${ICONS.clip} Attach</button></h3>
        ${docs.length ? `<ul class="link-list">${docs.map((d) => `<li><button type="button" class="link-row" data-doc="${esc(d.id)}">${fileIcon(d.mime_type)}<span>${esc(d.name)}</span></button></li>`).join('')}</ul>` : '<p class="muted small">No documents yet.</p>'}
        <h3>Emails</h3>
        ${mails.length ? `<ul class="link-list">${mails.map((e) => `<li><button type="button" class="link-row" data-mail="${esc(e.id)}">${ICONS.mail}<span>${esc(e.subject)}</span><small>${esc(fmtDate(e.date))}</small></button></li>`).join('')}</ul>` : '<p class="muted small">Link emails from the Mail tab.</p>'}
        <h3>Budget <button type="button" class="btn btn-sm" data-add-cost>${ICONS.plus} Add cost</button></h3>
        ${money.length ? `<ul class="link-list">${money.map((b) => `<li><button type="button" class="link-row" data-budget="${esc(b.id)}">${ICONS.budget}<span>${esc(b.label)}</span><small>${esc(fmtMoney(b.type === 'income' ? b.amount : -b.amount, b.currency))}</small></button></li>`).join('')}</ul>` : ''}
      </section>`
      }
      ${datalist('dl-phase', phaseNames())}${datalist('dl-owner', ownerNames())}${datalist('dl-dtype', DATE_TYPES)}`,
    footer: `
      ${isNew ? '' : `<button type="button" class="btn btn-danger-ghost" data-del>${ICONS.trash}<span>Delete</span></button>`}
      ${isNew ? '' : `<a class="btn btn-ghost" target="_blank" rel="noopener" data-gcal>${ICONS.cal}<span>Google Calendar</span></a>`}
      <span class="spacer"></span>
      <button type="button" class="btn" data-cancel>Cancel</button>
      <button type="button" class="btn btn-primary" data-save>Save</button>`,
  });

  const renderDeps = () => {
    m.$('[data-deps]').innerHTML = deps.length
      ? deps
          .map((id) => {
            const d = taskById(id);
            return `<span class="chip" style="--c:${phaseColor(d.phase)}">${esc(d.title)}<button type="button" data-rm="${esc(id)}" aria-label="Remove">×</button></span>`;
          })
          .join('')
      : '<span class="muted small">Nothing: it can start any time.</span>';
    const choices = S.data.tasks.filter((x) => !blocked.has(x.id) && !deps.includes(x.id)).sort((a, b) => (a.end || '').localeCompare(b.end || ''));
    m.$('[data-add-dep]').innerHTML =
      '<option value="">+ Add a task this one waits on…</option>' + choices.map((x) => `<option value="${esc(x.id)}">${esc(x.title)} (${esc(fmtDate(x.end))})</option>`).join('');
  };
  renderDeps();
  m.$('[data-deps]').addEventListener('click', (e) => {
    const id = e.target.closest('[data-rm]')?.dataset.rm;
    if (id) {
      deps = deps.filter((x) => x !== id);
      renderDeps();
    }
  });
  m.$('[data-add-dep]').addEventListener('change', (e) => {
    if (e.target.value) {
      deps.push(e.target.value);
      // Default the start to the day after the latest prerequisite ends.
      const latest = deps.map((id) => taskById(id)?.end).filter(Boolean).sort().pop();
      const startEl = m.$('[name=start]');
      if (latest && startEl.value <= latest) {
        const len = Math.max(0, (Date.parse(m.$('[name=end]').value) - Date.parse(startEl.value)) / 86400000 || 0);
        startEl.value = addDays(latest, 1);
        m.$('[name=end]').value = addDays(startEl.value, len);
      }
      renderDeps();
    }
  });

  const collect = () => {
    const v = formValues(m.el.querySelector('.modal-body'));
    const out = { ...t, ...v, depends_on: deps.join(',') };
    if (out.start && out.end && out.end < out.start) out.end = out.start;
    if (!out.start) out.start = out.end;
    if (!out.end) out.end = out.start;
    return out;
  };

  const gcal = m.$('[data-gcal]');
  if (gcal) {
    const upd = () => {
      const v = collect();
      gcal.href = gcalLink({ title: v.title, date: v.end || v.start || today(), details: v.description });
    };
    upd();
    m.el.addEventListener('input', upd);
  }

  m.$('[data-cancel]').onclick = () => m.close();
  m.$('[data-save]').onclick = async () => {
    const v = collect();
    if (!v.title) {
      m.$('[name=title]').focus();
      return toast('Give the task a title.', { error: true });
    }
    m.close();
    await saveTaskWithCascade(v).catch(() => {});
  };
  m.$('[data-del]')?.addEventListener('click', async () => {
    if (await confirmDialog(`Delete “${t.title}”?`, { ok: 'Delete', danger: true })) {
      m.close();
      deleteTask(t.id).catch(() => {});
    }
  });
  m.$('[data-attach]')?.addEventListener('click', () => {
    m.close();
    uploadDialog({ task_id: t.id });
  });
  m.$('[data-add-cost]')?.addEventListener('click', () => {
    m.close();
    editBudget(null, { task_id: t.id, label: t.title });
  });
  m.$$('[data-doc]').forEach((b) => (b.onclick = () => openDoc(S.data.documents.find((d) => d.id === b.dataset.doc))));
  m.$$('[data-mail]').forEach((b) => (b.onclick = () => openSavedEmail(S.data.emails.find((d) => d.id === b.dataset.mail))));
  m.$$('[data-budget]').forEach((b) => (b.onclick = () => {
    m.close();
    editBudget(S.data.budget.find((x) => x.id === b.dataset.budget));
  }));
  if (isNew) setTimeout(() => m.$('[name=title]').focus(), 50);
}

// ---------------------------------------------------------------- Events
export function editEvent(ev = null, defaults = {}) {
  const isNew = !ev;
  const e = ev ? { ...ev } : { id: newId(), title: '', date: today(), start_time: '', end_time: '', location: '', description: '', task_id: '', ...defaults };
  const tasks = [...S.data.tasks].sort((a, b) => (a.end || '').localeCompare(b.end || ''));
  const m = openModal({
    title: isNew ? 'New event' : 'Edit event',
    body: `
      <label class="field"><span>Title</span><input name="title" value="${esc(e.title)}" placeholder="e.g. Consulate appointment"></label>
      <label class="field"><span>Date</span><input type="date" name="date" value="${esc(e.date)}"></label>
      <div class="grid2">
        <label class="field"><span>From</span><input type="time" name="start_time" value="${esc(e.start_time)}"></label>
        <label class="field"><span>To</span><input type="time" name="end_time" value="${esc(e.end_time)}"></label>
      </div>
      <label class="field"><span>Where</span><input name="location" value="${esc(e.location)}"></label>
      <label class="field"><span>Details</span><textarea name="description" rows="3">${esc(e.description)}</textarea></label>
      <label class="field"><span>Related task</span><select name="task_id">${options(tasks.map((x) => ({ id: x.id, label: x.title })), e.task_id, { blank: 'None' })}</select></label>`,
    footer: `
      ${isNew ? '' : `<button type="button" class="btn btn-danger-ghost" data-del>${ICONS.trash}<span>Delete</span></button>`}
      <a class="btn btn-ghost" target="_blank" rel="noopener" data-gcal>${ICONS.cal}<span>Google Calendar</span></a>
      <span class="spacer"></span>
      <button type="button" class="btn" data-cancel>Cancel</button>
      <button type="button" class="btn btn-primary" data-save>Save</button>`,
  });
  const collect = () => ({ ...e, ...formValues(m.el.querySelector('.modal-body')) });
  const upd = () => {
    const v = collect();
    m.$('[data-gcal]').href = gcalLink({ title: v.title, date: v.date || today(), start_time: v.start_time, end_time: v.end_time, details: v.description, location: v.location });
  };
  upd();
  m.el.addEventListener('input', upd);
  m.$('[data-cancel]').onclick = () => m.close();
  m.$('[data-save]').onclick = () => {
    const v = collect();
    if (!v.title || !v.date) return toast('An event needs a title and a date.', { error: true });
    m.close();
    saveRow('events', v).catch(() => {});
  };
  m.$('[data-del]')?.addEventListener('click', async () => {
    if (await confirmDialog(`Delete “${e.title}”?`, { ok: 'Delete', danger: true })) {
      m.close();
      deleteRow('events', e.id).catch(() => {});
    }
  });
  if (isNew) setTimeout(() => m.$('[name=title]').focus(), 50);
}

// ---------------------------------------------------------------- Budget
export function budgetCategories() {
  return [...new Set(['Moving', 'Travel', 'Housing', 'Setting up', 'Car', 'Admin & fees', 'Pets', 'School', 'Other', ...S.data.budget.map((b) => b.category).filter(Boolean)])];
}

export function editBudget(item = null, defaults = {}) {
  const isNew = !item;
  const b = item
    ? { ...item }
    : { id: newId(), label: '', category: '', type: 'cost', amount: '', currency: S.settings.display_currency || 'EUR', date: '', status: 'estimated', task_id: '', notes: '', ...defaults };
  const tasks = [...S.data.tasks].sort((a, c) => (a.end || '').localeCompare(c.end || ''));
  const m = openModal({
    title: isNew ? 'New budget line' : 'Edit budget line',
    body: `
      <label class="field"><span>What</span><input name="label" value="${esc(b.label)}" placeholder="e.g. Movers deposit"></label>
      <div class="seg" role="radiogroup">
        <label><input type="radio" name="type" value="cost" ${b.type !== 'income' ? 'checked' : ''}><span>Cost</span></label>
        <label><input type="radio" name="type" value="income" ${b.type === 'income' ? 'checked' : ''}><span>Money in</span></label>
      </div>
      <div class="grid2">
        <label class="field"><span>Amount</span><input name="amount" type="number" inputmode="decimal" min="0" step="any" value="${esc(b.amount)}"></label>
        <label class="field"><span>Currency</span><select name="currency">${options(['EUR', 'USD'], b.currency || 'EUR')}</select></label>
      </div>
      <div class="grid2">
        <label class="field"><span>Category</span><input name="category" list="dl-bcat" value="${esc(b.category)}"></label>
        <label class="field"><span>Status</span><select name="status">${options(BUDGET_STATUSES, b.status || 'estimated')}</select></label>
      </div>
      <label class="field"><span>Date</span><input type="date" name="date" value="${esc(b.date)}"></label>
      <label class="field"><span>Related task</span><select name="task_id">${options(tasks.map((x) => ({ id: x.id, label: x.title })), b.task_id, { blank: 'None' })}</select></label>
      <label class="field"><span>Notes</span><textarea name="notes" rows="2">${esc(b.notes)}</textarea></label>
      ${datalist('dl-bcat', budgetCategories())}`,
    footer: `
      ${isNew ? '' : `<button type="button" class="btn btn-danger-ghost" data-del>${ICONS.trash}<span>Delete</span></button>`}
      <span class="spacer"></span>
      <button type="button" class="btn" data-cancel>Cancel</button>
      <button type="button" class="btn btn-primary" data-save>Save</button>`,
  });
  m.$('[data-cancel]').onclick = () => m.close();
  m.$('[data-save]').onclick = () => {
    const v = formValues(m.el.querySelector('.modal-body'));
    v.type = m.$('[name=type]:checked').value;
    v.amount = Number(v.amount) || 0;
    if (!v.label) return toast('Describe the budget line.', { error: true });
    m.close();
    saveRow('budget', { ...b, ...v, category: v.category || 'Other' }).catch(() => {});
  };
  m.$('[data-del]')?.addEventListener('click', async () => {
    if (await confirmDialog(`Delete “${b.label}”?`, { ok: 'Delete', danger: true })) {
      m.close();
      deleteRow('budget', b.id).catch(() => {});
    }
  });
}

// Small helpers shared by views.
export function taskMeta(t) {
  const late = t.status !== 'done' && t.end && t.end < today();
  return { late, range: fmtRange(t.start, t.end), status: statusLabel(t.status) };
}

export { addDocument };
