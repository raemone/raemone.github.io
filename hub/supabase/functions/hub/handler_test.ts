import { assertEquals, assertMatch } from '@std/assert';
import { type Env, handle, routeOf, sameText } from './handler.ts';

const TOKEN = 'test-token-0123456789abcdefghijklmnopqrstuvwxyz';
const CONFIG = JSON.stringify({ tz: 'Europe/Paris', locale: 'en-GB', extraIcs: [{ url: 'https://example.invalid/x.ics', label: 'School' }] });
const env: Env = (name) => ({ HUB_KIOSK_TOKEN: TOKEN, HUB_CONFIG: CONFIG } as Record<string, string>)[name];
const BASE = 'http://localhost/functions/v1/hub';

function req(path: string, init: RequestInit & { token?: string; origin?: string } = {}) {
  const headers = new Headers(init.headers);
  if (init.token) headers.set('authorization', `Bearer ${init.token}`);
  if (init.origin) headers.set('origin', init.origin);
  return new Request(BASE + path, { ...init, headers });
}

// The test runner flags console.error output as noise; keep /log quiet here.
function quietly<T>(fn: () => Promise<T>) {
  const original = console.error;
  console.error = () => {};
  return fn().finally(() => (console.error = original));
}

Deno.test('routeOf finds the route after /hub', () => {
  assertEquals(routeOf('/functions/v1/hub'), '');
  assertEquals(routeOf('/hub/config'), 'config');
  assertEquals(routeOf('/functions/v1/hub/health/'), 'health');
  assertEquals(routeOf('/other'), null);
});

Deno.test('sameText', () => {
  assertEquals(sameText('abc', 'abc'), true);
  assertEquals(sameText('abc', 'abd'), false);
  assertEquals(sameText('abc', 'abcd'), false);
  assertEquals(sameText('', ''), true);
});

Deno.test('/health needs no token', async () => {
  const res = await handle(req('/health'), env);
  assertEquals(res.status, 200);
  assertEquals((await res.json()).ok, true);
});

Deno.test('/config needs the kiosk token', async () => {
  assertEquals((await handle(req('/config'), env)).status, 401);
  assertEquals((await handle(req('/config', { token: 'wrong' }), env)).status, 401);
  const res = await handle(req('/config', { token: TOKEN }), env);
  assertEquals(res.status, 200);
  assertEquals(res.headers.get('cache-control'), 'private, no-store');
  const body = await res.json();
  assertEquals(body.tz, 'Europe/Paris');
  assertEquals(JSON.stringify(body).includes('example.invalid'), false);
});

Deno.test('a missing or short secret refuses everyone', async () => {
  const noSecret: Env = (n) => (n === 'HUB_CONFIG' ? CONFIG : undefined);
  assertEquals((await handle(req('/config', { token: '' }), noSecret)).status, 503);
  const short: Env = (n) => (n === 'HUB_KIOSK_TOKEN' ? 'short' : CONFIG);
  assertEquals((await handle(req('/config', { token: 'short' }), short)).status, 503);
});

Deno.test('a broken HUB_CONFIG says what is wrong', async () => {
  const broken: Env = (n) => (n === 'HUB_KIOSK_TOKEN' ? TOKEN : '{"tz":"Europe/Paris"}');
  const res = await handle(req('/config', { token: TOKEN }), broken);
  assertEquals(res.status, 503);
  assertMatch((await res.json()).error, /locale/);
});

Deno.test('/log takes a client error', async () => {
  const body = JSON.stringify({ message: 'boom', stack: 'at x', ua: 'test' });
  const res = await quietly(() => handle(req('/log', { method: 'POST', body, token: TOKEN }), env));
  assertEquals(res.status, 204);
  assertEquals((await handle(req('/log', { method: 'POST', body }), env)).status, 401);
  assertEquals((await handle(req('/log', { method: 'POST', body: 'x'.repeat(20_000), token: TOKEN }), env)).status, 413);
});

Deno.test('unknown routes are 404, after the token check', async () => {
  assertEquals((await handle(req('/nope'), env)).status, 401);
  assertEquals((await handle(req('/nope', { token: TOKEN }), env)).status, 404);
});

Deno.test('CORS allows the site and localhost only', async () => {
  const allowed = async (origin: string) =>
    (await handle(req('/config', { method: 'OPTIONS', origin }), env)).headers.get('access-control-allow-origin');
  assertEquals(await allowed('https://raemone.github.io'), 'https://raemone.github.io');
  assertEquals(await allowed('http://localhost:8765'), 'http://localhost:8765');
  assertEquals(await allowed('https://evil.example'), 'https://raemone.github.io');
});

Deno.test('/calendar: token, range, secrets and a full answer', async () => {
  const { fakeServer, ROOT } = await import('./fixtures/caldav.ts');
  const { forgetDiscovery } = await import('./calendar.ts');
  forgetDiscovery();
  const server = fakeServer();
  const fetchFn = (url: string, init?: RequestInit) => server.fetch(url.replace('https://caldav.icloud.com/', ROOT), init);
  const full: Env = (n) => ({
    HUB_KIOSK_TOKEN: TOKEN,
    HUB_CONFIG: JSON.stringify({ tz: 'America/New_York', locale: 'en-US' }),
    ICLOUD_APPLE_ID: 'family@example.invalid',
    ICLOUD_APP_PASSWORD: 'test-app-password',
  } as Record<string, string>)[n];
  const q = '/calendar?start=2027-03-14&end=2027-03-21';

  assertEquals((await handle(req(q), full, fetchFn)).status, 401);
  assertEquals((await handle(req('/calendar?start=2027-03-14', { token: TOKEN }), full, fetchFn)).status, 400);
  const noSecrets: Env = (n) => (n === 'ICLOUD_APPLE_ID' || n === 'ICLOUD_APP_PASSWORD' ? undefined : full(n));
  assertEquals((await handle(req(q, { token: TOKEN }), noSecrets, fetchFn)).status, 503, 'no iCloud secrets, no extra feeds');

  const res = await handle(req(q, { token: TOKEN }), full, fetchFn);
  assertEquals(res.status, 200);
  assertEquals(res.headers.get('cache-control'), 'private, no-store');
  const body = await res.json();
  assertEquals(body.tz, 'America/New_York');
  assertEquals(body.events.length > 0, true);
  assertEquals(JSON.stringify(body).includes('example.invalid/'), false);
});
