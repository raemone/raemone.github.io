// M0: every tab renders with sample data at 1024×768, without page errors.
// Screenshots go to e2e/screenshots/ for a person to look at.
import { test, expect } from '@playwright/test';

// A Tuesday afternoon, so the week has past, current and future days.
const NOW = new Date('2026-12-15T15:42:00-05:00');

async function open(page, query) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.clock.install({ time: NOW });
  await page.goto(`/hub/?mock${query || ''}`);
  return errors;
}

// caret: 'initial' stops Playwright from injecting a caret-hiding stylesheet,
// which the page's CSP (style-src 'self') rightly refuses in WebKit.
const shot = (name) => ({ path: `e2e/screenshots/${name}.png`, caret: 'initial' });

test('calendar week', async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator('.week')).toBeVisible();
  await expect(page.locator('.week-head.is-today')).toContainText('15');
  await expect(page.locator('.top-clock')).toContainText('3:42');
  await expect(page.locator('.badge')).toHaveText('Sample data');
  await expect(page.locator('.span-bar', { hasText: 'Grandparents visiting' })).toBeVisible();
  await page.screenshot(shot('calendar-week'));
  expect(errors).toEqual([]);
});

test('calendar day', async ({ page }) => {
  const errors = await open(page);
  await page.getByRole('button', { name: 'Day', exact: true }).click();
  await expect(page.locator('.day-list')).toBeVisible();
  await expect(page.locator('.now-line')).toBeVisible();
  await expect(page.locator('.day-ev', { hasText: 'Piano' })).toBeVisible();
  await page.screenshot(shot('calendar-day'));
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.locator('.toolbar-title')).toContainText('Wednesday');
  expect(errors).toEqual([]);
});

test('menus', async ({ page }) => {
  const errors = await open(page, '&tab=menus');
  await expect(page.locator('.menu-day')).toHaveCount(7);
  await expect(page.locator('.menu-day.is-today')).toContainText('15');
  await expect(page.locator('.menu-day').first()).toContainText('Mon');
  await page.screenshot(shot('menus'));
  expect(errors).toEqual([]);
});

test('photos', async ({ page }) => {
  const errors = await open(page, '&tab=photos');
  await expect(page.locator('.slide.is-shown')).toHaveCount(1);
  await expect(page.locator('.tabbar')).toHaveCSS('opacity', '0', { timeout: 10000 }).catch(() => {});
  expect(await page.locator('img').count()).toBeLessThanOrEqual(2);
  await page.clock.runFor(9000);
  await expect(page.locator('.tabbar')).toHaveCSS('opacity', '0');
  await page.screenshot(shot('photos'));
  // A tap shows the tab bar again.
  await page.locator('.slides').click();
  await expect(page.locator('.tabbar')).toHaveCSS('opacity', '1');
  await page.screenshot(shot('photos-chrome'));
  // The slideshow moves on after 12 s and still keeps two images at most.
  const first = await page.locator('.slide.is-shown').getAttribute('src');
  await page.clock.runFor(13000);
  await expect.poll(() => page.locator('.slide.is-shown').getAttribute('src')).not.toBe(first);
  expect(await page.locator('img').count()).toBeLessThanOrEqual(2);
  expect(errors).toEqual([]);
});

test('tabs switch from the tab bar', async ({ page }) => {
  const errors = await open(page);
  await page.getByRole('tab', { name: /Menus/ }).click();
  await expect(page.locator('.menu-week')).toBeVisible();
  await page.getByRole('tab', { name: /Photos/ }).click();
  await expect(page.locator('.slides')).toBeVisible();
  await page.locator('.slides').click();
  await page.getByRole('tab', { name: /Calendar/ }).click();
  await expect(page.locator('.week')).toBeVisible();
  expect(errors).toEqual([]);
});

test('debug overlay opens after a 5 s press on the clock', async ({ page }) => {
  const errors = await open(page);
  const box = await page.locator('.top-clock').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.clock.runFor(5200);
  await page.mouse.up();
  await expect(page.locator('.debug')).toBeVisible();
  await expect(page.locator('.debug')).toContainText('Page loads');
  await page.screenshot(shot('debug'));
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.locator('.debug')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('portrait does not break', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  const errors = await open(page);
  await expect(page.locator('.week')).toBeVisible();
  await page.screenshot(shot('calendar-portrait'));
  await page.getByRole('tab', { name: /Menus/ }).click();
  await page.screenshot(shot('menus-portrait'));
  expect(errors).toEqual([]);
});

test('pairing stores the token and cleans the address', async ({ page }) => {
  await page.goto('/hub/#pair=test-token-not-real');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('hub.token'))).toBe('test-token-not-real');
  expect(page.url()).not.toContain('pair=');
});
