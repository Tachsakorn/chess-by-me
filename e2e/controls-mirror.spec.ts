import { expect, test, type Page } from '@playwright/test';
import { choose } from './support';

/**
 * Mirror: the controls that had no test of their own (controls round, 2026-12-09). On the setup
 * screen the Level list, Play as Black and Random, Mode back to Practice and the time sheet's
 * Close; on the play screen of a phone, Back (which asks before leaving a game that goes on).
 * No account: the bot plays a level.
 */
const REPLY = 60_000;
const moves = (page: Page) => page.getByRole('list', { name: 'Moves' }).getByRole('listitem');
const boardWrap = (page: Page) => page.locator('.cg-wrap').first();
const choices = (page: Page) =>
  page.evaluate(
    () => JSON.parse(localStorage.getItem('cbm.mirror') ?? '{}') as Record<string, unknown>,
  );

async function setup(page: Page): Promise<void> {
  await page.goto('/dev/seed/?none=1&go=%2Fmirror');
  await page.waitForURL(/\/mirror$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Mirror' })).toBeVisible();
}

/** Taps two squares of the board, whichever way round it is. */
async function tap(page: Page, ...squares: string[]): Promise<void> {
  for (const square of squares) {
    const spot = await page.evaluate((name) => {
      const board = document.querySelector('cg-board')!;
      const box = board.getBoundingClientRect();
      const white = board.closest('.cg-wrap')!.classList.contains('orientation-white');
      const file = 'abcdefgh'.indexOf(name[0]!);
      const rank = Number(name[1]) - 1;
      return {
        x: box.left + (((white ? file : 7 - file) + 0.5) * box.width) / 8,
        y: box.top + (((white ? 7 - rank : rank) + 0.5) * box.height) / 8,
      };
    }, square);
    await page.mouse.click(spot.x, spot.y);
  }
}

test.use({ viewport: { width: 390, height: 844 } });

test('mirror controls - the Level list sets the level the bot plays at', async ({ page }) => {
  await setup(page);
  const level = page.getByRole('combobox', { name: 'Level' });
  await expect(level).toHaveText('1500');
  await choose(level, '1300');
  await expect(level).toHaveText('1300');
  expect(await choices(page)).toMatchObject({ level: 1300 });

  await page.getByRole('radio', { name: 'White' }).click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page).toHaveURL(/\/mirror\/play$/);
  await expect(page.getByText('Level 1300')).toBeVisible();
  await expect(page.getByText('Level 1500')).toHaveCount(0);
});

test('mirror controls - Play as Black puts Black at the bottom, and the bot moves first', async ({
  page,
}) => {
  await setup(page);
  const black = page.getByRole('radio', { name: 'Black' });
  await black.click();
  await expect(black).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('radio', { name: 'White' })).toHaveAttribute('aria-checked', 'false');
  expect(await choices(page)).toMatchObject({ color: 'black' });

  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page).toHaveURL(/\/mirror\/play$/);
  await expect(boardWrap(page)).toHaveClass(/orientation-black/);
  // White is the bot's: its first move comes without one of the user's.
  await expect(moves(page)).toHaveCount(1, { timeout: REPLY });
});

test('mirror controls - Play as Random is kept, and a game starts with one colour or the other', async ({
  page,
}) => {
  await setup(page);
  await page.getByRole('radio', { name: 'White' }).click();
  const random = page.getByRole('radio', { name: 'Random' });
  await random.click();
  await expect(random).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('radio', { name: 'White' })).toHaveAttribute('aria-checked', 'false');
  expect(await choices(page)).toMatchObject({ color: 'random' });
  // Still chosen on the next visit.
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Random' })).toHaveAttribute('aria-checked', 'true');

  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page).toHaveURL(/\/mirror\/play$/);
  await expect(boardWrap(page)).toHaveClass(/orientation-(white|black)/);
});

test('mirror controls - Mode: Serious, then Practice again, is the mode of the game', async ({
  page,
}) => {
  await setup(page);
  const practice = page.getByRole('radio', { name: 'Practice' });
  const serious = page.getByRole('radio', { name: 'Serious' });
  await serious.click();
  await expect(serious).toHaveAttribute('aria-checked', 'true');
  expect(await choices(page)).toMatchObject({ mode: 'serious' });
  await practice.click();
  await expect(practice).toHaveAttribute('aria-checked', 'true');
  await expect(serious).toHaveAttribute('aria-checked', 'false');
  expect(await choices(page)).toMatchObject({ mode: 'practice' });

  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page).toHaveURL(/\/mirror\/play$/);
  await expect(page.getByText('5+0 · Practice', { exact: true })).toBeVisible();
  // Practice: Take back is offered (Serious has none).
  await expect(page.getByRole('button', { name: 'Take back' })).toBeVisible();
});

test('mirror controls - the time sheet: Close and Escape leave the time as it was', async ({
  page,
}) => {
  await setup(page);
  const row = page.getByRole('button', { name: /^Time control/ });
  await expect(row).toContainText('5+0 Blitz');
  const sheet = page.getByRole('dialog', { name: 'Time control' });

  await row.click();
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('radio', { checked: true })).toHaveAccessibleName(/^5\+0 /);
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(sheet).toBeHidden();
  await expect(row).toContainText('5+0 Blitz');

  await row.click();
  await expect(sheet).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(row).toContainText('5+0 Blitz');
});

test('mirror controls - play: Back before the first move returns to the setup without asking', async ({
  page,
}) => {
  await setup(page);
  await page.getByRole('radio', { name: 'White' }).click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page).toHaveURL(/\/mirror\/play$/);
  await page.locator('cg-board').waitFor();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page).toHaveURL(/\/mirror$/);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
});

test('mirror controls - play: Back in a game that goes on asks first; Cancel stays, Leave resigns', async ({
  page,
}) => {
  await setup(page);
  await page.getByRole('radio', { name: 'White' }).click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page).toHaveURL(/\/mirror\/play$/);
  await page.locator('cg-board').waitFor();
  await expect(page.getByText('Getting the engine ready')).toHaveCount(0, { timeout: REPLY });
  await tap(page, 'e2', 'e4');
  await expect(moves(page).first()).toHaveText('1.e4');

  await page.getByRole('button', { name: 'Back', exact: true }).click();
  const ask = page.getByRole('alertdialog', { name: 'Leave this game?' });
  await expect(ask).toBeVisible();
  await expect(ask).toContainText('It counts as a resignation.');
  await ask.getByRole('button', { name: 'Cancel' }).click();
  await expect(ask).toBeHidden();
  await expect(page).toHaveURL(/\/mirror\/play$/);
  // The game goes on: nothing was resigned.
  await expect(page.getByRole('heading', { name: 'You lost' })).toHaveCount(0);
  await expect(moves(page).first()).toHaveText('1.e4');

  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await ask.getByRole('button', { name: 'Leave' }).click();
  await expect(page).toHaveURL(/\/mirror$/);
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
});
