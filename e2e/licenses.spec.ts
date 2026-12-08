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
