import { expect, test, type Page, type Worker } from '@playwright/test';
import { seed, setPower, standInPower } from './support';

/**
 * The background analysis wired into the app (R4 Task 6; on by default since Task 7, but the suite
 * stores it off, e2e/playwright.config.ts), turned on here with the address flag `?bg=on` (dev
 * server and preview build only) and the dev server's fast mode
 * `?bgFast=1` (1 s quiet periods, no rest between games). Real engine at depth 14. Two fixture
 * games are analysed already; HKl8S22m (94 moves) is the one left for the background.
 */

const GAME = 'lichess:HKl8S22m';
const ANALYSED = 'LAGvRNey,f6WkG3uO';
const ENGINE = 120_000;

interface Debug {
  state: string;
  current: string | null;
  done: number;
  total: number;
  fileReady: boolean;
}

function debug(page: Page): Promise<Debug | null> {
  return page.evaluate(
    () => (window as unknown as { __cbmBackground?: () => Debug }).__cbmBackground?.() ?? null,
  );
}
const stateOf = async (page: Page) => (await debug(page))?.state ?? null;

/** The engine workers alive in this page. */
function engineWorkers(page: Page): Set<Worker> {
  const live = new Set<Worker>();
  page.on('worker', (worker) => {
    if (!worker.url().includes('/engines/')) return;
    live.add(worker);
    worker.on('close', () => live.delete(worker));
  });
  return live;
}

/** `go` commands sent to the engines since the page loaded (each one search). */
function searches(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as { __goCount: number }).__goCount);
}

async function countSearches(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __goCount: number };
    w.__goCount = 0;
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (this: Worker, message: unknown, ...rest: never[]) {
      if (typeof message === 'string' && message.startsWith('go ')) w.__goCount += 1;
      return post.call(this, message, ...rest);
    };
  });
}

/** What is saved for the game: its summary, analysis, list entry and Study index entry. */
function saved(page: Page, id: string) {
  return page.evaluate(async (gameId) => {
    const MODULE = '/src/data/local.ts';
    const { local } = (await import(MODULE)) as typeof import('../src/data/local');
    return {
      summary: (await local.listSummaries()).some((s) => s.gameId === gameId),
      analysis: (await local.getAnalysis(gameId)) !== null,
      listed: (await local.getBackgroundAnalysed()).has(gameId),
      indexed: gameId in (await local.getStudyIndex()).entries,
      current: (await local.getBackgroundState()).current,
    };
  }, id);
}

const menu = (page: Page) => page.getByRole('navigation', { name: 'Main menu' });

/** Leaves the Analysis board: Back goes Home when the board was the first page opened. */
async function leaveBoard(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Back', exact: true }).click();
}

/** Opens the Analysis board from the main menu (Board, then Search's Analysis board row). */
async function openBoard(page: Page): Promise<void> {
  await menu(page).getByRole('link', { name: 'Board' }).click();
  await page.getByRole('button', { name: /Analysis board/ }).click();
  await expect(page.getByRole('heading', { name: 'Analysis' })).toBeVisible();
}

/**
 * Seeds the fixtures, turns the background on with the address flag, and gets the engine file
 * onto the device the way a reader would: the Analysis board. Then goes Home, where it may run.
 */
async function startOnHome(page: Page): Promise<void> {
  await page.route('https://lichess.org/**', (route) => route.abort());
  await seed(page, '/analysis?bgFast=1&bg=on', ANALYSED);
  await page.evaluate(() => localStorage.setItem('cbm.depth', '14'));
  // The board's engine brings the file; the background never downloads it.
  await expect.poll(async () => (await debug(page))?.fileReady, { timeout: ENGINE }).toBe(true);
  expect(await stateOf(page)).toBe('yielded');
  await leaveBoard(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
}

test.describe.configure({ timeout: 240_000 });

test('background - analyses a game while the reader is on Home', async ({ page }) => {
  const workers = engineWorkers(page);
  await startOnHome(page);
  await expect.poll(() => stateOf(page), { timeout: 20_000 }).toBe('running');
  // One engine, the background's.
  await expect.poll(() => workers.size).toBe(1);
  await expect.poll(() => stateOf(page), { timeout: ENGINE }).toBe('done');
  expect(await saved(page, GAME)).toEqual({
    summary: true,
    analysis: true,
    listed: true,
    indexed: true,
    current: null,
  });
  await expect.poll(() => workers.size, { timeout: 15_000 }).toBe(0);
  // The review opens at once: nothing left to analyse.
  await page.goto('/review/lichess%3AHKl8S22m');
  await expect(page.getByRole('navigation', { name: 'Step through the game' })).toBeVisible();
  await expect(page.getByText(/Analyzing|Downloading/)).toHaveCount(0);
});

test('background - stops when a review is opened, and the review finishes the game', async ({
  page,
}) => {
  const workers = engineWorkers(page);
  await startOnHome(page);
  await expect.poll(() => stateOf(page), { timeout: 20_000 }).toBe('running');
  await expect.poll(() => workers.size).toBe(1);
  const background = [...workers][0]!;
  // Opened from Games, inside the app (no reload).
  await menu(page).getByRole('link', { name: 'Games' }).click();
  await page
    .locator('#games-list')
    .getByRole('link', { name: /raphapap/ })
    .click();
  await expect(page.getByRole('navigation', { name: 'Step through the game' })).toBeVisible();
  await expect.poll(() => workers.has(background), { timeout: 15_000 }).toBe(false);
  await expect.poll(() => stateOf(page)).not.toBe('running');
  await expect(page.getByText(/Analyzing/)).toHaveCount(0, { timeout: ENGINE });
  expect((await saved(page, GAME)).analysis).toBe(true);
});

test('background - yields to the Analysis board, and comes back after it is left', async ({
  page,
}) => {
  const workers = engineWorkers(page);
  await startOnHome(page);
  await expect.poll(() => stateOf(page), { timeout: 20_000 }).toBe('running');
  await expect.poll(() => workers.size).toBe(1);
  const background = [...workers][0]!;
  await openBoard(page);
  await expect.poll(() => stateOf(page)).toBe('yielded');
  await expect.poll(() => workers.has(background)).toBe(false);
  await leaveBoard(page);
  // Back once the board's engines have been closed for the (fast) quiet period.
  await expect.poll(() => stateOf(page), { timeout: 20_000 }).toBe('running');
});

test('background - pauses while the page is hidden', async ({ page }) => {
  const workers = engineWorkers(page);
  await startOnHome(page);
  await expect.poll(() => stateOf(page), { timeout: 20_000 }).toBe('running');
  const setVisibility = (state: 'hidden' | 'visible') =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'visibilityState', { value, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, state);
  await setVisibility('hidden');
  await expect.poll(() => stateOf(page)).toBe('paused');
  await expect.poll(() => workers.size).toBe(0);
  await setVisibility('visible');
  await expect.poll(() => stateOf(page), { timeout: 20_000 }).toBe('running');
});

test('background - one tab only', async ({ page, context }) => {
  const workers = engineWorkers(page);
  await startOnHome(page);
  await expect.poll(() => stateOf(page), { timeout: 20_000 }).toBe('running');
  // A second tab of the app, with the engine file ready too.
  const second = await context.newPage();
  const secondWorkers = engineWorkers(second);
  await second.goto('/analysis?bgFast=1');
  await expect.poll(async () => (await debug(second))?.fileReady, { timeout: ENGINE }).toBe(true);
  await leaveBoard(second);
  await expect.poll(() => secondWorkers.size, { timeout: 15_000 }).toBe(0);
  // It waits: the first tab holds the lock.
  await second.waitForTimeout(3_000);
  expect(await stateOf(second)).toBe('waiting');
  expect(secondWorkers.size).toBe(0);
  expect(workers.size).toBe(1);
  // The first tab closes: the second takes over.
  await page.close();
  await expect.poll(() => stateOf(second), { timeout: 20_000 }).toMatch(/running|done/);
});

test('background - Clear saved data stops it, and nothing is saved after', async ({ page }) => {
  const workers = engineWorkers(page);
  await startOnHome(page);
  await expect.poll(() => stateOf(page), { timeout: 20_000 }).toBe('running');
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('link', { name: 'Privacy' }).click();
  await page.getByRole('button', { name: 'Clear saved data' }).click();
  await page.getByRole('button', { name: 'Clear everything' }).click();
  await page.waitForURL(/\/connect$/);
  await expect.poll(() => workers.size, { timeout: 15_000 }).toBe(0);
  await page.waitForTimeout(3_000);
  expect(await saved(page, GAME)).toEqual({
    summary: false,
    analysis: false,
    listed: false,
    indexed: false,
    current: null,
  });
  expect(await stateOf(page)).toBe('off');
});

test('background - resumes the same game after a reload, without searching it all again', async ({
  page,
}) => {
  await countSearches(page);
  await startOnHome(page);
  await expect.poll(() => stateOf(page), { timeout: 20_000 }).toBe('running');
  const before = await searches(page);
  // Part of the game searched, then the app is reloaded.
  await expect
    .poll(async () => (await searches(page)) - before, { timeout: ENGINE })
    .toBeGreaterThan(30);
  expect((await saved(page, GAME)).current).toBe(GAME);
  await page.goto('/analysis?bgFast=1');
  await expect.poll(async () => (await debug(page))?.fileReady, { timeout: ENGINE }).toBe(true);
  await leaveBoard(page);
  const resumedFrom = await searches(page);
  await expect.poll(() => stateOf(page), { timeout: 20_000 }).toBe('running');
  expect((await debug(page))?.current).toBe(GAME);
  await expect.poll(() => stateOf(page), { timeout: ENGINE }).toBe('done');
  // 95 positions: the ones searched before the reload are read from the device.
  const resumed = (await searches(page)) - resumedFrom;
  expect(resumed).toBeLessThan(95 - 25);
  expect((await saved(page, GAME)).analysis).toBe(true);
});

test('background - switched off: nothing runs', async ({ page }) => {
  const workers = engineWorkers(page);
  await page.route('https://lichess.org/**', (route) => route.abort());
  await seed(page, '/analysis?bgFast=1&bg=off', ANALYSED);
  // The board's engine answered: the file is here, as in the tests above.
  await expect(page.getByRole('img', { name: /^Evaluation/ })).toBeVisible({ timeout: ENGINE });
  await leaveBoard(page);
  await page.waitForTimeout(4_000);
  expect(await stateOf(page)).toBe('off');
  expect(workers.size).toBe(0);
});

test.describe('with nothing chosen', () => {
  // R4 Task 7 (owner, 2026-12-11): on by default. No stored choice, as on a reader's device.
  test.use({ storageState: { cookies: [], origins: [] } });

  test('background - on by default: it runs with nothing set', async ({ page }) => {
    const workers = engineWorkers(page);
    await page.route('https://lichess.org/**', (route) => route.abort());
    await seed(page, '/analysis?bgFast=1', ANALYSED, undefined, 'unset');
    expect(await page.evaluate(() => localStorage.getItem('cbm.background'))).toBeNull();
    await page.evaluate(() => localStorage.setItem('cbm.depth', '14'));
    await expect.poll(async () => (await debug(page))?.fileReady, { timeout: ENGINE }).toBe(true);
    await leaveBoard(page);
    await expect.poll(() => stateOf(page), { timeout: 20_000 }).toBe('running');
    await expect.poll(() => workers.size).toBe(1);
  });
});

/**
 * The battery and Data Saver rule (R4 Task 8, owner's decision 5 (a)), with a stand-in battery:
 * on battery it runs from 50%; never below 20%; never with Data Saver on.
 */
test('background - waits on a low battery, and runs once the device is charging', async ({
  page,
}) => {
  const workers = engineWorkers(page);
  await standInPower(page, { level: 0.15, charging: false });
  await startOnHome(page);
  await expect.poll(() => stateOf(page)).toBe('blocked');
  await page.waitForTimeout(3_000);
  expect(await stateOf(page)).toBe('blocked');
  expect(workers.size).toBe(0);
  await setPower(page, { level: 0.6, charging: true });
  await expect.poll(() => stateOf(page), { timeout: 20_000 }).toBe('running');
  await expect.poll(() => workers.size).toBe(1);
});

test('background - the engine closes at once when the battery drops below 50%', async ({
  page,
}) => {
  const workers = engineWorkers(page);
  await standInPower(page, { level: 0.55, charging: false });
  await startOnHome(page);
  await expect.poll(() => stateOf(page), { timeout: 20_000 }).toBe('running');
  await expect.poll(() => workers.size).toBe(1);
  await setPower(page, { level: 0.45 });
  await expect.poll(() => stateOf(page)).toBe('blocked');
  await expect.poll(() => workers.size, { timeout: 5_000 }).toBe(0);
});

test('background - waits while Data Saver is on', async ({ page }) => {
  const workers = engineWorkers(page);
  await standInPower(page, { level: 1, charging: true, saveData: true });
  await startOnHome(page);
  await expect.poll(() => stateOf(page)).toBe('blocked');
  // The Analysis board's engines close after it is left; then none starts.
  await expect.poll(() => workers.size, { timeout: 15_000 }).toBe(0);
  await page.waitForTimeout(3_000);
  expect(await stateOf(page)).toBe('blocked');
  expect(workers.size).toBe(0);
  await setPower(page, { saveData: false });
  await expect.poll(() => stateOf(page), { timeout: 20_000 }).toBe('running');
});
