// The Family Hub's backend: one edge function, `hub`, in the family-meals
// Supabase project. The screen at https://raemone.github.io/hub/ is its only
// client. See hub/PLAN.md §2.
//
//   GET  /hub/health    anyone      { ok, version }
//   GET  /hub/config    kiosk       display settings from HUB_CONFIG (no calendar names, no links)
//   GET  /hub/calendar  kiosk       ?start=YYYY-MM-DD&end=YYYY-MM-DD (end exclusive): events from
//                                   iCloud (CalDAV) and HUB_CONFIG.extraIcs, in the family's zone
//   POST /hub/log       kiosk       a client error, written to the function's logs
//
// Coming in later milestones: /photos (M2), /menus (M3).
//
// Every route but /health needs `Authorization: Bearer <HUB_KIOSK_TOKEN>`.
// Deployed with --no-verify-jwt: the token check here replaces Supabase's.
// index.ts is the entry point; this file is the logic, so tests can import it
// without starting a server.
//
// Secrets (Supabase → Edge Functions → Secrets): HUB_KIOSK_TOKEN, HUB_CONFIG,
// ICLOUD_APPLE_ID, ICLOUD_APP_PASSWORD.
import { CalDavError, type Fetch } from './caldav.ts';
import { calendarRoute, parseRange, RangeError400 } from './calendar.ts';
import { ConfigError, parseConfig, publicConfig } from './config.ts';

export const VERSION = 'm1';

const SITE = 'https://raemone.github.io';
// Local static servers for development (hub/e2e/serve.mjs uses port 8765).
const DEV_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export type Env = (name: string) => string | undefined;

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Constant-time string comparison (same as sameText in meals/supabase/functions/family). */
export function sameText(a: string, b: string) {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

function corsHeaders(origin: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin === SITE || DEV_ORIGIN.test(origin) ? origin : SITE,
    'Access-Control-Allow-Headers': 'authorization, content-type, x-client-info, apikey',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

/** The route after /hub: "/functions/v1/hub/config" and "/hub/config" both give "config". */
export function routeOf(pathname: string) {
  const m = pathname.match(/\/hub(?:\/([^/]*))?\/?$/);
  return m ? (m[1] ?? '') : null;
}

function checkKiosk(req: Request, env: Env) {
  const secret = (env('HUB_KIOSK_TOKEN') ?? '').trim();
  // Refuse everything rather than accept everyone if the secret is missing or weak.
  if (secret.length < 32) throw new HttpError(503, 'HUB_KIOSK_TOKEN is not set (or shorter than 32 characters)');
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!token || !sameText(token, secret)) throw new HttpError(401, 'This screen is not paired');
}

function loadConfig(env: Env) {
  try {
    return parseConfig(env('HUB_CONFIG'));
  } catch (e) {
    if (e instanceof ConfigError) throw new HttpError(503, e.message);
    throw e;
  }
}

const LOG_MAX = 4000;

async function readLog(req: Request) {
  const raw = await req.text();
  if (raw.length > 16_000) throw new HttpError(413, 'Log entry too large');
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new HttpError(400, 'Log entry must be JSON');
  }
  const pick = (k: string) => (typeof body?.[k] === 'string' ? (body[k] as string).slice(0, LOG_MAX) : undefined);
  return {
    level: pick('level') === 'warn' ? 'warn' : 'error',
    message: pick('message') ?? '(no message)',
    stack: pick('stack'),
    source: pick('source'),
    version: pick('version'),
    ua: pick('ua'),
    at: pick('at'),
  };
}

async function route(req: Request, env: Env, fetchFn: Fetch): Promise<unknown> {
  const url = new URL(req.url);
  const name = routeOf(url.pathname);
  if (name === null) throw new HttpError(404, 'Not found');

  if (name === '' || name === 'health') {
    if (req.method !== 'GET') throw new HttpError(405, 'GET only');
    return { ok: true, version: VERSION, time: new Date().toISOString() };
  }

  checkKiosk(req, env);

  switch (name) {
    case 'config':
      if (req.method !== 'GET') throw new HttpError(405, 'GET only');
      return publicConfig(loadConfig(env));
    case 'calendar': {
      if (req.method !== 'GET') throw new HttpError(405, 'GET only');
      const cfg = loadConfig(env);
      let range;
      try {
        range = parseRange(url.searchParams);
      } catch (e) {
        if (e instanceof RangeError400) throw new HttpError(400, e.message);
        throw e;
      }
      const appleId = (env('ICLOUD_APPLE_ID') ?? '').trim();
      const password = (env('ICLOUD_APP_PASSWORD') ?? '').trim();
      const creds = appleId && password ? { appleId, password } : null;
      if (!creds && !cfg.extraIcs.length) {
        throw new HttpError(503, 'ICLOUD_APPLE_ID and ICLOUD_APP_PASSWORD are not set');
      }
      try {
        return await calendarRoute(range, cfg, creds, fetchFn);
      } catch (e) {
        if (e instanceof CalDavError) throw new HttpError(e.status, e.message);
        console.error('[hub calendar]', e);
        throw new HttpError(502, 'Couldn’t read the calendars right now');
      }
    }
    case 'log': {
      if (req.method !== 'POST') throw new HttpError(405, 'POST only');
      const entry = await readLog(req);
      console.error('[hub client]', JSON.stringify(entry));
      return null;
    }
    default:
      throw new HttpError(404, 'Not found');
  }
}

export async function handle(req: Request, env: Env, fetchFn: Fetch = fetch): Promise<Response> {
  const headers: Record<string, string> = {
    ...corsHeaders(req.headers.get('origin') ?? ''),
    'Content-Type': 'application/json',
    'Cache-Control': 'private, no-store',
  };
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  try {
    const result = await route(req, env, fetchFn);
    if (result === null) return new Response(null, { status: 204, headers });
    return new Response(JSON.stringify(result), { headers });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status === 500) console.error(e);
    const message = e instanceof HttpError ? e.message : 'Something went wrong';
    return new Response(JSON.stringify({ error: message }), { status, headers });
  }
}
