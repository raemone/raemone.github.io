// Turns iCalendar data into the screen's events for a date range: recurrences
// expanded, exceptions applied, cancelled events dropped, every time resolved
// in the right zone. Runs on the server so the iPad never parses iCalendar.
//
// Time zones: a TZID that is an IANA name (Europe/Paris, America/New_York) is
// resolved with Intl, which knows every daylight-saving rule. Only other TZIDs
// (e.g. Outlook's "Eastern Standard Time") use the VTIMEZONE in the file.
// Floating times (no zone) are in the family's zone.
import ICAL from 'npm:ical.js@2.2.1';
import { addDays, isoInZone, isTimeZone, startOfDayMs, wallToMs } from './zone.ts';

export interface HubEvent {
  id: string;
  calendarId: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  location: string;
}

export interface Range {
  /** First day shown, 'YYYY-MM-DD' (inclusive). */
  start: string;
  /** Day after the last day shown, 'YYYY-MM-DD' (exclusive). */
  end: string;
  /** The family's time zone. */
  tz: string;
}

// A weekly event started years ago needs a few hundred steps to reach this
// week; this cap only stops a runaway rule (e.g. every minute, forever).
const MAX_STEPS = 20000;

type ICALTime = InstanceType<typeof ICAL.Time>;
type ICALComponent = InstanceType<typeof ICAL.Component>;

function timeToMs(t: ICALTime, fallbackTz: string): number {
  const zone = t.zone as { tzid?: string } | null;
  const tzid = zone?.tzid;
  if (tzid === 'UTC' || tzid === 'Z') return t.toUnixTime() * 1000;
  if (tzid && tzid !== 'floating') {
    // A registered VTIMEZONE (only non-IANA names are registered).
    return t.toUnixTime() * 1000;
  }
  const named = (t as unknown as { timezone?: string }).timezone;
  const tz = isTimeZone(named) ? named : fallbackTz;
  return wallToMs(t.year, t.month, t.day, t.hour, t.minute, t.second, tz);
}

const dateOf = (t: ICALTime) => `${t.year}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`;

function registerOddZones(cal: ICALComponent) {
  for (const vtz of cal.getAllSubcomponents('vtimezone')) {
    const tzid = vtz.getFirstPropertyValue('tzid');
    if (typeof tzid === 'string' && !isTimeZone(tzid) && !ICAL.TimezoneService.has(tzid)) {
      ICAL.TimezoneService.register(vtz);
    }
  }
}

function text(v: unknown) {
  return typeof v === 'string' ? v.trim() : '';
}

/** Expands one iCalendar file (a VCALENDAR with any number of events) into the range. */
export function expandCalendar(ics: string, calendarId: string, range: Range): HubEvent[] {
  const cal = new ICAL.Component(ICAL.parse(ics));
  registerOddZones(cal);

  // Days are compared as strings; instants as ms. Pad the range by a day so
  // events near midnight in another zone aren't lost.
  const fromMs = startOfDayMs(range.start, range.tz);
  const toMs = startOfDayMs(range.end, range.tz);

  // Group by UID: one master (with RRULE) plus its moved/changed occurrences.
  const groups = new Map<string, { master?: ICALComponent; exceptions: ICALComponent[] }>();
  for (const v of cal.getAllSubcomponents('vevent')) {
    const uid = text(v.getFirstPropertyValue('uid')) || crypto.randomUUID();
    const g = groups.get(uid) ?? { exceptions: [] };
    if (v.hasProperty('recurrence-id')) g.exceptions.push(v);
    else g.master = v;
    groups.set(uid, g);
  }

  const out: HubEvent[] = [];
  const seen = new Set<string>();

  const emit = (uid: string, recurrenceKey: string, item: InstanceType<typeof ICAL.Event>, s: ICALTime, e: ICALTime) => {
    const id = recurrenceKey ? `${uid}#${recurrenceKey}` : uid;
    if (seen.has(id)) return;
    seen.add(id);
    if (text(item.component.getFirstPropertyValue('status')).toUpperCase() === 'CANCELLED') return;

    if (s.isDate) {
      const first = dateOf(s);
      let endExcl = e && e.isDate ? dateOf(e) : addDays(first, 1);
      if (endExcl <= first) endExcl = addDays(first, 1);
      if (first >= range.end || endExcl <= range.start) return;
      out.push({ id, calendarId, title: text(item.summary) || '(No title)', start: first, end: endExcl, allDay: true, location: text(item.location) });
      return;
    }
    const startMs = timeToMs(s, range.tz);
    let endMs = e ? timeToMs(e, range.tz) : startMs;
    if (endMs < startMs) endMs = startMs;
    // Overlaps the range? (A zero-length event counts if it starts inside.)
    if (startMs >= toMs || endMs < fromMs || (endMs === fromMs && endMs !== startMs)) return;
    out.push({
      id, calendarId, title: text(item.summary) || '(No title)',
      start: isoInZone(startMs, range.tz), end: isoInZone(endMs, range.tz),
      allDay: false, location: text(item.location),
    });
  };

  // Occurrence times are wall-clock (or UTC); compare loosely by day first, then exactly in emit().
  const stopAfter = addDays(range.end, 2);

  for (const [uid, g] of groups) {
    if (!g.master) {
      // Only overrides (the master is outside what the server sent): show them as they are.
      for (const ex of g.exceptions) {
        const ev = new ICAL.Event(ex);
        emit(uid, ev.recurrenceId.toString(), ev, ev.startDate, ev.endDate);
      }
      continue;
    }
    const event = new ICAL.Event(g.master);
    for (const ex of g.exceptions) event.relateException(ex);

    if (!event.isRecurring()) {
      emit(uid, '', event, event.startDate, event.endDate);
      continue;
    }

    const it = event.iterator();
    const duration = event.duration;
    for (let i = 0; i < MAX_STEPS; i++) {
      const next = it.next();
      if (!next) break;
      if (dateOf(next) > stopAfter) break;
      // Cheap skip of old occurrences: anything that ended well before the range.
      const approxEnd = next.clone();
      approxEnd.addDuration(duration);
      if (dateOf(approxEnd) < addDays(range.start, -2)) continue;
      const d = event.getOccurrenceDetails(next);
      emit(uid, d.recurrenceId.toString(), d.item, d.startDate, d.endDate);
    }
    // A moved occurrence can land in the range from far away; check every override too.
    for (const ex of g.exceptions) {
      const ev = new ICAL.Event(ex);
      emit(uid, ev.recurrenceId.toString(), ev, ev.startDate, ev.endDate);
    }
  }

  return out;
}
