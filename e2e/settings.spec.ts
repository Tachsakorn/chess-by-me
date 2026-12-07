import { expect, test } from '@playwright/test';
import { seed, choose } from './support';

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

/** Appearance (2026-12-05): Light by default; Dark; or Match device. */
const theme = (page: import('@playwright/test').Page) =>
  page.evaluate(() => ({
    attr: document.documentElement.dataset.theme,
    ground: getComputedStyle(document.body).backgroundColor,
  }));

test('settings - Appearance is Light by default, and Dark stays after a reload', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/settings');
  const appearance = page.getByRole('combobox', { name: 'Appearance' });
  // Light even on a device set to dark, until Dark or Match device is chosen.
  await expect(appearance).toHaveText('Light');
  expect(await theme(page)).toEqual({ attr: 'light', ground: 'rgb(242, 242, 247)' });

  await choose(appearance, 'Dark');
  await expect.poll(() => theme(page)).toEqual({ attr: 'dark', ground: 'rgb(11, 11, 13)' });
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Appearance' })).toHaveText('Dark');
  expect((await theme(page)).attr).toBe('dark');
  // Every screen takes it, Home too.
  await page.goto('/');
  expect((await theme(page)).attr).toBe('dark');
});

test('settings - Match device follows the device, and Light comes back', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/settings');
  const appearance = page.getByRole('combobox', { name: 'Appearance' });
  // The colours change once the crossfade has started (theme.ts): waited for, not read at once.
  await choose(appearance, 'Match device');
  await expect.poll(async () => (await theme(page)).attr).toBe('light');
  // Choosing starts the colour crossfade (a View Transition, about 0.35 s). While it runs the
  // browser's snapshot lies over the page and a tap does not reach it; left so on purpose (owner,
  // 2026-12-07). The next tap comes once it has ended, as a person's would.
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.vt ?? null))
    .toBeNull();
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(async () => (await theme(page)).attr).toBe('dark');
  await choose(appearance, 'Light');
  await expect.poll(async () => (await theme(page)).attr).toBe('light');
});

test('settings - switching Appearance crossfades the colours', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/settings');
  await page.evaluate(() => {
    const w = window as unknown as { kinds: string[] };
    w.kinds = [];
    const start = document.startViewTransition?.bind(document);
    if (!start) return;
    document.startViewTransition = ((update: () => void) => {
      w.kinds.push(document.documentElement.dataset.vt ?? '');
      return start(update);
    }) as typeof document.startViewTransition;
  });
  await choose(page.getByRole('combobox', { name: 'Appearance' }), 'Dark');
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
  expect(await page.evaluate(() => (window as unknown as { kinds: string[] }).kinds)).toEqual([
    'theme',
  ]);
  // The marker is gone once the crossfade ends.
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.vt ?? null))
    .toBeNull();
});

test('settings - Back goes home with the settling transition', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await seed(page, '/');
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page).toHaveURL(/\/settings$/);
  // The way in had a View Transition, so the router plays one going back; the button marks it.
  await page.evaluate(() => {
    const w = window as unknown as { marks: string[] };
    w.marks = [];
    const start = document.startViewTransition?.bind(document);
    if (!start) return;
    document.startViewTransition = ((update: () => void) => {
      w.marks.push(document.documentElement.dataset.vt ?? '');
      return start(update);
    }) as typeof document.startViewTransition;
  });
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { marks: string[] }).marks))
    .toEqual(['back']);
});
