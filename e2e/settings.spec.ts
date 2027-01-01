import { expect, test } from '@playwright/test';
import { seed, choose, standInPower, usePhoneFont } from './support';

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

/**
 * Background analysis (R4 Task 7, owner 2026-12-11; named so 2026-12-16, "Analyze in the
 * background" was cut at 390 px): a switch under Depth, on by default, with one status line under
 * it. The suite stores it off (e2e/playwright.config.ts); the tests of
 * the default clear that. Real engine at depth 14, the dev server's fast mode `?bgFast=1`.
 */
const BACKGROUND = 'Background analysis';
const ANALYSED = 'LAGvRNey,f6WkG3uO'; // HKl8S22m is left for the background
const ENGINE = 180_000;
type Page = import('@playwright/test').Page;

const backgroundSwitch = (page: Page) => page.getByRole('switch', { name: BACKGROUND });
const backgroundState = (page: Page) =>
  page.evaluate(
    () =>
      (
        window as unknown as { __cbmBackground?: () => { state: string; fileReady: boolean } }
      ).__cbmBackground?.() ?? null,
  );

/** The engine workers alive in this page. */
function engineWorkers(page: Page): Set<import('@playwright/test').Worker> {
  const live = new Set<import('@playwright/test').Worker>();
  page.on('worker', (worker) => {
    if (!worker.url().includes('/engines/')) return;
    live.add(worker);
    worker.on('close', () => live.delete(worker));
  });
  return live;
}

/** Turned on, the engine file brought by the Analysis board, then to Settings inside the app. */
async function workingThenSettings(page: Page): Promise<void> {
  await page.route('https://lichess.org/**', (route) => route.abort());
  await seed(page, '/analysis?bgFast=1&bg=on', ANALYSED);
  await page.evaluate(() => localStorage.setItem('cbm.depth', '14'));
  await expect
    .poll(async () => (await backgroundState(page))?.fileReady, { timeout: ENGINE })
    .toBe(true);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
}

test.describe('background switch, nothing chosen', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('settings - Background analysis sits under Depth, on, and waits for the engine file', async ({
    page,
  }) => {
    await page.route('https://lichess.org/**', (route) => route.abort());
    await seed(page, '/settings', ANALYSED, undefined, 'unset');
    const toggle = backgroundSwitch(page);
    await expect(toggle).toBeChecked();
    const depth = await page.getByText('Depth', { exact: true }).boundingBox();
    const row = await page.getByText(BACKGROUND, { exact: true }).boundingBox();
    expect(row!.y).toBeGreaterThan(depth!.y);
    // No review yet on this device: the engine file is not here, and the background never
    // downloads it.
    const line = 'Starts after you review your first game';
    await expect(page.getByText(line)).toBeVisible({ timeout: 10_000 });
    await expect(toggle).toHaveAccessibleDescription(line);
    await expect(
      page.getByText(
        'While the app is open, one engine reviews your new games when you are not using it.',
      ),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Privacy' }).click();
    await expect(
      page.getByText(/^While the app is open, it analyzes the games kept on this device/),
    ).toBeVisible();
    // R4 Task 9 (owner, 2026-12-14, C (a)): the older games, in what is sent, before its last line.
    const sent = page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: 'Sent to Lichess and Chess.com' }) });
    const lines = await sent.locator('p').allTextContents();
    expect(lines.slice(-2)).toEqual([
      'When Study is short of puzzles, the app also asks for your older games. Only your username is sent.',
      'Nothing else is sent.',
    ]);
  });

  test('settings - with no account the switch is on and says to connect one', async ({ page }) => {
    await page.goto('/settings');
    await expect(backgroundSwitch(page)).toBeChecked();
    await expect(page.getByText('Connect an account to start')).toBeVisible();
  });
});

test('settings - background line counts the games, then says they are all analyzed', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await workingThenSettings(page);
  await expect(backgroundSwitch(page)).toBeChecked();
  await expect(page.getByText(/^Analyzing your games · \d+ of \d+ done$/)).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByText('All your games are analyzed')).toBeVisible({ timeout: ENGINE });
});

test('settings - turning the background off stops its engine at once, and it stays off', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const workers = engineWorkers(page);
  await workingThenSettings(page);
  await expect
    .poll(async () => (await backgroundState(page))?.state, { timeout: 20_000 })
    .toBe('running');
  await expect.poll(() => workers.size).toBe(1);
  await backgroundSwitch(page).click();
  await expect(backgroundSwitch(page)).not.toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem('cbm.background'))).toBe('off');
  await expect.poll(async () => (await backgroundState(page))?.state).toBe('off');
  await expect.poll(() => workers.size, { timeout: 15_000 }).toBe(0);
  await expect(page.getByText(/Analyzing your games/)).toHaveCount(0);
  await page.reload();
  await expect(backgroundSwitch(page)).not.toBeChecked();
});

test('settings - background line: paused while an analysis the reader asked for runs', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await page.route('https://lichess.org/**', (route) => route.abort());
  await seed(page, '/games?bgFast=1&bg=on', ANALYSED);
  await page.evaluate(() => localStorage.setItem('cbm.depth', '14'));
  const list = page.locator('#games-list');
  await list.getByRole('button', { name: /^Analyze/ }).click();
  await expect(list.locator('button[data-running]')).toBeVisible({ timeout: 60_000 });
  // Settings is reached from Home on a phone.
  await page
    .getByRole('navigation', { name: 'Main menu' })
    .getByRole('link', { name: 'Home' })
    .click();
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await expect(page.getByText('Paused while you use the engine')).toBeVisible({ timeout: 10_000 });
});

test('settings - background line: working in another tab', async ({ page, context }) => {
  test.setTimeout(300_000);
  await workingThenSettings(page);
  await expect
    .poll(async () => (await backgroundState(page))?.state, { timeout: 20_000 })
    .toBe('running');
  const second = await context.newPage();
  await second.goto('/settings');
  await expect(second.getByText('Working in another tab')).toBeVisible({ timeout: 10_000 });
});

test('settings - background switch: Tab reaches it with a ring, Space flips it', async ({
  page,
}) => {
  await page.route('https://lichess.org/**', (route) => route.abort());
  await seed(page, '/settings', ANALYSED);
  const toggle = backgroundSwitch(page);
  // Off as the suite stores it, on in the run with CBM_BACKGROUND=on: Space flips either way.
  const before = await toggle.isChecked();
  for (let i = 0; i < 40 && !(await toggle.evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press('Tab');
  }
  await expect(toggle).toBeFocused();
  const ring = await toggle.evaluate(
    (el) => getComputedStyle(el.closest('label')!, '::before').outlineStyle,
  );
  expect(ring).not.toBe('none');
  await page.keyboard.press('Space');
  await expect(toggle).toBeChecked({ checked: !before });
  expect(await page.evaluate(() => localStorage.getItem('cbm.background'))).toBe(
    before ? 'off' : 'on',
  );
});

/** R4 Task 8 (owner, 2026-12-11, 1 (a)): the battery and Data Saver each say their own reason. */
test('settings - background line: stopped to save battery', async ({ page }) => {
  await standInPower(page, { level: 0.15, charging: false });
  await page.route('https://lichess.org/**', (route) => route.abort());
  await seed(page, '/settings', ANALYSED, undefined, 'on');
  await expect(backgroundSwitch(page)).toBeChecked();
  await expect(page.getByText('Stopped to save battery')).toBeVisible({ timeout: 10_000 });
  await expect(backgroundSwitch(page)).toHaveAccessibleDescription('Stopped to save battery');
});

test('settings - background line: paused while Data Saver is on', async ({ page }) => {
  await standInPower(page, { level: 1, charging: true, saveData: true });
  await page.route('https://lichess.org/**', (route) => route.abort());
  await seed(page, '/settings', ANALYSED, undefined, 'on');
  await expect(page.getByText('Paused while Data Saver is on')).toBeVisible({ timeout: 10_000 });
});

/**
 * No row of Settings is cut (owner, 2026-12-16): every text that hides what overflows shows whole
 * at 320, 375 and 390 px, in light and dark, with an account connected. A switch's label may take
 * a second line (320); it must stay clear of the switch. In a phone's font (usePhoneFont).
 */
for (const width of [320, 375, 390]) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`settings - no row is cut at ${width} px, ${scheme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.route('https://lichess.org/**', (route) => route.abort());
      await seed(page, '/settings', ANALYSED);
      await page.evaluate((theme) => localStorage.setItem('cbm.theme', theme), scheme);
      await page.reload();
      await expect(backgroundSwitch(page)).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('data-theme', scheme);
      await usePhoneFont(page);
      const cut = await page.evaluate(() =>
        [...document.querySelectorAll('main *')]
          .filter((el) => {
            const style = getComputedStyle(el);
            return (
              style.overflowX === 'hidden' &&
              (el as HTMLElement).offsetParent !== null &&
              // Text kept for screen readers only is 1 px on purpose.
              !el.classList.contains('visually-hidden') &&
              el.textContent !== '' &&
              (el.scrollWidth > el.clientWidth + 0.5 || el.scrollHeight > el.clientHeight + 0.5)
            );
          })
          .map((el) => el.textContent),
      );
      expect(cut).toEqual([]);
      const label = await page.getByText(BACKGROUND, { exact: true }).boundingBox();
      const toggle = await backgroundSwitch(page).boundingBox();
      expect(label!.x + label!.width).toBeLessThanOrEqual(toggle!.x);
    });
  }
}
