import { expect, test } from '@playwright/test';
import { seed } from './support';

/** Accessibility checks that are not a screen sweep (the sweeps are in a11y-*.spec.ts). */
test('a11y - a row reached with Tab is scrolled clear of the bottom menu (Home, phone)', async ({
  page,
}) => {
  await seed(page, '/');
  // Home settles first (2026-12-05): its rows ease in and its graph and figures arrive, which
  // moves what is below them; the check is about where focus scrolls a still page.
  await page.waitForTimeout(300);
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => {}))),
  );
  const row = page.getByRole('link', { name: /^Loss, vs EricRosen[ ,]/ });
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    if (await row.evaluate((el) => el === document.activeElement)) break;
  }
  await expect(row).toBeFocused();
  const covered = await row.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const top = document.elementFromPoint(r.left + r.width / 2, r.bottom - 2);
    return !top || !el.contains(top);
  });
  expect(covered).toBe(false);
});

test('a11y - each step on the review and the Analysis board is read out', async ({ page }) => {
  await seed(page, '/review/lichess%3ALAGvRNey');
  const said = page.locator('[data-try-result]');
  await page.keyboard.press('Home');
  await page.getByRole('button', { name: 'Next move' }).click();
  await expect(said).toHaveAttribute('aria-live', 'polite');
  await expect(said).toContainText('1. e4');

  await page.goto('/analysis');
  await page.locator('h1').first().waitFor();
  await expect(page.locator('[data-board-said]')).toHaveAttribute('aria-live', 'polite');
});

test('favicon - "c." from the wordmark: ink c, accent dot, linked from the page', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveAttribute(
    'href',
    '/favicon.svg',
  );
  const svg = await (await page.request.get('/favicon.svg')).text();
  expect(svg).toContain('viewBox="0 0 16 16"');
  expect(svg).toContain('fill="#1B2430"');
  expect(svg).toContain('fill="#2B58A8"');
  expect((await page.request.get('/icons/favicon-32.png')).ok()).toBe(true);
});
