import { S, saveRow } from '../store.js';
import { STATUSES, phaseColor, phaseOrder, statusLabel } from '../schema.js';
import { esc, today, fmtRange, splitList } from '../util.js';
import { ICONS, options, empty } from '../ui.js';
import { editTask, ownerNames } from '../editors.js';

const f = { q: '', phase: '', status: '', owner: '', hideDone: false, group: 'phase' };

export function render(el) {
  const phases = phaseOrder(S.data.tasks.map((t) => t.phase || 'Other'));
  el.innerHTML = `
    <div class="toolbar">
      <h1>Tasks</h1>
      <button class="btn btn-primary" data-new>${ICONS.plus}<span>New task</span></button>
    </div>
    <div class="filters">
      <label class="search">${ICONS.search}<input type="search" placeholder="Search tasks" value="${esc(f.q)}" data-f="q"></label>
      <select data-f="phase" aria-label="Phase">${options(phases, f.phase, { blank: 'All phases' })}</select>
      <select data-f="status" aria-label="Status">${options(STATUSES, f.status, { blank: 'Any status' })}</select>
      <select data-f="owner" aria-label="Who">${options(ownerNames(), f.owner, { blank: 'Anyone' })}</select>
      <select data-f="group" aria-label="Group by">${options([{ id: 'phase', label: 'By phase' }, { id: 'date', label: 'By due date' }], f.group)}</select>
      <label class="check"><input type="checkbox" data-f="hideDone" ${f.hideDone ? 'checked' : ''}> Hide done</label>
    </div>
    <div data-list></div>`;

  const list = el.querySelector('[data-list]');
  const draw = () => {
    const q = f.q.toLowerCase();
    const items = S.data.tasks.filter(
      (t) =>
        (!q || `${t.title} ${t.description} ${t.notes}`.toLowerCase().includes(q)) &&
        (!f.phase || (t.phase || 'Other') === f.phase) &&
        (!f.status || (t.status || 'todo') === f.status) &&
        (!f.owner || t.owner === f.owner) &&
        (!f.hideDone || t.status !== 'done'),
    );
    if (!items.length) {
      list.innerHTML = empty(S.data.tasks.length ? 'No task matches these filters.' : 'No tasks yet.');
      return;
    }
    const byDate = (a, b) => (a.end || '9').localeCompare(b.end || '9') || (a.start || '').localeCompare(b.start || '');
    let groups;
    if (f.group === 'date') {
      const t0 = today();
      const late = items.filter((t) => t.status !== 'done' && t.end && t.end < t0);
      const rest = items.filter((t) => !late.includes(t));
      groups = [
        ['Overdue', late.sort(byDate)],
        ['Coming up', rest.filter((t) => t.status !== 'done').sort(byDate)],
        ['Done', rest.filter((t) => t.status === 'done').sort(byDate)],
      ].filter(([, l]) => l.length);
    } else {
      groups = phaseOrder(items.map((t) => t.phase || 'Other')).map((p) => [p, items.filter((t) => (t.phase || 'Other') === p).sort(byDate)]);
    }
    list.innerHTML = groups
      .map(([name, l]) => {
        const doneN = l.filter((t) => t.status === 'done').length;
        return `<section class="group">
          <h2 class="group-head"><span class="dot" style="--c:${f.group === 'phase' ? phaseColor(name) : 'var(--muted)'}"></span>${esc(name)}<small>${doneN}/${l.length}</small></h2>
          <ul class="task-list">${l.map(row).join('')}</ul>
        </section>`;
      })
      .join('');
  };

  const row = (t) => {
    const late = t.status !== 'done' && t.end && t.end < today();
    const nDocs = S.data.documents.filter((d) => d.task_id === t.id).length;
    const nMail = S.data.emails.filter((d) => d.task_id === t.id).length;
    const nDeps = splitList(t.depends_on).length;
    return `<li class="task ${t.status === 'done' ? 'is-done' : ''}" style="--c:${phaseColor(t.phase)}">
      <input type="checkbox" class="task-check" data-toggle="${esc(t.id)}" ${t.status === 'done' ? 'checked' : ''} aria-label="Mark done">
      <button class="task-main" data-open="${esc(t.id)}">
        <span class="task-title">${esc(t.title)}</span>
        <span class="task-meta">
          <span class="${late ? 'late' : ''}">${ICONS.calendar}${esc(fmtRange(t.start, t.end))}</span>
          ${t.status && t.status !== 'todo' && t.status !== 'done' ? `<span class="tag tag-${t.status}">${esc(statusLabel(t.status))}</span>` : ''}
          ${t.date_type && !/^target$/i.test(t.date_type) ? `<span class="tag tag-dt">${esc(t.date_type)}</span>` : ''}
          ${t.owner ? `<span class="tag">${esc(t.owner)}</span>` : ''}
          ${nDeps ? `<span title="Waits on ${nDeps} task(s)">${ICONS.link}${nDeps}</span>` : ''}
          ${nDocs ? `<span>${ICONS.clip}${nDocs}</span>` : ''}
          ${nMail ? `<span>${ICONS.mail}${nMail}</span>` : ''}
        </span>
      </button>
    </li>`;
  };

  draw();
  el.querySelector('[data-new]').onclick = () => editTask(null, { phase: f.phase });
  el.querySelectorAll('[data-f]').forEach((inp) => {
    inp.addEventListener(inp.type === 'search' ? 'input' : 'change', () => {
      f[inp.dataset.f] = inp.type === 'checkbox' ? inp.checked : inp.value;
      draw();
    });
  });
  list.addEventListener('click', (e) => {
    const open = e.target.closest('[data-open]');
    if (open) editTask(S.data.tasks.find((t) => t.id === open.dataset.open));
  });
  list.addEventListener('change', (e) => {
    const id = e.target.dataset.toggle;
    if (!id) return;
    const t = S.data.tasks.find((x) => x.id === id);
    saveRow('tasks', { ...t, status: e.target.checked ? 'done' : 'todo' }).catch(() => {});
  });
}
