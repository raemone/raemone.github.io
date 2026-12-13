// Wall-clock time ⇄ instant in an IANA time zone, with Intl (which knows every
// daylight-saving rule), so no time zone math depends on the server's zone.

const fmts = new Map<string, Intl.DateTimeFormat>();

function fmt(tz: string) {
  let f = fmts.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    fmts.set(tz, f);
  }
  return f;
}

export function isTimeZone(tz: string | undefined | null): tz is string {
  if (!tz) return false;
  try {
    fmt(tz);
    return true;
  } catch {
    return false;
  }
}

/** The wall clock in tz at instant ms, as UTC-based ms (so a - b gives the offset). */
function wallOf(ms: number, tz: string) {
  const p: Record<string, number> = {};
  for (const part of fmt(tz).formatToParts(new Date(ms))) {
    if (part.type !== 'literal') p[part.type] = Number(part.value);
  }
  return Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second);
}

/** Offset of tz from UTC at instant ms, in minutes (e.g. -300 for New York in winter). */
export function offsetMinutes(ms: number, tz: string) {
  return Math.round((wallOf(ms, tz) - Math.floor(ms / 1000) * 1000) / 60000);
}

/**
 * The instant when the wall clock in tz reads this date and time. In the
 * spring-forward gap the time is moved forward (02:30 → 03:30); in the
 * fall-back overlap the first (daylight) occurrence is used.
 */
export function wallToMs(y: number, mo: number, d: number, h: number, mi: number, s: number, tz: string) {
  const target = Date.UTC(y, mo - 1, d, h, mi, s);
  // Try both offsets around the target; keep the earliest one that reads right.
  const candidates = [
    target - offsetMinutes(target - 86400000, tz) * 60000,
    target - offsetMinutes(target + 86400000, tz) * 60000,
  ].sort((a, b) => a - b);
  for (const c of candidates) if (wallOf(c, tz) === target) return c;
  // In a gap: neither reads right. Use the offset from before the gap, which lands after it.
  return target - offsetMinutes(target - 86400000, tz) * 60000;
}

const pad = (n: number, w = 2) => String(Math.abs(n)).padStart(w, '0');

/** "2026-12-15T17:30:00-05:00": the instant written in tz's local time. */
export function isoInZone(ms: number, tz: string) {
  const off = offsetMinutes(ms, tz);
  const w = new Date(wallOf(ms, tz));
  const sign = off < 0 ? '-' : '+';
  return `${w.getUTCFullYear()}-${pad(w.getUTCMonth() + 1)}-${pad(w.getUTCDate())}T${pad(w.getUTCHours())}:${pad(w.getUTCMinutes())}:${pad(w.getUTCSeconds())}` +
    `${sign}${pad(Math.floor(Math.abs(off) / 60))}:${pad(Math.abs(off) % 60)}`;
}

/** 'YYYY-MM-DD' plus n days. */
export function addDays(iso: string, n: number) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Midnight at the start of day iso in tz. */
export function startOfDayMs(iso: string, tz: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return wallToMs(y, m, d, 0, 0, 0, tz);
}
