// GET /hub/calendar?start=YYYY-MM-DD&end=YYYY-MM-DD (end exclusive).
// Merges the iCloud calendars (CalDAV) and any extra ICS feeds from
// HUB_CONFIG.extraIcs into one list of events in the family's time zone.
// The screen gets opaque calendar ids, labels and colors: never a URL, never
// a calendar's real name unless HUB_CONFIG doesn't rename it.
import { type Credentials, discover, type Fetch, fetchCalendar, type RemoteCalendar } from './caldav.ts';
import type { HubConfig } from './config.ts';
import { expandCalendar, type HubEvent } from './expand.ts';
import { addDays, startOfDayMs } from './zone.ts';

export interface CalendarInfo {
  id: string;
  label: string;
  color: string;
  emoji: string;
}

export interface CalendarResponse {
  tz: string;
  generatedAt: string;
  calendars: CalendarInfo[];
  events: HubEvent[];
  /** True when some calendars could not be read; the screen shows what it has. */
  partial: boolean;
}

export class RangeError400 extends Error {}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DAYS = 42;
const DISCOVERY_TTL_MS = 6 * 3600 * 1000;
const FALLBACK_COLORS = ['#2B5FD9', '#0F9D6E', '#E4572E', '#8B5CF6', '#D97706', '#DB2777'];

export function parseRange(params: URLSearchParams) {
  const start = params.get('start') ?? '';
  const end = params.get('end') ?? '';
  if (!DATE.test(start) || !DATE.test(end) || Number.isNaN(Date.parse(start)) || Number.isNaN(Date.parse(end))) {
    throw new RangeError400('start and end must be dates as YYYY-MM-DD');
  }
  const days = (Date.parse(end) - Date.parse(start)) / 86400000;
  if (days < 1 || days > MAX_DAYS) throw new RangeError400(`end must be 1 to ${MAX_DAYS} days after start`);
  return { start, end };
}

async function shortHash(text: string) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return Array.from(digest.slice(0, 5), (b) => b.toString(16).padStart(2, '0')).join('');
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

// Discovered calendars, kept for the life of the function instance.
let discovered: { key: string; at: number; calendars: RemoteCalendar[] } | null = null;

export function forgetDiscovery() {
  discovered = null;
}

async function calendarsFor(fetchFn: Fetch, creds: Credentials) {
  const key = creds.appleId;
  if (discovered && discovered.key === key && Date.now() - discovered.at < DISCOVERY_TTL_MS) return discovered.calendars;
  const calendars = await discover(fetchFn, creds);
  discovered = { key, at: Date.now(), calendars };
  return calendars;
}

async function fetchIcs(fetchFn: Fetch, url: string) {
  const res = await fetchFn(url, { headers: { Accept: 'text/calendar' } });
  if (!res.ok) {
    await res.body?.cancel();
    throw new Error(`ICS feed answered ${res.status}`);
  }
  return res.text();
}

export async function calendarRoute(
  range: { start: string; end: string },
  cfg: HubConfig,
  creds: Credentials | null,
  fetchFn: Fetch = fetch,
): Promise<CalendarResponse> {
  const tz = cfg.tz;
  // Ask the servers for a day more on each side, so nothing near midnight is lost.
  const fromMs = startOfDayMs(addDays(range.start, -1), tz);
  const toMs = startOfDayMs(addDays(range.end, 1), tz);
  const expandRange = { start: range.start, end: range.end, tz };

  const calendars: CalendarInfo[] = [];
  const jobs: Promise<HubEvent[]>[] = [];
  let colorIndex = 0;
  const nextColor = () => FALLBACK_COLORS[colorIndex++ % FALLBACK_COLORS.length];

  let discoveryFailed: unknown = null;
  if (creds) {
    let remote: RemoteCalendar[] = [];
    try {
      remote = await calendarsFor(fetchFn, creds);
    } catch (e) {
      discoveryFailed = e;
    }
    for (const cal of remote) {
      if (cfg.hiddenCalendars.some((h) => same(h, cal.name))) continue;
      const rule = cfg.calendars.find((r) => same(r.match, cal.name));
      const id = 'c' + await shortHash(cal.url);
      calendars.push({ id, label: rule?.label || cal.name || 'Calendar', color: cal.color || nextColor(), emoji: rule?.emoji || '' });
      jobs.push(
        fetchCalendar(fetchFn, creds, cal, fromMs, toMs).then((objects) => objects.flatMap((ics) => {
          try {
            return expandCalendar(ics, id, expandRange);
          } catch (e) {
            console.error('[hub calendar] skipped an event that would not parse', e);
            return [];
          }
        })),
      );
    }
  }

  for (const extra of cfg.extraIcs) {
    const id = 'x' + await shortHash(extra.url);
    calendars.push({ id, label: extra.label, color: extra.color || nextColor(), emoji: '' });
    jobs.push(fetchIcs(fetchFn, extra.url).then((ics) => expandCalendar(ics, id, expandRange)));
  }

  const results = await Promise.allSettled(jobs);
  const events: HubEvent[] = [];
  let failed = discoveryFailed ? 1 : 0;
  for (const r of results) {
    if (r.status === 'fulfilled') events.push(...r.value);
    else {
      failed++;
      console.error('[hub calendar] a calendar failed', r.reason);
    }
  }
  if (discoveryFailed) console.error('[hub calendar] discovery failed', discoveryFailed);
  // Nothing at all could be read: fail, so the screen keeps its last good copy.
  if (failed && failed === jobs.length + (discoveryFailed ? 1 : 0)) {
    if (discoveryFailed) forgetDiscovery();
    throw discoveryFailed ?? (results.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason;
  }

  events.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  return { tz, generatedAt: new Date().toISOString(), calendars, events, partial: failed > 0 };
}
