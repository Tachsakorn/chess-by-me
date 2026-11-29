import { expect, test } from '@playwright/test';

/** The Settings screen. The app is English only (owner, 2026-11-27). */

test('settings - no Language row, and a Thai choice saved by an older version is ignored', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/settings');
  await page.evaluate(() => localStorage.setItem('cbm.lang', 'th'));
  await page.reload();

  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Language' })).toHaveCount(0);
  await expect(page.getByText('Language', { exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('en');
  expect(errors).toEqual([]);
});
