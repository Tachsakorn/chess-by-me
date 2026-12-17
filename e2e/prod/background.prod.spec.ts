import { expect, test } from '@playwright/test';

/**
 * R4 go-live (owner, 2026-12-15): the background analysis runs on every device, so the production
 * build shows its switch (on by default), its status line, the note about it, and both Privacy
 * sentences. Only the address flag (`?bg=on` / `?bg=off`) stays with preview builds and the dev
 * server.
 */
test('background - the production build has the switch, on by default, and says so', async ({
  page,
}) => {
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Analysis' })).toBeVisible();
  const toggle = page.getByRole('switch', { name: 'Background analysis' });
  await expect(toggle).toBeVisible();
  await expect(toggle).toBeChecked();
  await expect(page.getByText(/one engine reviews your new games/)).toBeVisible();
  // No account yet: the line under the switch says what starts it.
  await expect(page.getByText('Connect an account to start')).toBeVisible();

  // Turning it off is kept.
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem('cbm.background'))).toBe('off');
  await page.reload();
  await expect(page.getByRole('switch', { name: 'Background analysis' })).not.toBeChecked();
  await page.getByRole('switch', { name: 'Background analysis' }).click();
  await expect(page.getByRole('switch', { name: 'Background analysis' })).toBeChecked();

  await page.getByRole('link', { name: 'Privacy' }).click();
  await expect(page.getByRole('heading', { name: 'Privacy' })).toBeVisible();
  await expect(page.getByText(/^While the app is open, it analyzes/)).toBeVisible();
  // R4 Task 9: and about the older games.
  await expect(page.getByText(/asks for your older games/)).toBeVisible();
});

test('background - the address flag does nothing in the production build', async ({ page }) => {
  await page.goto('/settings?bg=off');
  await expect(page.getByRole('switch', { name: 'Background analysis' })).toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem('cbm.background'))).toBeNull();
});
