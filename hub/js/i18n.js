// Every word the screen shows goes through t(). English for now; a French
// table can be added later without touching the tabs. Dish names are not
// translated: they stay as the family wrote them.

const EN = {
  'app.title': 'Family Hub',
  'tab.calendar': 'Calendar',
  'tab.menus': 'Menus',
  'tab.photos': 'Photos',

  'status.sample': 'Sample data',
  'status.unpaired': 'Not paired',
  'status.offline': 'Offline · updated {ago}',
  'status.paired': 'Paired',

  'ago.now': 'just now',
  'ago.minutes': '{n} min ago',
  'ago.hours': '{n} h ago',
  'ago.days': '{n} d ago',

  'cal.week': 'Week',
  'cal.day': 'Day',
  'cal.today': 'Today',
  'cal.prev': 'Previous',
  'cal.next': 'Next',
  'cal.allDay': 'All day',
  'cal.emptyDay': 'Nothing planned today',
  'cal.emptyOtherDay': 'Nothing planned',
  'cal.now': 'Now',
  'cal.until': 'until {time}',

  'menus.thisWeek': 'This week',
  'menus.today': 'Today',
  'menus.leftovers': 'Leftovers: {title}',
  'menus.out': 'Leftovers / eating out',
  'menus.none': 'Not planned yet',
  'menus.cooked': 'Cooked',

  'photos.empty': 'No photos yet',
  'photos.emptyHint': 'Add photos to the family’s shared album.',

  'state.loading': 'Loading…',
  'state.error': 'Couldn’t load this right now.',
  'state.retry': 'Try again',

  'category.soup': 'Soup',
  'category.pasta': 'Pasta & gnocchi',
  'category.bake': 'Bakes & gratins',
  'category.meat': 'Meat & poultry',
  'category.fish': 'Fish',
  'category.veggie': 'Veggie & rice',
  'category.salad': 'Salads',
  'category.texmex': 'Tex-Mex',
  'category.fun': 'Fun night',

  'debug.title': 'Debug',
  'debug.close': 'Close',
  'debug.reload': 'Reload',
  'debug.clear': 'Clear errors',
  'debug.test': 'Test error',
  'debug.noErrors': 'No errors.',
};

const TABLES = { en: EN };
let table = EN;

/** Picks the strings table. Unknown languages fall back to English. */
export function setLanguage(lang) {
  table = TABLES[String(lang || '').slice(0, 2).toLowerCase()] || EN;
}

/** The string for key, with {name} placeholders filled from vars. Missing keys show the key. */
export function t(key, vars) {
  const s = Object.prototype.hasOwnProperty.call(table, key) ? table[key] : EN[key] || key;
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, name) => (vars[name] !== undefined ? String(vars[name]) : m));
}

/** "12 min ago" for a timestamp in ms. */
export function ago(ms, now) {
  const minutes = Math.max(0, Math.round(((now || Date.now()) - ms) / 60000));
  if (minutes < 1) return t('ago.now');
  if (minutes < 60) return t('ago.minutes', { n: minutes });
  if (minutes < 48 * 60) return t('ago.hours', { n: Math.round(minutes / 60) });
  return t('ago.days', { n: Math.round(minutes / 1440) });
}
