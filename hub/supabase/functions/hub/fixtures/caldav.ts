// A made-up CalDAV server for tests, shaped like iCloud's answers (multistatus
// XML, a calendar home on another host, colors as #RRGGBBAA). Nothing here is real.
import week from './week.ts';

export const ROOT = 'https://caldav.example.invalid/';
const SHARD = 'https://p99-caldav.example.invalid:443';

const ms = (inner: string) => `<?xml version="1.0" encoding="UTF-8"?>
<multistatus xmlns="DAV:">${inner}</multistatus>`;

const PRINCIPAL = ms(`<response><href>/</href><propstat><prop>
  <current-user-principal><href>/1234/principal/</href></current-user-principal>
</prop><status>HTTP/1.1 200 OK</status></propstat></response>`);

const HOME = ms(`<response><href>/1234/principal/</href><propstat><prop>
  <calendar-home-set xmlns="urn:ietf:params:xml:ns:caldav"><href xmlns="DAV:">${SHARD}/1234/calendars/</href></calendar-home-set>
</prop><status>HTTP/1.1 200 OK</status></propstat></response>`);

const cal = (path: string, name: string, color: string, comps: string[]) => `<response>
  <href>/1234/calendars/${path}/</href>
  <propstat><prop>
    <resourcetype><collection/><calendar xmlns="urn:ietf:params:xml:ns:caldav"/></resourcetype>
    <displayname>${name}</displayname>
    <calendar-color xmlns="http://apple.com/ns/ical/">${color}</calendar-color>
    <supported-calendar-component-set xmlns="urn:ietf:params:xml:ns:caldav">${comps.map((c) => `<comp name="${c}"/>`).join('')}</supported-calendar-component-set>
  </prop><status>HTTP/1.1 200 OK</status></propstat>
  <propstat><prop><getctag/></prop><status>HTTP/1.1 404 Not Found</status></propstat>
</response>`;

const LIST = ms(`
<response><href>/1234/calendars/</href><propstat><prop><resourcetype><collection/></resourcetype></prop><status>HTTP/1.1 200 OK</status></propstat></response>
${cal('home', 'Calendar A', '#3B82F6FF', ['VEVENT'])}
${cal('kids', 'Calendar B &amp; Co', '#10B981FF', ['VEVENT', 'VTODO'])}
${cal('secret', 'Calendar C', '#000000FF', ['VEVENT'])}
${cal('tasks', 'Reminders', '#FF0000FF', ['VTODO'])}
<response><href>/1234/calendars/inbox/</href><propstat><prop><resourcetype><collection/><schedule-inbox xmlns="urn:ietf:params:xml:ns:caldav"/></resourcetype></prop><status>HTTP/1.1 200 OK</status></propstat></response>
`);

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

const KIDS_EVENT = `BEGIN:VCALENDAR
VERSION:2.0
BEGIN:VEVENT
UID:kids-1@example.invalid
DTSTAMP:20270101T000000Z
DTSTART;TZID=America/New_York:20270317T150000
DTEND;TZID=America/New_York:20270317T160000
SUMMARY:Art & crafts
END:VEVENT
END:VCALENDAR`;

const report = (objects: string[]) => ms(objects.map((o, i) => `<response><href>/obj${i}.ics</href><propstat><prop>
  <calendar-data xmlns="urn:ietf:params:xml:ns:caldav">${escape(o)}</calendar-data>
</prop><status>HTTP/1.1 200 OK</status></propstat></response>`).join(''));

export const EXTRA_ICS_URL = 'https://feeds.example.invalid/school.ics';
const SCHOOL = `BEGIN:VCALENDAR
VERSION:2.0
BEGIN:VEVENT
UID:school-1@example.invalid
DTSTAMP:20270101T000000Z
DTSTART;VALUE=DATE:20270319
SUMMARY:No school
END:VEVENT
END:VCALENDAR`;

export interface FakeOptions {
  password?: string;
  failCalendar?: string;
  failAll?: boolean;
}

export interface FakeServer {
  fetch: (input: string, init?: RequestInit) => Promise<Response>;
  requests: { method: string; url: string; auth: string | null }[];
}

/** A fetch() that answers like the made-up server above. */
export function fakeServer(opts: FakeOptions = {}): FakeServer {
  const requests: FakeServer['requests'] = [];
  const xml = (body: string) => new Response(body, { status: 207, headers: { 'Content-Type': 'application/xml' } });
  const fetchFn = (input: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    const auth = new Headers(init.headers).get('authorization');
    requests.push({ method, url: input, auth });
    if (input === EXTRA_ICS_URL) return Promise.resolve(new Response(SCHOOL));
    if (opts.failAll) return Promise.resolve(new Response('down', { status: 503 }));
    if (auth !== 'Basic ' + btoa(`family@example.invalid:${opts.password ?? 'test-app-password'}`)) {
      return Promise.resolve(new Response('', { status: 401 }));
    }
    // The root redirects first, like /.well-known/caldav does.
    if (input === 'https://caldav.example.invalid/.well-known/caldav') {
      return Promise.resolve(new Response(null, { status: 301, headers: { Location: ROOT } }));
    }
    if (method === 'PROPFIND' && input === ROOT) return Promise.resolve(xml(PRINCIPAL));
    if (method === 'PROPFIND' && input === ROOT + '1234/principal/') return Promise.resolve(xml(HOME));
    // iCloud writes the home with :443; URL parsing drops the default port.
    if (method === 'PROPFIND' && input === new URL(`${SHARD}/1234/calendars/`).toString()) return Promise.resolve(xml(LIST));
    if (method === 'REPORT') {
      if (opts.failCalendar && input.includes(opts.failCalendar)) return Promise.resolve(new Response('', { status: 500 }));
      if (input.endsWith('/home/')) return Promise.resolve(xml(report([week])));
      if (input.endsWith('/kids/')) return Promise.resolve(xml(report([KIDS_EVENT])));
      if (input.endsWith('/secret/')) return Promise.resolve(xml(report([])));
    }
    return Promise.resolve(new Response('not found', { status: 404 }));
  };
  return { fetch: fetchFn, requests };
}
