import { assertEquals } from '@std/assert';
import { expandCalendar } from './expand.ts';
import { isoInZone, wallToMs } from './zone.ts';
import week from './fixtures/week.ts';
import dst from './fixtures/dst.ts';

const NY = 'America/New_York';
const PARIS = 'Europe/Paris';

const brief = (evs: ReturnType<typeof expandCalendar>) =>
  evs.map((e) => `${e.start} ${e.end} ${e.title}`).sort();

Deno.test('the acceptance week (US, the week clocks spring forward)', () => {
  const evs = expandCalendar(week, 'c1', { start: '2027-03-14', end: '2027-03-21', tz: NY });
  assertEquals(brief(evs), [
    // Paris is still on winter time (UTC+1) while New York is on summer time (UTC-4).
    '2027-03-16T15:00:00-04:00 2027-03-16T15:30:00-04:00 Call abroad',
    // All-day and multi-day: dates, end exclusive.
    '2027-03-17 2027-03-18 Day off',
    '2027-03-18 2027-03-21 Trip',
    // Monday the 15th was deleted; Wednesday the 17th moved to Thursday at 4 pm.
    '2027-03-18T16:00:00-04:00 2027-03-18T16:45:00-04:00 Lesson (moved)',
    '2027-03-19T08:00:00-04:00 2027-03-19T08:30:00-04:00 Floating breakfast',
    '2027-03-19T17:30:00-04:00 2027-03-19T18:15:00-04:00 Lesson',
  ]);
  const moved = evs.find((e) => e.title === 'Lesson (moved)')!;
  assertEquals(moved.id, 'lesson@example.invalid#2027-03-17T17:30:00');
  assertEquals(moved.location, 'Room 2');
  assertEquals(evs.every((e) => e.calendarId === 'c1'), true);
});

Deno.test('the week before keeps winter time', () => {
  const evs = expandCalendar(week, 'c1', { start: '2027-03-07', end: '2027-03-14', tz: NY });
  assertEquals(brief(evs).filter((s) => s.endsWith(' Lesson')), [
    '2027-03-08T17:30:00-05:00 2027-03-08T18:15:00-05:00 Lesson',
    '2027-03-10T17:30:00-05:00 2027-03-10T18:15:00-05:00 Lesson',
    '2027-03-12T17:30:00-05:00 2027-03-12T18:15:00-05:00 Lesson',
  ]);
});

Deno.test('cancelled events and events outside the range never appear', () => {
  const evs = expandCalendar(week, 'c1', { start: '2027-03-14', end: '2027-03-21', tz: NY });
  assertEquals(evs.some((e) => e.title === 'Cancelled meeting'), false);
  assertEquals(evs.some((e) => e.title === 'Next month'), false);
});

Deno.test('a multi-day event shows on a range that starts in its middle', () => {
  const evs = expandCalendar(week, 'c1', { start: '2027-03-19', end: '2027-03-20', tz: NY });
  assertEquals(evs.some((e) => e.title === 'Trip'), true);
});

Deno.test('France: Mar 28 and Oct 31 2027', () => {
  const spring = expandCalendar(dst, 'c', { start: '2027-03-21', end: '2027-04-05', tz: PARIS })
    .filter((e) => e.title === 'Sunday market').map((e) => e.start);
  assertEquals(spring, ['2027-03-21T10:00:00+01:00', '2027-03-28T10:00:00+02:00', '2027-04-04T10:00:00+02:00']);
  const autumn = expandCalendar(dst, 'c', { start: '2027-10-24', end: '2027-11-08', tz: PARIS })
    .filter((e) => e.title === 'Sunday market').map((e) => e.start);
  assertEquals(autumn, ['2027-10-24T10:00:00+02:00', '2027-10-31T10:00:00+01:00', '2027-11-07T10:00:00+01:00']);
});

Deno.test('a time in the spring-forward gap moves forward', () => {
  const gap = expandCalendar(dst, 'c', { start: '2027-03-28', end: '2027-03-29', tz: PARIS }).find((e) => e.title.startsWith('In the'))!;
  assertEquals(gap.start, '2027-03-28T03:30:00+02:00');
});

Deno.test('US: Mar 14 and Nov 7 2027 (1:30 am happens twice on Nov 7: the first one)', () => {
  const evs = expandCalendar(dst, 'c', { start: '2027-03-07', end: '2027-03-22', tz: NY })
    .filter((e) => e.title === 'Early Sunday').map((e) => e.start);
  assertEquals(evs, ['2027-03-07T01:30:00-05:00', '2027-03-14T01:30:00-05:00', '2027-03-21T01:30:00-04:00']);
  const nov = expandCalendar(dst, 'c', { start: '2027-10-31', end: '2027-11-15', tz: NY })
    .filter((e) => e.title === 'Early Sunday').map((e) => e.start);
  assertEquals(nov, ['2027-10-31T01:30:00-04:00', '2027-11-07T01:30:00-04:00', '2027-11-14T01:30:00-05:00']);
});

Deno.test('a non-IANA zone name uses the file\'s VTIMEZONE', () => {
  const evs = expandCalendar(dst, 'c', { start: '2027-03-01', end: '2027-04-01', tz: NY })
    .filter((e) => e.title === 'Odd zone name').map((e) => e.start);
  assertEquals(evs, ['2027-03-10T12:00:00-05:00', '2027-03-17T12:00:00-04:00', '2027-03-24T12:00:00-04:00']);
});

Deno.test('times shown in the family zone, wherever the event was written', () => {
  // The same Paris event, seen by a family in New York and in Paris.
  const ny = expandCalendar(week, 'c', { start: '2027-03-16', end: '2027-03-17', tz: NY }).find((e) => e.title === 'Call abroad')!;
  const fr = expandCalendar(week, 'c', { start: '2027-03-16', end: '2027-03-17', tz: PARIS }).find((e) => e.title === 'Call abroad')!;
  assertEquals(ny.start, '2027-03-16T15:00:00-04:00');
  assertEquals(fr.start, '2027-03-16T20:00:00+01:00');
  assertEquals(Date.parse(ny.start), Date.parse(fr.start));
});

Deno.test('zone helpers', () => {
  assertEquals(isoInZone(Date.UTC(2026, 11, 15, 22, 30), NY), '2026-12-15T17:30:00-05:00');
  assertEquals(isoInZone(Date.UTC(2027, 6, 1, 8, 0), PARIS), '2027-07-01T10:00:00+02:00');
  assertEquals(wallToMs(2027, 11, 7, 1, 30, 0, NY), Date.UTC(2027, 10, 7, 5, 30));
  assertEquals(wallToMs(2027, 3, 14, 2, 30, 0, NY), Date.UTC(2027, 2, 14, 7, 30));
});
