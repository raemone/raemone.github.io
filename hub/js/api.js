// Talks to the `hub` edge function, keeps the last good answer per route in
// localStorage, and falls back to sample data where nothing live exists yet.
//
// Sample data is used when:
//   - the page is opened with ?mock (development, screenshots), or
//   - the screen isn't paired yet, or
//   - the route isn't built yet (see LIVE_ROUTES).

export const FUNCTION_URL = 'https://mamjhyelhyvauymohnbf.supabase.co/functions/v1/hub';

// Routes the function serves today. Each milestone adds its own: calendar (M1), photos (M2), menus (M3).
const LIVE_ROUTES = new Set(['health', 'config']);

const TOKEN_KEY = 'hub.token';
const CACHE_PREFIX = 'hub.cache.';
const TIMEOUT_MS = 20000;

const params = new URLSearchParams(location.search);
export const isMock = params.has('mock');

function storageGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storageSet(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage full or blocked: the screen still works, it just won't remember.
  }
}

/**
 * Pairing: opening the Home Screen app at …/hub/#pair=<token> stores the token
 * and takes it out of the address. Returns true when a token was just stored.
 */
export function pairFromHash() {
  const m = location.hash.match(/[#&]pair=([^&]+)/);
  if (!m) return false;
  const token = decodeURIComponent(m[1]).trim();
  if (token) storageSet(TOKEN_KEY, token);
  history.replaceState(null, '', location.pathname + location.search);
  return Boolean(token);
}

export function isPaired() {
  return Boolean(storageGet(TOKEN_KEY));
}

export function forgetPairing() {
  storageSet(TOKEN_KEY, null);
}

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function request(route, options) {
  const opts = options || {};
  const url = new URL(`${FUNCTION_URL}/${route}`);
  if (opts.query) for (const k of Object.keys(opts.query)) url.searchParams.set(k, opts.query[k]);
  const headers = { Authorization: `Bearer ${storageGet(TOKEN_KEY) || ''}` };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';

  // AbortSignal.timeout() is Safari 16+, so time out by hand.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url.toString(), {
      method: opts.body !== undefined ? 'POST' : 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store',
      signal: controller.signal,
    });
    if (res.status === 204) return null;
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new ApiError(res.status, (data && data.error) || `HTTP ${res.status}`);
    return data;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(0, e && e.name === 'AbortError' ? 'Timed out' : 'Network error');
  } finally {
    clearTimeout(timer);
  }
}

function cacheKey(route, query) {
  return CACHE_PREFIX + route + (query ? '?' + new URLSearchParams(query).toString() : '');
}

/** The last good answer for this route, as { data, at } (ms), or null. */
export function cached(route, query) {
  const raw = storageGet(cacheKey(route, query));
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

let mockModule = null;
async function sample(route, query, ctx) {
  // Loaded only when needed, so a paired screen with live data never downloads it.
  if (!mockModule) mockModule = await import('./mock.js');
  return mockModule.sample(route, query || {}, ctx);
}

/** True when this route is answered from sample data rather than the function. */
export function usesSample(route) {
  return isMock || !isPaired() || !LIVE_ROUTES.has(route);
}

/**
 * Loads a route. Resolves to { data, at, source, error }:
 *   source 'live'   fresh from the function
 *   source 'cache'  the function failed; this is the last good answer (error says why)
 *   source 'sample' sample data
 * Rejects only when the function failed and nothing was cached.
 */
export async function load(route, query, ctx) {
  if (usesSample(route)) return { data: await sample(route, query, ctx), at: Date.now(), source: 'sample', error: null };
  try {
    const data = await request(route, { query });
    const entry = { data, at: Date.now() };
    storageSet(cacheKey(route, query), JSON.stringify(entry));
    return { data, at: entry.at, source: 'live', error: null };
  } catch (e) {
    const last = cached(route, query);
    if (last) return { data: last.data, at: last.at, source: 'cache', error: e };
    throw e;
  }
}

/** Sends a client error to the function's logs. Never throws. */
export function postLog(entry) {
  if (isMock || !isPaired()) return Promise.resolve();
  return request('log', { body: entry }).catch(() => {});
}
