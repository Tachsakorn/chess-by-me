import { expect, test, type Page } from '@playwright/test';

/**
 * Accessibility round 1: a whole Mirror game with the keyboard alone. The moves are typed into the
 * move field of the Study puzzles (R3, owner 2026-12-08), shown where there is a mouse or a
 * trackpad, and on a touch-only device once a key is pressed; Tab reaches everything else.
 * Against a level: no account is needed.
 */
const REPLY = 30_000;
const field = (page: Page) => page.getByRole('textbox', { name: 'Your move' });
const alert = (page: Page) => page.locator('[data-move-field] [role="alert"]');
const moves = (page: Page) => page.getByRole('list', { name: 'Moves' });

const focused = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return 'body';
    const label = el instanceof HTMLInputElement ? el.labels?.[0]?.textContent : null;
    return (el.getAttribute('aria-label') ?? label ?? el.textContent ?? '').trim();
  });

/** Presses Tab until the control of that name has focus, as a keyboard user gets there. */
async function tabTo(page: Page, name: string): Promise<void> {
  for (let i = 0; i < 30; i++) {
    if ((await focused(page)) === name) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Tab never reached "${name}"`);
}

async function enter(page: Page, move: string): Promise<void> {
  await page.keyboard.type(move);
  await page.keyboard.press('Enter');
}

/** From the setup screen to the board, keys only: White, Practice, Play. */
async function startWithKeys(page: Page): Promise<void> {
  await page.goto('/mirror');
  await page.getByRole('heading', { level: 1 }).waitFor();
  for (let i = 0; i < 30 && !/^(White|Random|Black)$/.test(await focused(page)); i++) {
    await page.keyboard.press('Tab');
  }
  await page.keyboard.press('Home');
  await expect(page.getByRole('radio', { name: 'White' })).toBeChecked();
  await tabTo(page, 'Play');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/mirror\/play$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(field(page)).toBeEditable({ timeout: REPLY });
}

for (const [width, height] of [
  [390, 844],
  [1280, 820],
] as const) {
  test(`mirror keyboard - ${width}x${height}: a whole game, from the setup to Play again`, async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width, height });
    await startWithKeys(page);

    await tabTo(page, 'Your move');
    await enter(page, 'e4');
    await expect(field(page)).toHaveValue('');
    await expect(moves(page)).toContainText('e4');
    // The bot's reply is spoken; focus stays in the field, ready for the next move.
    await expect(page.locator('[data-bot-said]')).toHaveText(/^Level \d+ played \S+\.$/, {
      timeout: REPLY,
    });
    await expect(field(page)).toBeFocused();
    await expect(field(page)).toBeEditable();

    // A move that cannot be played says so and moves nothing.
    await enter(page, 'Ke5');
    await expect(alert(page)).toHaveText("Ke5 isn't a legal move here.");
    await page.keyboard.press('Escape');
    await expect(alert(page)).toHaveCount(0);
    await enter(page, 'g1f3');
    await expect(moves(page)).toContainText('Nf3');
    await expect(field(page)).toBeEditable({ timeout: REPLY });

    // Take back twice: with nothing left to take back its button turns off, and focus goes to the
    // field instead of nowhere.
    await tabTo(page, 'Take back');
    await page.keyboard.press('Enter');
    await expect(moves(page)).not.toContainText('Nf3');
    await page.keyboard.press('Enter');
    await expect(field(page)).toBeFocused();
    await enter(page, 'd4');
    await expect(moves(page)).toContainText('d4');
    await expect(field(page)).toBeEditable({ timeout: REPLY });

    // Resign asks; Escape goes back to the button, Enter on Resign ends the game.
    await tabTo(page, 'Resign');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    expect(await focused(page)).toBe('Resign');
    await page.keyboard.press('Enter');
    await expect(
      page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }),
    ).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Enter');

    // The result has focus, not a button: a move typed as the game ends presses nothing.
    await expect(page.getByRole('heading', { name: 'You lost' })).toBeFocused();
    await expect(field(page)).toHaveCount(0);
    await tabTo(page, 'Play again');
    await page.keyboard.press('Enter');
    await expect(field(page)).toBeFocused();
    await expect(field(page)).toBeEditable({ timeout: REPLY });
    await enter(page, 'e4');
    await expect(moves(page)).toContainText('e4');
  });
}

for (const [width, height] of [
  [320, 568],
  [375, 667],
  [390, 844],
  [667, 375],
  [820, 1180],
] as const) {
  test(`mirror keyboard - ${width}x${height}: the field and its error fit on the one screen`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await startWithKeys(page);
    await tabTo(page, 'Your move');
    await enter(page, 'Nf9');
    await expect(alert(page)).toBeVisible();
    const layout = await page.evaluate(() => {
      const box = (el: Element) => el.getBoundingClientRect();
      const form = document.querySelector('[data-move-field] > div')!;
      const error = document.querySelector('[data-move-field] [role="alert"]')!;
      const resign = [...document.querySelectorAll('button')].find((b) =>
        b.textContent?.includes('Resign'),
      )!;
      return {
        scroll: document.scrollingElement!.scrollHeight - innerHeight,
        resignBelowEdge: box(resign).bottom - innerHeight,
        fieldOverActions: box(form).bottom - box(resign).top,
        errorCut: error.scrollHeight - error.clientHeight,
        board: box(document.querySelector('cg-board')!).bottom - box(form).top,
        wide: box(form).left > box(document.querySelector('cg-board')!).right,
      };
    });
    expect(layout.scroll).toBeLessThanOrEqual(0);
    expect(layout.resignBelowEdge).toBeLessThanOrEqual(0);
    expect(layout.fieldOverActions).toBeLessThanOrEqual(0);
    expect(layout.errorCut).toBeLessThanOrEqual(0);
    if (!layout.wide) expect(layout.board).toBeLessThanOrEqual(0);
  });
}

test('mirror keyboard - 1280x820: the field keeps its place from before the first move', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 820 });
  await startWithKeys(page);
  const before = await field(page).boundingBox();
  await tabTo(page, 'Your move');
  await enter(page, 'e4');
  await expect(moves(page)).toContainText('e4');
  expect(await field(page).boundingBox()).toEqual(before);
});

test.describe('touch only', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('mirror keyboard - touch only: no field until a key is pressed, nothing moves', async ({
    page,
  }) => {
    await page.goto('/mirror');
    await page.getByRole('radio', { name: 'White' }).tap();
    await page.getByRole('button', { name: 'Play', exact: true }).tap();
    await page.locator('cg-board').waitFor();
    await expect(field(page)).toBeHidden();
    const board = await page.locator('cg-board').boundingBox();
    await page.keyboard.press('Tab');
    await expect(field(page)).toBeVisible();
    expect(await page.locator('cg-board').boundingBox()).toEqual(board);
  });
});
