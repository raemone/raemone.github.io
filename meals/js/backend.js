// Where the data lives. Two backends with the same shape:
//   Supabase: the real family app; sign-in required, rules enforced by the database.
//   Demo (?demo): everything in this browser's localStorage, with a pretend family.
import { CONFIG, isDemo } from './config.js';

export const TABLES = {
  members: 'id',
  recipes: 'id',
  cooks: 'id',
  plan: 'day',
  shopping: 'week',
  settings: 'key',
  suggestions: 'id',
  votes: 'suggestion_id,member_id',
};

const slug = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
export const kidLogin = (name) => `${slug(name)}@${CONFIG.KID_DOMAIN}`;

export class BackendError extends Error {}

// ---------------------------------------------------------------- Supabase
function supabaseBackend() {
  const client = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'meals-auth' },
  });

  const check = ({ data, error }) => {
    if (error) throw new BackendError(error.message);
    return data;
  };

  async function family(action, payload = {}) {
    const { data } = await client.auth.getSession();
    const token = data.session?.access_token || CONFIG.SUPABASE_KEY;
    let res;
    try {
      res = await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/family`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: CONFIG.SUPABASE_KEY, Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action, ...payload }),
      });
    } catch {
      throw new BackendError('No connection. Check your internet and try again.');
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new BackendError(body.error || `Something went wrong (${res.status})`);
    return body;
  }

  return {
    demo: false,
    async currentMember() {
      const { data } = await client.auth.getSession();
      const uid = data.session?.user?.id;
      if (!uid) return null;
      const me = check(await client.from('members').select('*').eq('user_id', uid).maybeSingle());
      if (!me) {
        await client.auth.signOut();
        return null;
      }
      return me;
    },
    async signIn(login, password) {
      const email = login.includes('@') ? login.trim().toLowerCase() : kidLogin(login);
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw new BackendError(/invalid/i.test(error.message) ? 'Name or password not right. Try again!' : error.message);
    },
    signOut: () => client.auth.signOut(),
    status: () => family('status'),
    setup: (p) => family('setup', p),
    family,
    async loadAll() {
      const names = Object.keys(TABLES);
      const results = await Promise.all(names.map((t) => client.from(t).select('*')));
      return Object.fromEntries(names.map((t, i) => [t, check(results[i]) || []]));
    },
    async upsert(table, rows) {
      // A vote can't be updated (only added or removed), so a repeated vote is skipped.
      check(await client.from(table).upsert(rows, { onConflict: TABLES[table], ignoreDuplicates: table === 'votes' }));
    },
    async remove(table, match) {
      check(await client.from(table).delete().match(match));
    },
    async updateEmoji(memberId, emoji) {
      check(await client.from('members').update({ emoji }).eq('id', memberId));
    },
  };
}

// ---------------------------------------------------------------- Demo
const DEMO_KEY = 'meals-demo-v3';
const DEMO_FAMILY = [
  { id: 'demo-papa', name: 'Papa', role: 'parent', login: 'papa@example.com', emoji: '👨‍🍳' },
  { id: 'demo-maman', name: 'Maman', role: 'parent', login: 'maman@example.com', emoji: '👩‍🍳' },
  { id: 'demo-lea', name: 'Léa', role: 'kid', login: kidLogin('Léa'), emoji: '🦄' },
  { id: 'demo-tom', name: 'Tom', role: 'kid', login: kidLogin('Tom'), emoji: '🦖' },
];

function demoBackend() {
  const read = () => JSON.parse(localStorage.getItem(DEMO_KEY) || 'null') || { me: null, tables: { members: DEMO_FAMILY } };
  const write = (d) => localStorage.setItem(DEMO_KEY, JSON.stringify(d));
  const keyOf = (table, row) => TABLES[table].split(',').map((k) => row[k]).join('|');
  const tick = () => new Promise((r) => setTimeout(r, 0));
  return {
    demo: true,
    async currentMember() {
      const d = read();
      return d.tables.members.find((m) => m.id === d.me) || null;
    },
    async signIn(memberId) {
      const d = read();
      d.me = memberId;
      write(d);
    },
    async signOut() {
      const d = read();
      d.me = null;
      write(d);
    },
    status: async () => ({ setup_needed: false }),
    async family(action, p) {
      const d = read();
      if (action === 'add') {
        const login = p.role === 'parent' ? p.email : kidLogin(p.name);
        if (d.tables.members.some((m) => m.login === login)) throw new BackendError('Someone in the family already has that name');
        const member = { id: crypto.randomUUID(), name: p.name, role: p.role, login, emoji: p.emoji || '🙂' };
        d.tables.members.push(member);
        write(d);
        return { member };
      }
      if (action === 'remove') {
        d.tables.members = d.tables.members.filter((m) => m.id !== p.member_id);
        write(d);
      }
      return { ok: true };
    },
    async loadAll() {
      await tick();
      const d = read();
      return Object.fromEntries(Object.keys(TABLES).map((t) => [t, structuredClone(d.tables[t] || [])]));
    },
    async upsert(table, rows) {
      const d = read();
      const list = (d.tables[table] ||= []);
      for (const r of [].concat(rows)) {
        const i = list.findIndex((x) => keyOf(table, x) === keyOf(table, r));
        if (i >= 0) list[i] = { ...list[i], ...r };
        else list.push(r);
      }
      write(d);
    },
    async remove(table, match) {
      const d = read();
      d.tables[table] = (d.tables[table] || []).filter((r) => !Object.entries(match).every(([k, v]) => r[k] === v));
      write(d);
    },
    async updateEmoji(memberId, emoji) {
      const d = read();
      const m = d.tables.members.find((x) => x.id === memberId);
      if (m) m.emoji = emoji;
      write(d);
    },
    reset() {
      localStorage.removeItem(DEMO_KEY);
    },
    family_members: DEMO_FAMILY,
  };
}

export const createBackend = () => (isDemo() ? demoBackend() : supabaseBackend());
