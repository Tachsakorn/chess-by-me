import { expect, test } from '@playwright/test';
import { usePhoneFont } from './support';

/** Settings › Open-source licenses (U6): the cburnett pieces link to their licence text. */
test('licenses - the cburnett row opens the pieces licence, served with the app', async ({
  page,
  request,
}) => {
  await page.goto('/settings/licenses');
  const row = page.getByRole('link', { name: /cburnett pieces/ });
  await expect(row).toHaveAttribute('href', '/licenses/cburnett.txt');
  const response = await request.get('/licenses/cburnett.txt');
  expect(response.ok()).toBe(true);
  const body = await response.text();
  expect(body).toContain('Colin M.L. Burnett');
  expect(body).toContain('GPL-2.0-or-later');
});

/** The badge marks are drawn from Inter's outlines (owner, 2026-12-08): its OFL-1.1 licence is served. */
test('licenses - the Inter row opens its OFL-1.1 licence, with the copyright notice', async ({
  page,
  request,
}) => {
  await page.goto('/settings/licenses');
  const row = page.getByRole('link', { name: /Inter \(badge marks\)/ });
  await expect(row).toHaveAttribute('href', '/licenses/inter.txt');
  const response = await request.get('/licenses/inter.txt');
  expect(response.ok()).toBe(true);
  const body = await response.text();
  expect(body).toContain('Copyright 2016 The Inter Project Authors');
  expect(body).toContain('SIL OPEN FONT LICENSE Version 1.1');
});

/** UX review item 44: these names are the credit we owe, so none ends in "…". */
for (const [width, height] of [
  [390, 844],
  [320, 568],
] as const) {
  test(`licenses - ${width}x${height}: every name is readable in full`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/settings/licenses');
    await expect(page.getByText(/Théophile Wallez/)).toBeVisible();
    await usePhoneFont(page);
    const rows = await page
      .locator('section')
      .first()
      .evaluate((group) =>
        [...group.querySelectorAll('span')]
          .filter((el) => el.children.length === 0 && el.textContent)
          .map((el) => ({
            words: el.textContent,
            cut: el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight + 1,
          })),
      );
    expect(rows.length).toBeGreaterThan(20);
    expect(rows.filter((row) => row.cut)).toEqual([]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(0);
  });
}

/** The public puzzles of Study (R5): Lichess's puzzle database, CC0-1.0. */
test('licenses - the Lichess puzzle database is listed as CC0-1.0', async ({ page }) => {
  await page.goto('/settings/licenses');
  const row = page.getByText('Lichess puzzle database', { exact: true }).locator('..');
  await expect(row).toContainText('CC0-1.0');
});
