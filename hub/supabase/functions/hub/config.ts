// The family's display settings. They live in the HUB_CONFIG secret (JSON),
// never in the repo, because the repo is public. See hub/PLAN.md §3.3.
//
// parseConfig() validates the secret; publicConfig() is what GET /config sends
// to the screen: no calendar names, no ICS URLs.

export interface CalendarRule {
  match: string;
  label?: string;
  emoji?: string;
}

export interface ExtraIcs {
  url: string;
  label: string;
  color?: string;
}

export interface HubConfig {
  tz: string;
  locale: string;
  weekStartsOn: number;
  timeFormat: '12h' | '24h';
  calendars: CalendarRule[];
  hiddenCalendars: string[];
  extraIcs: ExtraIcs[];
  idleToPhotosMinutes: number;
  night: { start: string; end: string } | null;
}

export interface PublicConfig {
  tz: string;
  locale: string;
  weekStartsOn: number;
  timeFormat: '12h' | '24h';
  idleToPhotosMinutes: number;
  night: { start: string; end: string } | null;
}

export class ConfigError extends Error {}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const COLOR = /^#[0-9a-f]{6}$/i;

function validTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function validLocale(locale: string) {
  try {
    return Intl.getCanonicalLocales(locale).length === 1;
  } catch {
    return false;
  }
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** Parses the HUB_CONFIG secret. Throws ConfigError with a message fit for the owner. */
export function parseConfig(raw: string | undefined): HubConfig {
  if (!raw || !raw.trim()) throw new ConfigError('HUB_CONFIG is not set');
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new ConfigError('HUB_CONFIG is not valid JSON');
  }
  if (!isObject(data)) throw new ConfigError('HUB_CONFIG must be a JSON object');

  // The time zone and locale have no default on purpose: they are the family's.
  const tz = str(data.tz);
  if (!tz || !validTimeZone(tz)) throw new ConfigError('HUB_CONFIG.tz must be an IANA time zone, such as Europe/Paris');
  const locale = str(data.locale);
  if (!locale || !validLocale(locale)) throw new ConfigError('HUB_CONFIG.locale must be a locale tag, such as fr-FR');

  // The rest has documented defaults (PLAN.md §9).
  const weekStartsOn = data.weekStartsOn ?? 0;
  if (!Number.isInteger(weekStartsOn) || (weekStartsOn as number) < 0 || (weekStartsOn as number) > 6) {
    throw new ConfigError('HUB_CONFIG.weekStartsOn must be 0 (Sunday) to 6 (Saturday)');
  }
  const timeFormat = data.timeFormat ?? '12h';
  if (timeFormat !== '12h' && timeFormat !== '24h') throw new ConfigError('HUB_CONFIG.timeFormat must be "12h" or "24h"');

  const idle = data.idleToPhotosMinutes ?? 10;
  if (typeof idle !== 'number' || !(idle >= 1 && idle <= 240)) {
    throw new ConfigError('HUB_CONFIG.idleToPhotosMinutes must be a number from 1 to 240');
  }

  let night: HubConfig['night'] = null;
  if (data.night != null) {
    if (!isObject(data.night) || !HHMM.test(str(data.night.start)) || !HHMM.test(str(data.night.end))) {
      throw new ConfigError('HUB_CONFIG.night needs start and end as HH:MM');
    }
    night = { start: str(data.night.start), end: str(data.night.end) };
  }

  const calendars = arrayOf(data.calendars, 'calendars').map((c, i) => {
    if (!isObject(c) || !str(c.match)) throw new ConfigError(`HUB_CONFIG.calendars[${i}] needs a "match" name`);
    return { match: str(c.match), label: str(c.label) || undefined, emoji: str(c.emoji) || undefined };
  });

  const hiddenCalendars = arrayOf(data.hiddenCalendars, 'hiddenCalendars').map((h, i) => {
    if (!str(h)) throw new ConfigError(`HUB_CONFIG.hiddenCalendars[${i}] must be a calendar name`);
    return str(h);
  });

  const extraIcs = arrayOf(data.extraIcs, 'extraIcs').map((e, i) => {
    if (!isObject(e)) throw new ConfigError(`HUB_CONFIG.extraIcs[${i}] must be an object`);
    const url = str(e.url).replace(/^webcal:\/\//i, 'https://');
    if (!/^https:\/\//i.test(url)) throw new ConfigError(`HUB_CONFIG.extraIcs[${i}].url must be an https:// or webcal:// link`);
    const label = str(e.label);
    if (!label) throw new ConfigError(`HUB_CONFIG.extraIcs[${i}] needs a label`);
    const color = str(e.color);
    if (color && !COLOR.test(color)) throw new ConfigError(`HUB_CONFIG.extraIcs[${i}].color must look like #10B981`);
    return { url, label, color: color || undefined };
  });

  return {
    tz,
    locale,
    weekStartsOn: weekStartsOn as number,
    timeFormat,
    calendars,
    hiddenCalendars,
    extraIcs,
    idleToPhotosMinutes: idle,
    night,
  };
}

function arrayOf(v: unknown, field: string): unknown[] {
  if (v == null) return [];
  if (!Array.isArray(v)) throw new ConfigError(`HUB_CONFIG.${field} must be a list`);
  return v;
}

/** What the screen may see. Calendar names and ICS links stay on the server. */
export function publicConfig(c: HubConfig): PublicConfig {
  return {
    tz: c.tz,
    locale: c.locale,
    weekStartsOn: c.weekStartsOn,
    timeFormat: c.timeFormat,
    idleToPhotosMinutes: c.idleToPhotosMinutes,
    night: c.night,
  };
}
