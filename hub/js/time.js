// Dates and times in the family's time zone (config.tz), whatever the iPad's
// own setting. Calendar days are handled as "YYYY-MM-DD" strings so that no
// arithmetic ever depends on the device's zone or on daylight-saving shifts.

const formatters = new Map();

function formatter(locale, options) {
  const key = locale + JSON.stringify(options);
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(locale, options);
    formatters.set(key, f);
  }
  return f;
}

/** { date: 'YYYY-MM-DD', hour, minute } of an instant, in time zone tz. */
export function zoned(instant, tz) {
  const parts = {};
  for (const p of formatter('en-US', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(instant)) parts[p.type] = p.value;
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) % 24, minute: Number(parts.minute) };
}

/** Today's date in tz, as 'YYYY-MM-DD'. */
export function today(tz, now) {
  return zoned(now || new Date(), tz).date;
}

// A calendar day as a Date at noon UTC: safe for arithmetic and for formatting with timeZone 'UTC'.
function noonUTC(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
}

const pad = (n) => String(n).padStart(2, '0');
function isoOf(date) {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function addDays(iso, n) {
  const d = noonUTC(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return isoOf(d);
}

/** 0 = Sunday … 6 = Saturday. */
export function weekday(iso) {
  return noonUTC(iso).getUTCDay();
}

/** Whole days from a to b. */
export function daysBetween(a, b) {
  return Math.round((noonUTC(b) - noonUTC(a)) / 86400000);
}

/** The first day of iso's week, for a week that starts on weekStartsOn (0 = Sunday). */
export function startOfWeek(iso, weekStartsOn) {
  return addDays(iso, -((weekday(iso) - weekStartsOn + 7) % 7));
}

/** Monday of iso's week (the meal app's weeks run Monday to Sunday). */
export function mondayOf(iso) {
  return startOfWeek(iso, 1);
}

/** Formats a calendar day, e.g. { weekday: 'short', day: 'numeric' }. */
export function formatDay(iso, locale, options) {
  return formatter(locale, Object.assign({ timeZone: 'UTC' }, options)).format(noonUTC(iso));
}

/** Clock time of an instant: { time: '5:30', suffix: 'PM' } (suffix is '' on a 24 h clock). */
export function clockParts(instant, cfg) {
  const parts = formatter(cfg.locale, {
    timeZone: cfg.tz, hour: 'numeric', minute: '2-digit', hourCycle: cfg.timeFormat === '24h' ? 'h23' : 'h12',
  }).formatToParts(instant);
  let time = '';
  let suffix = '';
  for (const p of parts) {
    if (p.type === 'dayPeriod') suffix = p.value;
    else time += p.value;
  }
  return { time: time.trim(), suffix };
}

/** "5:30 PM" or "17:30". */
export function formatTime(instant, cfg) {
  const { time, suffix } = clockParts(instant, cfg);
  return suffix ? `${time} ${suffix}` : time;
}

/** Milliseconds until the next whole minute. */
export function msToNextMinute(now) {
  const d = now || new Date();
  return 60000 - (d.getSeconds() * 1000 + d.getMilliseconds()) + 20;
}
