// Sample data for every route, made up and generated around today's date, so
// the screen can be tried with ?mock, before pairing, and before a route is
// built. Nothing here is real. Loaded only when needed.
import { addDays, mondayOf, today, weekday, zoned } from './time.js';

/** The instant when it is hh:mm on date (YYYY-MM-DD) in tz, as an ISO string. */
function at(date, hh, mm, tz) {
  const [y, m, d] = date.split('-').map(Number);
  const target = Date.UTC(y, m - 1, d, hh, mm);
  let t = target;
  for (let i = 0; i < 3; i++) {
    const z = zoned(new Date(t), tz);
    const [zy, zm, zd] = z.date.split('-').map(Number);
    t -= Date.UTC(zy, zm - 1, zd, z.hour, z.minute) - target;
  }
  return new Date(t).toISOString();
}

function deviceConfig() {
  const resolved = new Intl.DateTimeFormat().resolvedOptions();
  const locale = resolved.locale;
  const hc = new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions().hourCycle;
  return {
    tz: resolved.timeZone,
    locale,
    weekStartsOn: 0,
    timeFormat: hc === 'h11' || hc === 'h12' ? '12h' : '24h',
    idleToPhotosMinutes: 10,
    night: { start: '21:00', end: '06:30' },
  };
}

const CALENDARS = [
  { id: 'c1', label: 'Family', color: '#2B5FD9', emoji: '🏠' },
  { id: 'c2', label: 'School', color: '#0F9D6E', emoji: '🎒' },
  { id: 'c3', label: 'Sports', color: '#E4572E', emoji: '⚽' },
  { id: 'c4', label: 'Grown-ups', color: '#8B5CF6', emoji: '💼' },
];

// Weekly events: [weekday (0 = Sunday), calendar, title, start hh:mm, minutes, location]
const WEEKLY = [
  [1, 'c1', 'Recycling out', '19:30', 15, ''],
  [2, 'c3', 'Piano', '17:30', 45, 'Music school'],
  [3, 'c3', 'Soccer practice', '15:00', 90, 'Park field'],
  [4, 'c3', 'Swimming', '16:45', 60, 'Pool'],
  [4, 'c4', 'Book club', '20:00', 90, ''],
  [5, 'c1', 'Movie night', '19:30', 120, ''],
  [6, 'c3', 'Soccer match', '10:00', 90, 'Away game'],
  [0, 'c1', 'Pancake breakfast', '09:00', 60, ''],
];

function calendar(query, cfg) {
  const tz = cfg.tz;
  const start = query.start || mondayOf(today(tz));
  const end = query.end || addDays(start, 7);
  const anchor = mondayOf(today(tz));
  const events = [];
  const timed = (id, calendarId, title, date, hhmm, minutes, location) => {
    const [h, m] = hhmm.split(':').map(Number);
    const s = at(date, h, m, tz);
    events.push({
      id, calendarId, title, allDay: false, location: location || '',
      start: s, end: new Date(new Date(s).getTime() + minutes * 60000).toISOString(),
    });
  };

  for (let d = start; d < end; d = addDays(d, 1)) {
    WEEKLY.forEach((w, i) => {
      if (weekday(d) === w[0]) timed(`w${i}#${d}`, w[1], w[2], d, w[3], w[4], w[5]);
    });
  }
  timed('dentist', 'c1', 'Dentist', addDays(anchor, 1), '08:15', 45, 'Dr. Smile');
  timed('teacher', 'c2', 'Parent–teacher meeting', addDays(anchor, 2), '18:30', 30, 'School');
  timed('party', 'c1', 'Birthday party', addDays(anchor, 5), '14:00', 180, 'Community hall');
  events.push(
    { id: 'trip', calendarId: 'c2', title: 'School trip', allDay: true, start: addDays(anchor, 2), end: addDays(anchor, 3), location: '' },
    { id: 'visit', calendarId: 'c1', title: 'Grandparents visiting', allDay: true, start: addDays(anchor, 4), end: addDays(anchor, 7), location: '' },
    { id: 'books', calendarId: 'c2', title: 'Library books due', allDay: true, start: anchor, end: addDays(anchor, 1), location: '' },
  );

  const inRange = events.filter((e) => e.start.slice(0, 10) < addDays(end, 1) && e.end.slice(0, 10) >= addDays(start, -1));
  return { tz, generatedAt: new Date().toISOString(), calendars: CALENDARS, events: inRange };
}

const DISHES = [
  ['Chili végétarien', 'veggie', ['batch']],
  ['Gratin dauphinois', 'bake', []],
  ['Soupe de potiron', 'soup', []],
  ['Tacos', 'texmex', ['kids']],
  ['Pâtes au pesto', 'pasta', ['quick']],
  ['Saumon & riz', 'fish', []],
  ['Pizza maison', 'fun', ['kids']],
  ['Poulet rôti', 'meat', ['batch']],
  ['Salade niçoise', 'salad', []],
];

function menus(query, cfg) {
  const weekStart = query.week || mondayOf(today(cfg.tz));
  const now = today(cfg.tz);
  // Vary the plan a little from week to week.
  const shift = Math.abs(Math.round(Date.parse(weekStart) / (7 * 86400000))) % DISHES.length;
  const dish = (i) => DISHES[(i + shift) % DISHES.length];
  const plan = [
    { kind: 'meal', dish: dish(0) },
    { kind: 'leftovers', from: 0 },
    { kind: 'meal', dish: dish(1) },
    { kind: 'out' },
    { kind: 'meal', dish: dish(2) },
    { kind: 'meal', dish: dish(3) },
    { kind: 'none' },
  ];
  const days = plan.map((p, i) => {
    const date = addDays(weekStart, i);
    if (p.kind === 'meal') {
      return { date, kind: 'meal', title: p.dish[0], category: p.dish[1], tags: p.dish[2], cooked: date < now };
    }
    if (p.kind === 'leftovers') return { date, kind: 'leftovers', title: plan[p.from].dish[0], from: addDays(weekStart, p.from) };
    return { date, kind: p.kind };
  });
  return { weekStart, days };
}

// Made-up "photos": simple landscapes drawn in SVG. Two are portrait.
const SCENES = [
  ['#ffb347', '#ff6f61', '#2e4057', 'hills'],
  ['#9be7ff', '#4fc3f7', '#2e7d32', 'hills'],
  ['#fbc2eb', '#a18cd1', '#3d2c8d', 'sea'],
  ['#f6d365', '#fda085', '#6b4226', 'sea'],
  ['#a1ffce', '#43c6ac', '#1b4332', 'hills'],
  ['#c9d6ff', '#7f9cf5', '#22223b', 'sea'],
  ['#ffe29f', '#ffa99f', '#7a3e48', 'hills'],
  ['#d4fc79', '#96e6a1', '#2d6a4f', 'sea'],
];

function scene(i) {
  const [a, b, ground, kind] = SCENES[i];
  const portrait = i === 2 || i === 5;
  const w = portrait ? 1536 : 2048;
  const h = portrait ? 2048 : 1536;
  const land = kind === 'hills'
    ? `<path d="M0 ${h * 0.7} Q ${w * 0.25} ${h * 0.55} ${w * 0.5} ${h * 0.68} T ${w} ${h * 0.62} V ${h} H 0 Z" fill="${ground}"/>`
    : `<rect y="${h * 0.66}" width="${w}" height="${h * 0.34}" fill="${ground}"/><rect y="${h * 0.66}" width="${w}" height="${h * 0.02}" fill="#fff" opacity=".35"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>` +
    `<rect width="${w}" height="${h}" fill="url(#g)"/><circle cx="${w * 0.72}" cy="${h * 0.32}" r="${w * 0.08}" fill="#fff" opacity=".85"/>${land}</svg>`;
  return { id: `p${i + 1}`, url: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), width: w, height: h, takenAt: null };
}

function photos() {
  return { photos: SCENES.map((s, i) => scene(i)), expiresAt: null };
}

export function sample(route, query, ctx) {
  const cfg = (ctx && ctx.cfg) || deviceConfig();
  switch (route) {
    case 'config': return deviceConfig();
    case 'health': return { ok: true, version: 'sample' };
    case 'calendar': return calendar(query, cfg);
    case 'menus': return menus(query, cfg);
    case 'photos': return photos();
    default: throw new Error(`No sample data for ${route}`);
  }
}
