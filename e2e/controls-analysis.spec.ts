import { expect, test, type Page } from '@playwright/test';
import { seed, stepBar } from './support';

/**
 * The analysis board: the controls that had no test of their own (controls round, 2026-12-09).
 * Back, the step bar's Go to start / Go to end / Flip board, the f key, Rook and Bishop of the
 * promotion list, the switches of the settings sheet that no test had flipped (Threat arrow, Move
 * labels, Show engine lines, Sound), the two "settings" links of the engine lines, and the
 * engine's "Tap to try again".
 */
const RESULT = 60_000;
const board = (page: Page) => page.locator('.cg-wrap').first();
const panel = (page: Page) => page.locator('#analysis-panel');
const movesInAddress = (page: Page) => new URL(page.url()).searchParams.get('moves');
const step = (page: Page, name: string) => stepBar(page).getByRole('button', { name });
const stored = (page: Page) =>
  page.evaluate(
    () => JSON.parse(localStorage.getItem('cbm.analysis') ?? '{}') as Record<string, unknown>,
  );
const sheet = (page: Page) => page.getByRole('dialog').filter({ hasText: 'On the board' });

async function spot(page: Page, square: string): Promise<{ x: number; y: number }> {
  return page.evaluate((name) => {
    const cg = document.querySelector('cg-board')!;
    const box = cg.getBoundingClientRect();
    const white = cg.closest('.cg-wrap')!.classList.contains('orientation-white');
    const file = 'abcdefgh'.indexOf(name[0]!);
    const rank = Number(name[1]) - 1;
    const column = white ? file : 7 - file;
    const row = white ? 7 - rank : rank;
    return {
      x: box.left + ((column + 0.5) * box.width) / 8,
      y: box.top + ((row + 0.5) * box.height) / 8,
    };
  }, square);
}

async function drag(page: Page, from: string, to: string): Promise<void> {
  const start = await spot(page, from);
  const end = await spot(page, to);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move((start.x + end.x) / 2, (start.y + end.y) / 2, { steps: 4 });
  await page.mouse.move(end.x, end.y, { steps: 4 });
  await page.mouse.up();
}

/** No engine: the tests that only move through the board do not wait for one. */
const noEngine = (page: Page) => page.route('**/engines/**', (route) => route.abort());

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('analysis controls - Back returns to Board', async ({ page }) => {
    await noEngine(page);
    await page.route('https://lichess.org/**', (route) => route.abort());
    await seed(page, '/search');
    await page.getByRole('button', { name: /Analysis board/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Analysis' })).toBeVisible();
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page).toHaveURL(/\/search$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Board' })).toBeVisible();
  });

  test('analysis controls - the step bar: Go to start and Go to end', async ({ page }) => {
    await noEngine(page);
    await page.goto('/analysis?moves=e2e4,e7e5,g1f3');
    await stepBar(page).waitFor();
    const said = page.locator('[data-board-said]');
    await expect(said).toContainText('Nf3');
    await expect(step(page, 'Go to end')).toBeDisabled();

    await step(page, 'Go to start').click();
    await expect(said).not.toContainText('Nf3');
    await expect(step(page, 'Go to start')).toBeDisabled();
    await expect(step(page, 'Back one move')).toBeDisabled();
    await expect(step(page, 'Next move')).toBeEnabled();
    // The moves stay in the address: only the place in them changed.
    expect(movesInAddress(page)).toBe('e2e4,e7e5,g1f3');

    await step(page, 'Go to end').click();
    await expect(said).toContainText('Nf3');
    await expect(step(page, 'Go to end')).toBeDisabled();
    await expect(step(page, 'Next move')).toBeDisabled();
  });

  test('analysis controls - Flip board and the f key turn the board round', async ({ page }) => {
    await noEngine(page);
    await page.goto('/analysis?moves=e2e4');
    await stepBar(page).waitFor();
    await expect(board(page)).toHaveClass(/orientation-white/);
    await step(page, 'Flip board').click();
    await expect(board(page)).toHaveClass(/orientation-black/);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press('f');
    await expect(board(page)).toHaveClass(/orientation-white/);
  });

  test('analysis controls - a pawn on the last row: Rook and Bishop are played as chosen', async ({
    page,
  }) => {
    await noEngine(page);
    const line = 'h2h4,g7g5,h4g5,h7h6,g5h6,g8f6,h6h7,h8g8';
    await page.goto(`/analysis?moves=${line}`);
    await stepBar(page).waitFor();
    const picker = page.getByRole('dialog', { name: 'Choose a piece' });

    await drag(page, 'h7', 'h8');
    await picker.getByRole('button', { name: 'Rook' }).click();
    await expect(picker).toHaveCount(0);
    await expect.poll(() => movesInAddress(page)).toBe(`${line},h7h8r`);
    await expect(page.locator('cg-board piece.white.rook')).toHaveCount(3);

    // One step back, and the same pawn becomes a bishop instead.
    await step(page, 'Back one move').click();
    await drag(page, 'h7', 'h8');
    await picker.getByRole('button', { name: 'Bishop' }).click();
    await expect.poll(() => movesInAddress(page)).toBe(`${line},h7h8b`);
    await expect(page.locator('cg-board piece.white.bishop')).toHaveCount(3);
    await expect(page.locator('cg-board piece.white.rook')).toHaveCount(2);
  });

  test('analysis controls - engine lines off: the Suggestions link opens the settings, and on again', async ({
    page,
  }) => {
    await noEngine(page);
    await page.goto('/analysis');
    await stepBar(page).waitFor();
    await page.getByRole('button', { name: 'Analysis settings' }).click();
    const lines = sheet(page).getByRole('switch', { name: 'Show engine lines' });
    await expect(lines).toBeChecked();
    await lines.uncheck();
    expect(await stored(page)).toMatchObject({ lines: false });
    await sheet(page).getByRole('button', { name: 'Close' }).click();
    await expect(sheet(page)).toBeHidden();

    await expect(panel(page)).toContainText('Engine lines are off.');
    await panel(page).getByRole('button', { name: 'Turn them on in the settings.' }).click();
    await expect(sheet(page)).toBeVisible();
    await lines.check();
    expect(await stored(page)).toMatchObject({ lines: true });
    await page.keyboard.press('Escape');
    await expect(sheet(page)).toBeHidden();
    await expect(panel(page)).not.toContainText('Engine lines are off.');
  });

  test('analysis controls - the sheet’s Sound switch is the app’s one sound setting', async ({
    page,
  }) => {
    await noEngine(page);
    await page.goto('/analysis');
    await stepBar(page).waitFor();
    await page.getByRole('button', { name: 'Analysis settings' }).click();
    const sound = sheet(page).getByRole('switch', { name: 'Sound' });
    await expect(sound).toBeChecked();
    await sound.uncheck();
    expect(await page.evaluate(() => localStorage.getItem('cbm.sound'))).toBe('off');

    // Settings shows the same switch, off.
    await page.goto('/settings');
    await expect(page.getByRole('switch', { name: 'Sound' })).not.toBeChecked();
  });

  test('analysis controls - "The engine stopped. Tap to try again." starts the engine again', async ({
    page,
  }) => {
    let broken = true;
    await page.route('**/engines/**', (route) => (broken ? route.abort() : route.fallback()));
    await page.goto('/analysis');
    const retry = page.getByRole('button', { name: 'The engine stopped. Tap to try again.' });
    await expect(retry).toBeVisible({ timeout: 30_000 });
    broken = false;
    await retry.click();
    await expect(retry).toHaveCount(0);
    // The engine answers this time: its suggestions are there.
    await expect(panel(page).getByRole('button').first()).toContainText('Best', {
      timeout: RESULT,
    });
  });
});

test.describe('1180x820', () => {
  test.use({ viewport: { width: 1180, height: 820 } });

  test('analysis controls - Suggestions: the foot says the depth and time; lines off and on again', async ({
    page,
  }) => {
    // With the engine: without it the panel shows "The engine stopped" in place of the lines.
    await page.goto('/analysis?moves=d2d4');
    await stepBar(page).waitFor();
    await page.getByRole('tab', { name: 'Suggestions' }).click();
    await expect(panel(page)).toContainText(/Depth \d+ · \d+ s per move$/);
    // The foot is text only (UX review 2026-12-11): the settings open from the header.
    await expect(panel(page).getByRole('button', { name: /settings/i })).toHaveCount(0);
    await page.getByRole('button', { name: 'Analysis settings' }).click();
    await expect(sheet(page)).toBeVisible();
    await expect(sheet(page).getByRole('heading', { name: 'Settings' })).toBeVisible();

    // Lines off from here: the panel says so, with its own way back to the sheet.
    await sheet(page).getByRole('switch', { name: 'Show engine lines' }).uncheck();
    await sheet(page).getByRole('button', { name: 'Close' }).click();
    await expect(panel(page)).toContainText('Engine lines are off.');
    await panel(page).getByRole('button', { name: 'Turn them on in the settings.' }).click();
    await expect(sheet(page)).toBeVisible();
  });

  test('analysis controls - the Threat arrow switch draws the threat', async ({ page }) => {
    // 1. e4 e5 2. Bc4 Nc6 3. Qh5: Black to move, and Qxf7 is mate if Black passes.
    await page.goto('/analysis?moves=e2e4,e7e5,f1c4,b8c6,d1h5');
    const arrows = page.locator('svg.cg-shapes-below line');
    // The suggestion arrow alone at first.
    await expect(arrows).toHaveCount(1, { timeout: RESULT });
    await page.getByRole('button', { name: 'Analysis settings' }).click();
    const threat = sheet(page).getByRole('switch', { name: 'Threat arrow' });
    await expect(threat).not.toBeChecked();
    await threat.check();
    expect(await stored(page)).toMatchObject({ threat: true });
    await sheet(page).getByRole('button', { name: 'Close' }).click();
    await expect(arrows).toHaveCount(2, { timeout: RESULT });

    await page.getByRole('button', { name: 'Analysis settings' }).click();
    await threat.uncheck();
    await sheet(page).getByRole('button', { name: 'Close' }).click();
    await expect(arrows).toHaveCount(1);
  });

  test('analysis controls - the Move labels switch takes the label off the board', async ({
    page,
  }) => {
    // 2... f6 is a mistake: the board carries its badge once the engine has looked.
    await page.goto('/analysis?moves=e2e4,e7e5,g1f3,f7f6');
    await expect(panel(page)).toContainText('Mistake', { timeout: RESULT });
    const badge = page.locator('[class*="tone-"]');
    await expect(badge).toHaveCount(1);
    await page.getByRole('button', { name: 'Analysis settings' }).click();
    const labels = sheet(page).getByRole('switch', { name: 'Move labels' });
    await expect(labels).toBeChecked();
    await labels.uncheck();
    expect(await stored(page)).toMatchObject({ labels: false });
    await sheet(page).getByRole('button', { name: 'Close' }).click();
    await expect(badge).toHaveCount(0);

    await page.getByRole('button', { name: 'Analysis settings' }).click();
    await labels.check();
    await sheet(page).getByRole('button', { name: 'Close' }).click();
    await expect(badge).toHaveCount(1);
  });
});
