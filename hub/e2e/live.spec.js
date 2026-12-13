// M1: a paired screen with the function answering, then with it unreachable.
// The function is faked with page.route(); nothing leaves the machine.
import { test, expect } from '@playwright/test';

const FN = 'https://mamjhyelhyvauymohnbf.supabase.co/functions/v1/hub';
const NOW = new Date('2027-03-16T15:42:00-04:00');

const CONFIG = { tz: 'America/New_York', locale: 'en-US', weekStartsOn: 0, timeFormat: '12h', idleToPhotosMinutes: 10, night: null };
const CALENDAR = {
  tz: 'America/New_York',
  generatedAt: '2027-03-16T19:40:00Z',
  partial: false,
  calendars: [{ id: 'c1', label: 'Family', color: '#3B82F6', emoji: '🏠' }],
  events: [
    { id: 'a', calendarId: 'c1', title: 'Live lesson', start: '2027-03-16T17:30:00-04:00', end: '2027-03-16T18:15:00-04:00', allDay: false, location: '' },
    { id: 'b', calendarId: 'c1', title: 'Live trip', start: '2027-03-18', end: '2027-03-21', allDay: true, location: '' },
  ],
};

async function pair(page) {
  await page.addInitScript(() => localStorage.setItem('hub.token', 'test-token-not-real'));
  await page.clock.install({ time: NOW });
}

test('live calendar, then offline with the last good copy', async ({ page }) => {
  await pair(page);
  const seen = [];
  await page.route(`${FN}/**`, (route) => {
    const url = new URL(route.request().url());
    seen.push(url.pathname + url.search);
    expect(route.request().headers().authorization).toBe('Bearer test-token-not-real');
    if (url.pathname.endsWith('/config')) return route.fulfill({ json: CONFIG });
    if (url.pathname.endsWith('/calendar')) return route.fulfill({ json: CALENDAR });
    return route.fulfill({ status: 404, json: { error: 'Not found' } });
  });
  await page.goto('/hub/');
  await expect(page.locator('.ev', { hasText: 'Live lesson' })).toBeVisible();
  await expect(page.locator('.span-bar', { hasText: 'Live trip' })).toBeVisible();
  await expect(page.locator('.badge')).toHaveCount(0);
  // The visible week, Sunday to Saturday, end exclusive.
  expect(seen).toContain('/functions/v1/hub/calendar?start=2027-03-14&end=2027-03-21');

  // The function goes away: the screen keeps the last week it saw and says how old it is.
  await page.unroute(`${FN}/**`);
  await page.route(`${FN}/**`, (route) => route.abort('internetdisconnected'));
  await page.clock.setFixedTime(new Date(NOW.getTime() + 12 * 60000));
  await page.reload();
  await expect(page.locator('.ev', { hasText: 'Live lesson' })).toBeVisible();
  await expect(page.locator('.badge-offline')).toHaveText('Offline · updated 12 min ago');
});

test('a calendar error with nothing cached shows a retry, not a blank screen', async ({ page }) => {
  await pair(page);
  await page.route(`${FN}/**`, (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/config')) return route.fulfill({ json: CONFIG });
    return route.fulfill({ status: 502, json: { error: 'Couldn’t read the calendars right now' } });
  });
  await page.goto('/hub/');
  await expect(page.locator('.msg-error')).toContainText('Couldn’t load this right now.');
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  // The other tabs still work.
  await page.getByRole('tab', { name: /Menus/ }).click();
  await expect(page.locator('.menu-day')).toHaveCount(7);
});
