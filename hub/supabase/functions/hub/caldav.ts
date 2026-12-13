// iCloud calendars over CalDAV, by hand: three PROPFINDs to find the
// calendars, then one calendar-query REPORT per calendar for a time range.
// Read-only: this file only ever sends PROPFIND and REPORT.
//
// iCloud needs the Apple Account email plus an app-specific password (not the
// account password). Calendars shared with that account "View Only" work the
// same as its own.
import { XMLParser } from 'npm:fast-xml-parser@5.12.1';

export const CALDAV_ROOT = 'https://caldav.icloud.com/';

export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export interface Credentials {
  appleId: string;
  password: string;
}

export interface RemoteCalendar {
  /** Server path; never sent to the screen. */
  url: string;
  name: string;
  /** '#RRGGBB', or '' when the server has none. */
  color: string;
}

export class CalDavError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const parser = new XMLParser({
  removeNSPrefix: true,
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  parseTagValue: false,
  trimValues: true,
  isArray: (name) => name === 'response' || name === 'propstat' || name === 'href' || name === 'comp',
});

type Node = Record<string, unknown>;

const asArray = <T>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

function textOf(v: unknown): string {
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return textOf(v[0]);
  if (v && typeof v === 'object' && '#text' in (v as Node)) return String((v as Node)['#text']);
  return '';
}

interface DavResponse {
  href: string;
  props: Node;
}

/** The 200 OK properties of each <response> in a multistatus body. */
export function parseMultistatus(xml: string): DavResponse[] {
  const doc = parser.parse(xml) as Node;
  const ms = doc.multistatus as Node | undefined;
  if (!ms) throw new CalDavError(502, 'The calendar server sent an unexpected answer');
  return asArray(ms.response as Node[]).map((r) => {
    const props: Node = {};
    for (const ps of asArray(r.propstat as Node[])) {
      if (!/\s200\s/.test(` ${textOf(ps.status)} `)) continue;
      Object.assign(props, (ps.prop as Node) ?? {});
    }
    return { href: textOf(r.href), props };
  });
}

function hrefOf(prop: unknown): string {
  return textOf((prop as Node | undefined)?.href);
}

async function dav(fetchFn: Fetch, creds: Credentials, method: 'PROPFIND' | 'REPORT', url: string, depth: '0' | '1', body: string) {
  let target = url;
  // Follow redirects by hand: fetch drops the Authorization header on a redirect to another host.
  for (let hop = 0; hop < 4; hop++) {
    const res = await fetchFn(target, {
      method,
      redirect: 'manual',
      headers: {
        Authorization: 'Basic ' + btoa(unescape(encodeURIComponent(`${creds.appleId}:${creds.password}`))),
        Depth: depth,
        'Content-Type': 'application/xml; charset=utf-8',
      },
      body,
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      await res.body?.cancel();
      target = new URL(res.headers.get('location')!, target).toString();
      continue;
    }
    if (res.status === 401 || res.status === 403) {
      await res.body?.cancel();
      throw new CalDavError(502, 'iCloud refused the Apple ID or app-specific password (ICLOUD_APPLE_ID, ICLOUD_APP_PASSWORD)');
    }
    if (res.status !== 207) {
      await res.body?.cancel();
      throw new CalDavError(502, `The calendar server answered ${res.status}`);
    }
    return { base: target, responses: parseMultistatus(await res.text()) };
  }
  throw new CalDavError(502, 'The calendar server redirected too many times');
}

const PRINCIPAL = `<?xml version="1.0" encoding="utf-8"?>
<d:propfind xmlns:d="DAV:"><d:prop><d:current-user-principal/></d:prop></d:propfind>`;

const HOME = `<?xml version="1.0" encoding="utf-8"?>
<d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><c:calendar-home-set/></d:prop></d:propfind>`;

const LIST = `<?xml version="1.0" encoding="utf-8"?>
<d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:a="http://apple.com/ns/ical/">
  <d:prop><d:resourcetype/><d:displayname/><a:calendar-color/><c:supported-calendar-component-set/></d:prop>
</d:propfind>`;

/** Finds the account's calendars that hold events. */
export async function discover(fetchFn: Fetch, creds: Credentials, root = CALDAV_ROOT): Promise<RemoteCalendar[]> {
  const p = await dav(fetchFn, creds, 'PROPFIND', root, '0', PRINCIPAL);
  const principal = hrefOf(p.responses[0]?.props['current-user-principal']);
  if (!principal) throw new CalDavError(502, 'The calendar server did not say who you are');
  const principalUrl = new URL(principal, p.base).toString();

  const h = await dav(fetchFn, creds, 'PROPFIND', principalUrl, '0', HOME);
  const home = hrefOf(h.responses[0]?.props['calendar-home-set']);
  if (!home) throw new CalDavError(502, 'The calendar server did not say where the calendars are');
  const homeUrl = new URL(home, h.base).toString();

  const l = await dav(fetchFn, creds, 'PROPFIND', homeUrl, '1', LIST);
  const out: RemoteCalendar[] = [];
  for (const r of l.responses) {
    const type = r.props.resourcetype as Node | undefined;
    if (!type || typeof type !== 'object' || !('calendar' in type)) continue;
    // Skip calendars that say they hold no events (Reminders lists hold only VTODO).
    const comps = asArray(((r.props['supported-calendar-component-set'] as Node | undefined)?.comp) as Node[])
      .map((c) => String(c?.['@_name'] ?? '').toUpperCase());
    if (comps.length && !comps.includes('VEVENT')) continue;
    const name = textOf(r.props.displayname).trim();
    const color = textOf(r.props['calendar-color']).trim().slice(0, 7);
    out.push({ url: new URL(r.href, l.base).toString(), name, color: /^#[0-9a-f]{6}$/i.test(color) ? color.toUpperCase() : '' });
  }
  return out;
}

const icalUtc = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

/** The iCalendar text of every event in the calendar that has an occurrence between from and to (ms). */
export async function fetchCalendar(fetchFn: Fetch, creds: Credentials, cal: RemoteCalendar, fromMs: number, toMs: number): Promise<string[]> {
  const body = `<?xml version="1.0" encoding="utf-8"?>
<c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">
  <d:prop><c:calendar-data/></d:prop>
  <c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT">
    <c:time-range start="${icalUtc(fromMs)}" end="${icalUtc(toMs)}"/>
  </c:comp-filter></c:comp-filter></c:filter>
</c:calendar-query>`;
  const r = await dav(fetchFn, creds, 'REPORT', cal.url, '1', body);
  return r.responses.map((x) => textOf(x.props['calendar-data'])).filter((s) => s.includes('BEGIN:VCALENDAR'));
}
