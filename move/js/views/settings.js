import { S, saveSettings, shiftAllTasks, reload } from '../store.js';
import { esc, diffDays, fmtDateLong } from '../util.js';
import { ICONS, formValues, options, toast, confirmDialog } from '../ui.js';

export function render(el, { onSignOut, onSwitch }) {
  const s = S.settings;
  const demo = S.backend.kind === 'demo';
  el.innerHTML = `
    <div class="toolbar"><h1>Settings</h1></div>
    ${demo ? '<p class="banner">You are in demo mode. Data stays in this browser only and the Gmail results are samples.</p>' : ''}

    <section class="card" data-sec="move">
      <h2>The move</h2>
      <label class="field"><span>Move day (flight)</span><input type="date" name="move_date" value="${esc(s.move_date)}"></label>
      <div class="grid2">
        <label class="field"><span>Leaving from</span><input name="from_city" value="${esc(s.from_city)}" placeholder="City"></label>
        <label class="field"><span>Moving to</span><input name="to_city" value="${esc(s.to_city)}" placeholder="City in France"></label>
      </div>
      <button class="btn btn-primary" data-save="move">Save</button>
    </section>

    <section class="card" data-sec="money">
      <h2>Budget</h2>
      <div class="grid2">
        <label class="field"><span>Starting budget</span><input type="number" inputmode="decimal" name="start_budget" value="${esc(s.start_budget)}"></label>
        <label class="field"><span>in</span><select name="budget_currency">${options(['EUR', 'USD'], s.budget_currency)}</select></label>
      </div>
      <label class="field"><span>Exchange rate: 1 USD = … EUR</span><input type="number" step="0.0001" inputmode="decimal" name="usd_to_eur" value="${esc(s.usd_to_eur)}"></label>
      <button class="btn btn-primary" data-save="money">Save</button>
    </section>

    <section class="card" data-sec="mail">
      <h2>Gmail</h2>
      <label class="field"><span>Label to collect</span><input name="gmail_label" value="${esc(s.gmail_label)}"></label>
      <p class="muted small">Create this label in Gmail and apply it (by hand or with a filter) to emails about the move. Each of you sees the labelled emails of your own inbox.</p>
      <button class="btn btn-primary" data-save="mail">Save</button>
    </section>

    <section class="card">
      <h2>Who has access</h2>
      <div data-access><div class="spinner"></div></div>
      <div class="filters">
        <input type="email" placeholder="Your wife’s Google email" data-share-email class="grow">
        <button class="btn btn-primary" data-share>Share</button>
      </div>
      <p class="muted small">Sharing gives edit access to the planner sheet and the documents folder. She must also be added as a test user in the Google Cloud console (see the setup guide), then she opens this same page and signs in.</p>
    </section>

    <section class="card">
      <h2>Data</h2>
      <div class="btn-row">
        ${S.backend.sheetUrl() ? `<a class="btn" href="${esc(S.backend.sheetUrl())}" target="_blank" rel="noopener">${ICONS.external}<span>Open the Google Sheet</span></a>` : ''}
        ${S.backend.folderUrl(s.root_folder_id) ? `<a class="btn" href="${esc(S.backend.folderUrl(s.root_folder_id))}" target="_blank" rel="noopener">${ICONS.external}<span>Open the Drive folder</span></a>` : ''}
        <button class="btn" data-refresh>${ICONS.refresh}<span>Reload data</span></button>
        <button class="btn" data-switch>${demo ? 'Reset demo' : 'Switch planner'}</button>
      </div>
      <p class="muted small">Everything lives in the Google Sheet: you can also edit it there directly. Keep column A (id) first in every tab.</p>
    </section>

    <section class="card">
      <h2>Account</h2>
      <p>Signed in as <b>${esc(S.user?.name)}</b> (${esc(S.user?.email)})</p>
      <button class="btn" data-signout>${demo ? 'Leave demo' : 'Sign out'}</button>
    </section>`;

  el.querySelectorAll('[data-save]').forEach((b) => (b.onclick = async () => {
    const sec = b.dataset.save;
    const v = formValues(el.querySelector(`[data-sec="${sec}"]`));
    if (sec === 'move' && v.move_date && s.move_date && v.move_date !== s.move_date && S.data.tasks.length) {
      const delta = diffDays(s.move_date, v.move_date);
      if (
        await confirmDialog(
          `Move day changes to ${fmtDateLong(v.move_date)} (${delta > 0 ? '+' : ''}${delta} days). Shift every task and event by the same amount?`,
          { ok: 'Shift everything', cancel: 'Only the date', title: 'Shift the plan?' },
        )
      ) {
        shiftAllTasks(delta).catch(() => {});
      }
    }
    if (sec === 'money') {
      if (!(Number(v.usd_to_eur) > 0)) return toast('The exchange rate must be a positive number.', { error: true });
    }
    saveSettings(v)
      .then(() => toast('Saved.'))
      .catch(() => {});
  }));

  const accessEl = el.querySelector('[data-access]');
  const loadAccess = () =>
    S.backend
      .listAccess(s.root_folder_id)
      .then((perms) => {
        accessEl.innerHTML = `<ul class="people">${perms
          .filter((p) => p.type !== 'anyone')
          .map((p) => `<li>${ICONS.user}<span>${esc(p.displayName || p.emailAddress)}<small>${esc(p.emailAddress || '')}</small></span><span class="tag">${esc(p.role === 'owner' ? 'Owner' : p.role === 'writer' ? 'Can edit' : p.role)}</span></li>`)
          .join('')}</ul>`;
      })
      .catch((e) => (accessEl.innerHTML = `<p class="muted small">${esc(e.message)}</p>`));
  loadAccess();
  el.querySelector('[data-share]').onclick = async () => {
    const email = el.querySelector('[data-share-email]').value.trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) return toast('Enter a valid email address.', { error: true });
    try {
      await S.backend.share(s.root_folder_id, email);
      toast(`Shared with ${email}.`);
      el.querySelector('[data-share-email]').value = '';
      loadAccess();
    } catch (e) {
      toast(e.message, { error: true });
    }
  };
  el.querySelector('[data-refresh]').onclick = () =>
    reload()
      .then(() => toast('Data reloaded.'))
      .catch((e) => toast(e.message, { error: true }));
  el.querySelector('[data-switch]').onclick = async () => {
    if (await confirmDialog(demo ? 'Erase the demo data and start again?' : 'Choose or create another planner? Your current one stays in Google Drive.', { ok: 'Continue' })) onSwitch();
  };
  el.querySelector('[data-signout]').onclick = onSignOut;
}
