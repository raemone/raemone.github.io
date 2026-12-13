import { assertEquals, assertRejects } from '@std/assert';
import { CalDavError, discover, parseMultistatus } from './caldav.ts';
import { calendarRoute, forgetDiscovery, parseRange } from './calendar.ts';
import { parseConfig } from './config.ts';
import { EXTRA_ICS_URL, fakeServer, ROOT } from './fixtures/caldav.ts';

const creds = { appleId: 'family@example.invalid', password: 'test-app-password' };
// calendarRoute talks to the real iCloud host name; point it at the fake server.
const viaFake = (server: ReturnType<typeof fakeServer>) => (url: string, init?: RequestInit) =>
  server.fetch(url.replace('https://caldav.icloud.com/', ROOT), init);
const RANGE = { start: '2027-03-14', end: '2027-03-21' };
const cfg = (extra: Record<string, unknown> = {}) =>
  parseConfig(JSON.stringify({
    tz: 'America/New_York',
    locale: 'en-US',
    calendars: [{ match: 'Calendar A', label: 'Family', emoji: '🏠' }],
    hiddenCalendars: ['calendar c'],
    ...extra,
  }));

Deno.test('discovery: principal, home on another host, calendars with events only', async () => {
  const server = fakeServer();
  const cals = await discover(server.fetch, creds, ROOT);
  assertEquals(cals.map((c) => [c.name, c.color]), [
    ['Calendar A', '#3B82F6'],
    ['Calendar B & Co', '#10B981'],
    ['Calendar C', '#000000'],
  ]);
  assertEquals(cals[0].url, 'https://p99-caldav.example.invalid/1234/calendars/home/');
  // Read-only: only PROPFIND, and every request carries the credentials.
  assertEquals(server.requests.every((r) => r.method === 'PROPFIND' && r.auth?.startsWith('Basic ')), true);
});

Deno.test('discovery follows a redirect and keeps the credentials', async () => {
  const server = fakeServer();
  const cals = await discover(server.fetch, creds, 'https://caldav.example.invalid/.well-known/caldav');
  assertEquals(cals.length, 3);
});

Deno.test('a wrong app-specific password says so', async () => {
  const server = fakeServer({ password: 'other' });
  await assertRejects(() => discover(server.fetch, creds, ROOT), CalDavError, 'app-specific password');
});

Deno.test('the calendar route: labels, hidden calendars, extra feeds, no URLs', async () => {
  forgetDiscovery();
  const server = fakeServer();
  const fetchFn = viaFake(server);
  const res = await calendarRoute(RANGE, cfg({ extraIcs: [{ url: EXTRA_ICS_URL, label: 'School', color: '#D97706' }] }), creds, fetchFn);

  assertEquals(res.calendars.map((c) => [c.label, c.color, c.emoji]), [
    ['Family', '#3B82F6', '🏠'],
    ['Calendar B & Co', '#10B981', ''],
    ['School', '#D97706', ''],
  ]);
  const titles = res.events.map((e) => e.title);
  assertEquals(titles.includes('Lesson (moved)'), true);
  assertEquals(titles.includes('Art & crafts'), true);
  assertEquals(titles.includes('No school'), true);
  assertEquals(res.partial, false);

  const json = JSON.stringify(res);
  assertEquals(json.includes('example.invalid/'), false, 'no server or feed URLs');
  assertEquals(json.includes('Calendar C'), false, 'hidden calendars never appear');
  assertEquals(json.includes('Calendar A'), false, 'renamed calendars show only their label');
  // Every event's calendar is in the list.
  const ids = new Set(res.calendars.map((c) => c.id));
  assertEquals(res.events.every((e) => ids.has(e.calendarId)), true);
  // Read-only: only PROPFIND, REPORT and GET.
  assertEquals(server.requests.every((r) => ['PROPFIND', 'REPORT', 'GET'].includes(r.method)), true);
});

Deno.test('one failing calendar: the rest still show, marked partial', async () => {
  forgetDiscovery();
  const server = fakeServer({ failCalendar: '/kids/' });
  const fetchFn = viaFake(server);
  const res = await calendarRoute(RANGE, cfg(), creds, fetchFn);
  assertEquals(res.partial, true);
  assertEquals(res.events.some((e) => e.title === 'Lesson'), true);
});

Deno.test('everything failing is an error, so the screen keeps its last good copy', async () => {
  forgetDiscovery();
  const server = fakeServer({ failAll: true });
  const fetchFn = viaFake(server);
  await assertRejects(() => calendarRoute(RANGE, cfg(), creds, fetchFn), CalDavError);
});

Deno.test('discovery is cached between requests', async () => {
  forgetDiscovery();
  const server = fakeServer();
  const fetchFn = viaFake(server);
  await calendarRoute(RANGE, cfg(), creds, fetchFn);
  const first = server.requests.filter((r) => r.method === 'PROPFIND').length;
  await calendarRoute({ start: '2027-03-21', end: '2027-03-28' }, cfg(), creds, fetchFn);
  assertEquals(server.requests.filter((r) => r.method === 'PROPFIND').length, first);
});

Deno.test('range validation', () => {
  const p = (q: string) => () => parseRange(new URLSearchParams(q));
  assertEquals(parseRange(new URLSearchParams('start=2027-03-14&end=2027-03-21')), RANGE);
  for (const bad of ['', 'start=2027-03-14', 'start=2027-03-14&end=2027-03-14', 'start=2027-01-01&end=2027-03-01', 'start=14/03/2027&end=2027-03-21']) {
    let threw = false;
    try {
      p(bad)();
    } catch {
      threw = true;
    }
    assertEquals(threw, true, bad);
  }
});

Deno.test('multistatus: only 200 properties count', () => {
  const r = parseMultistatus(`<?xml version="1.0"?><d:multistatus xmlns:d="DAV:"><d:response><d:href>/a/</d:href>
    <d:propstat><d:prop><d:displayname>A</d:displayname></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat>
    <d:propstat><d:prop><d:getetag/></d:prop><d:status>HTTP/1.1 404 Not Found</d:status></d:propstat>
  </d:response></d:multistatus>`);
  assertEquals(r[0].href, '/a/');
  assertEquals(Object.keys(r[0].props), ['displayname']);
});
