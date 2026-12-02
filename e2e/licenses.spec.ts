import { expect, test } from '@playwright/test';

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
