import { expect, test } from '@playwright/test';
import { seed } from './support';

// Fable review A7-01: on iPad landscape heights of 760-815px Home's last lines were under the
// menu bar, and the page could not scroll. From 1024px wide the menu is the side rail (U7): no bar
// at the bottom then, and the last lines must still be within the screen once scrolled down.
const SIZES = [
  [1000, 760],
  [1024, 768],
  [1180, 790],
  [1080, 810],
  [1180, 820],
] as const;

for (const [width, height] of SIZES) {
  test(`layout - Home at ${width}x${height}: no text under the menu bar`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await seed(page, '/', 'LAGvRNey,HKl8S22m,f6WkG3uO');
    await page.waitForTimeout(300);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const { lowest, barTop } = await page.evaluate(() => {
      // The menu that shows: the tab bar capsule, or from 1024px the side rail.
      const menus = [...document.querySelectorAll('nav[aria-label="Main menu"]')].filter(
        (nav) => nav.getBoundingClientRect().width > 0,
      );
      const bar = menus[0] ?? null;
      const box = bar?.getBoundingClientRect();
      // The rail stands along the left edge, as tall as the screen: nothing is under it.
      const top = box && box.height < window.innerHeight / 2 ? box.top : window.innerHeight;
      let low = 0;
      for (const el of document.querySelectorAll('main p, main h2, main h3')) {
        if (bar?.contains(el)) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) low = Math.max(low, rect.bottom);
      }
      return { lowest: low, barTop: top };
    });
    expect(barTop).toBeLessThanOrEqual(height);
    expect(lowest).toBeLessThanOrEqual(barTop);
  });
}

// Connect opened from Settings (owner's iPhone screenshot, 2026-11-27): the back button sits above
// the board picture, not on it.
test('layout - Connect from Settings: the back button does not cover the board', async ({
  page,
}) => {
  await seed(page, '/settings');
  await page.getByRole('link', { name: /Lichess/ }).click();
  await page.getByRole('heading', { name: 'Connect your chess account' }).waitFor();
  const back = await page.getByRole('button', { name: 'Back' }).boundingBox();
  const board = await page.locator('main > svg').first().boundingBox();
  if (!back || !board) throw new Error('not laid out');
  expect(board.y).toBeGreaterThanOrEqual(back.y + back.height + 8);
});

// PR #1 step 2, item 6: on a 320x568 phone Continue on the first Connect screen ended 1px below
// the screen.
test('layout - Connect at 320x568: Continue is whole without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.route(/lichess\.org|chess\.com/, (route) => route.abort());
  await page.goto('/dev/seed/?empty=1&go=/connect');
  await page.waitForURL((url) => !url.pathname.startsWith('/dev/'));
  const button = page.getByRole('button', { name: 'Continue', exact: true });
  // the form rises 12px into place as the screen opens: measure once it has landed
  await expect
    .poll(() => button.evaluate((el) => el.getBoundingClientRect().bottom))
    .toBeLessThanOrEqual(568);
});
