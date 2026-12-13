import { assertEquals, assertThrows } from '@std/assert';
import { ConfigError, parseConfig, publicConfig } from './config.ts';

// Synthetic settings only: no real calendar names or links.
const FULL = {
  tz: 'Europe/Paris',
  locale: 'fr-FR',
  weekStartsOn: 1,
  timeFormat: '24h',
  calendars: [{ match: 'Calendar A', label: 'Family', emoji: '🏠' }],
  hiddenCalendars: ['Calendar B'],
  extraIcs: [{ url: 'webcal://example.invalid/feed.ics', label: 'School', color: '#10B981' }],
  idleToPhotosMinutes: 15,
  night: { start: '21:00', end: '06:30' },
};

Deno.test('parses a full config', () => {
  const c = parseConfig(JSON.stringify(FULL));
  assertEquals(c.tz, 'Europe/Paris');
  assertEquals(c.weekStartsOn, 1);
  assertEquals(c.timeFormat, '24h');
  assertEquals(c.extraIcs[0].url, 'https://example.invalid/feed.ics');
  assertEquals(c.night, { start: '21:00', end: '06:30' });
});

Deno.test('fills the documented defaults', () => {
  const c = parseConfig(JSON.stringify({ tz: 'America/New_York', locale: 'en-US' }));
  assertEquals(c.weekStartsOn, 0);
  assertEquals(c.timeFormat, '12h');
  assertEquals(c.idleToPhotosMinutes, 10);
  assertEquals(c.night, null);
  assertEquals(c.calendars, []);
  assertEquals(c.extraIcs, []);
});

Deno.test('time zone and locale have no default', () => {
  assertThrows(() => parseConfig(undefined), ConfigError, 'not set');
  assertThrows(() => parseConfig('{'), ConfigError, 'JSON');
  assertThrows(() => parseConfig(JSON.stringify({ locale: 'en-US' })), ConfigError, 'tz');
  assertThrows(() => parseConfig(JSON.stringify({ tz: 'Mars/Olympus', locale: 'en-US' })), ConfigError, 'tz');
  assertThrows(() => parseConfig(JSON.stringify({ tz: 'Europe/Paris' })), ConfigError, 'locale');
});

Deno.test('rejects bad values', () => {
  const base = { tz: 'Europe/Paris', locale: 'fr-FR' };
  const bad = [
    { weekStartsOn: 7 },
    { timeFormat: '13h' },
    { idleToPhotosMinutes: 0 },
    { night: { start: '9pm', end: '06:30' } },
    { calendars: [{ label: 'no match' }] },
    { hiddenCalendars: 'Calendar B' },
    { extraIcs: [{ url: 'http://example.invalid/a.ics', label: 'x' }] },
    { extraIcs: [{ url: 'https://example.invalid/a.ics', label: 'x', color: 'green' }] },
  ];
  for (const extra of bad) assertThrows(() => parseConfig(JSON.stringify({ ...base, ...extra })), ConfigError);
});

Deno.test('the public config leaves out calendar names and ICS links', () => {
  const pub = publicConfig(parseConfig(JSON.stringify(FULL)));
  const text = JSON.stringify(pub);
  assertEquals(text.includes('Calendar A'), false);
  assertEquals(text.includes('Calendar B'), false);
  assertEquals(text.includes('example.invalid'), false);
  assertEquals(Object.keys(pub).sort(), ['idleToPhotosMinutes', 'locale', 'night', 'timeFormat', 'tz', 'weekStartsOn']);
});
