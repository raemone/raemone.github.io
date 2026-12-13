// Family accounts for the meal app. The only way an account is ever created:
// the database refuses every other sign-up (see the only_invited_signups
// trigger).
//
//   status        anyone            { setup_needed }
//   setup         anyone + code     first parent, only while the family is empty
//   add           parents           add a parent (email) or a kid (first name)
//   set_password  parents, or self  change a password
//   remove        parents           remove someone (not yourself)
//   reset         anyone + code     remove every account, for when no parent
//                                   can sign in; then `setup` works again
//
// Secrets: FAMILY_SETUP_CODE (set in the Supabase dashboard; needed for the
// first sign-in and for a reset). SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
// are provided by Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';

const ALLOWED_ORIGINS = new Set(['https://raemone.github.io', 'http://localhost:8765']);
// Kids sign in with their first name; their account email is made up from it
// and can never receive mail (.invalid is a reserved name), so nobody can
// reset a kid's password by email. Must match KID_DOMAIN in meals/js/config.js.
const KID_DOMAIN = 'kids.meals.invalid';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const kidLogin = (name: string) => `${slug(name)}@${KID_DOMAIN}`;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function text(v: unknown, field: string, max: number): string {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!s || s.length > max) throw new HttpError(400, `Please check the ${field}`);
  return s;
}

function password(v: unknown): string {
  if (typeof v !== 'string' || v.length < 8 || v.length > 72) {
    throw new HttpError(400, 'Passwords need at least 8 characters');
  }
  return v;
}

function sameText(a: string, b: string) {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

function checkSetupCode(code: unknown) {
  const secret = Deno.env.get('FAMILY_SETUP_CODE');
  if (!secret) throw new HttpError(503, 'The setup code isn’t in Supabase. Add FAMILY_SETUP_CODE under Edge Functions → Secrets, then try again.');
  if (typeof code !== 'string' || !sameText(code.trim(), secret.trim())) throw new HttpError(403, 'That setup code is not right');
}

async function memberCount() {
  const { count, error } = await admin.from('members').select('id', { count: 'exact', head: true });
  if (error) throw error;
  return count ?? 0;
}

async function caller(req: Request) {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data, error } = token ? await admin.auth.getUser(token) : { data: { user: null }, error: null };
  if (error || !data.user) throw new HttpError(401, 'Please sign in again');
  const { data: me } = await admin.from('members').select('id, role, user_id').eq('user_id', data.user.id).maybeSingle();
  if (!me) throw new HttpError(403, 'Not part of the family');
  return me;
}

async function createAccount(name: string, role: 'parent' | 'kid', login: string, pwd: string, emoji: string) {
  if (!slug(login.split('@')[0])) throw new HttpError(400, 'Please check the name');
  // Reserve the login and open the sign-up gate for one minute.
  const { data: row, error } = await admin
    .from('members')
    .insert({ name, role, login, emoji, invite_until: new Date(Date.now() + 60_000).toISOString() })
    .select('id')
    .single();
  if (error) {
    if (error.code === '23505') throw new HttpError(409, role === 'kid' ? 'Someone in the family already has that name' : 'That email is already in the family');
    throw error;
  }
  const { data: created, error: authError } = await admin.auth.admin.createUser({ email: login, password: pwd, email_confirm: true });
  if (authError || !created.user) {
    await admin.from('members').delete().eq('id', row.id);
    throw new HttpError(400, authError?.message ?? 'Could not create the account');
  }
  const { data: member, error: linkError } = await admin
    .from('members')
    .update({ user_id: created.user.id, invite_until: null })
    .eq('id', row.id)
    .select('id, name, role, login, emoji, user_id')
    .single();
  if (linkError) throw linkError;
  return member;
}

async function handle(req: Request, body: Record<string, unknown>) {
  switch (body.action) {
    case 'status':
      return { setup_needed: (await memberCount()) === 0 };

    case 'setup': {
      checkSetupCode(body.code);
      if ((await memberCount()) > 0) throw new HttpError(409, 'The family is already set up: sign in instead');
      const email = text(body.email, 'email', 200).toLowerCase();
      if (!EMAIL.test(email)) throw new HttpError(400, 'Please check the email');
      return { member: await createAccount(text(body.name, 'name', 40), 'parent', email, password(body.password), '👨‍🍳') };
    }

    case 'add': {
      const me = await caller(req);
      if (me.role !== 'parent') throw new HttpError(403, 'Only parents can add people');
      const name = text(body.name, 'name', 40);
      const role = body.role === 'parent' ? 'parent' : 'kid';
      let login = kidLogin(name);
      if (role === 'parent') {
        login = text(body.email, 'email', 200).toLowerCase();
        if (!EMAIL.test(login) || login.endsWith('@' + KID_DOMAIN)) throw new HttpError(400, 'Please check the email');
      }
      const emoji = typeof body.emoji === 'string' && body.emoji.length <= 16 ? body.emoji : '🙂';
      return { member: await createAccount(name, role, login, password(body.password), emoji) };
    }

    case 'set_password': {
      const me = await caller(req);
      const id = text(body.member_id, 'person', 64);
      if (me.role !== 'parent' && me.id !== id) throw new HttpError(403, 'Only parents can change someone else’s password');
      const { data: target } = await admin.from('members').select('user_id').eq('id', id).maybeSingle();
      if (!target?.user_id) throw new HttpError(404, 'No such person');
      const { error } = await admin.auth.admin.updateUserById(target.user_id, { password: password(body.password) });
      if (error) throw new HttpError(400, error.message);
      return { ok: true };
    }

    case 'remove': {
      const me = await caller(req);
      if (me.role !== 'parent') throw new HttpError(403, 'Only parents can remove people');
      const id = text(body.member_id, 'person', 64);
      if (id === me.id) throw new HttpError(400, 'You cannot remove yourself');
      const { data: target } = await admin.from('members').select('user_id').eq('id', id).maybeSingle();
      if (!target) throw new HttpError(404, 'No such person');
      if (target.user_id) {
        const { error } = await admin.auth.admin.deleteUser(target.user_id);
        if (error) throw new HttpError(400, error.message);
      }
      await admin.from('members').delete().eq('id', id);
      return { ok: true };
    }

    case 'reset': {
      checkSetupCode(body.code);
      // Every account goes. Recipes, the plan, the shopping list, settings and
      // ratings stay (ratings lose their author's name); ideas and votes go
      // with the people who made them.
      const { data: people, error } = await admin.from('members').select('id, user_id');
      if (error) throw error;
      for (const p of people ?? []) {
        if (p.user_id) {
          const { error: authError } = await admin.auth.admin.deleteUser(p.user_id);
          if (authError && authError.status !== 404) throw new HttpError(400, authError.message);
        }
        const { error: rowError } = await admin.from('members').delete().eq('id', p.id);
        if (rowError) throw rowError;
      }
      return { ok: true, removed: people?.length ?? 0 };
    }

    default:
      throw new HttpError(400, 'Unknown action');
  }
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin') ?? '';
  const headers = {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.has(origin) ? origin : 'https://raemone.github.io',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
    'Content-Type': 'application/json',
  };
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'POST only' }), { status: 405, headers });
  try {
    const body = await req.json().catch(() => ({}));
    return new Response(JSON.stringify(await handle(req, body)), { headers });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status === 500) console.error(e);
    const message = e instanceof HttpError ? e.message : 'Something went wrong';
    return new Response(JSON.stringify({ error: message }), { status, headers });
  }
});
