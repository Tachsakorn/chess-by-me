import { expect, test, type Page } from '@playwright/test';
import { seed, stepBar } from './support';

/**
 * Game Review: the controls that had no test of their own (controls round, 2026-12-09). Back,
 * the f key, a chip of the Summary, the Close button of the shortcuts list, and on a big screen
 * the step bar's Go to start, Go to end and Flip board.
 *
 * The fixture game LAGvRNey, analysed, left at 8... d5 (ply 16). The user is Black, so the board
 * opens with Black at the bottom.
 */
const REVIEW = `/review/${encodeURIComponent('lichess:LAGvRNey')}`;
const board = (page: Page) => page.locator('.cg-wrap').first();
const BLACK_DOWN = /orientation-black/;
const WHITE_DOWN = /orientation-white/;

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('review controls - Back returns to the screen the review was opened from', async ({
    page,
  }) => {
    await page.route('https://lichess.org/**', (route) => route.abort());
    await seed(page, '/games');
    await page
      .locator('#games-list')
      .getByRole('link', { name: /EricRosen/ })
      .click();
    await stepBar(page).waitFor();
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page).toHaveURL(/\/games$/);
    await expect(page.getByRole('heading', { level: 1, name: 'My Games' })).toBeVisible();
  });

  test('review controls - Back on a review opened by its address goes Home', async ({ page }) => {
    await page.route('https://lichess.org/**', (route) => route.abort());
    await seed(page, '/');
    // A fresh tab on the review's own address: no screen of the app to go back to.
    await page.goto('about:blank');
    await page.goto(REVIEW);
    await stepBar(page).waitFor();
    await page.getByRole('button', { name: 'Back' }).click();
    await expect.poll(() => new URL(page.url()).pathname).toBe('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
  });

  test('review controls - f turns the board round, and f again turns it back', async ({ page }) => {
    await seed(page, REVIEW);
    await expect(board(page)).toHaveClass(BLACK_DOWN);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press('f');
    await expect(board(page)).toHaveClass(WHITE_DOWN);
    // Caps Lock on: the capital is the same key.
    await page.keyboard.press('F');
    await expect(board(page)).toHaveClass(BLACK_DOWN);
  });

  test('review controls - a chip of the Summary opens that move on the Move tab', async ({
    page,
  }) => {
    await seed(page, REVIEW);
    await page.getByRole('tab', { name: 'Summary', exact: true }).click();
    const panel = page.locator('#review-panel');
    const chip = panel.getByRole('button', { name: '42... c3??' });
    await expect(chip).toBeVisible();
    await chip.click();
    await expect(page.getByRole('tab', { name: 'Move', exact: true })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.getByText('c3 is a blunder')).toBeVisible();
    await expect(
      page.getByRole('list', { name: 'Moves', exact: true }).locator('[aria-current="true"]'),
    ).toHaveText(/c3/);
  });

  test('review controls - the Close button of the shortcuts list closes it', async ({ page }) => {
    await seed(page, REVIEW);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press('?');
    const help = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
    await expect(help).toBeVisible();
    await help.getByRole('button', { name: 'Close' }).click();
    await expect(help).toBeHidden();
    // The keys are the board's again.
    const current = page
      .getByRole('list', { name: 'Moves', exact: true })
      .locator('[aria-current="true"]');
    await expect(current).toHaveText(/d5/);
    await page.keyboard.press('ArrowRight');
    await expect(current).toHaveText(/exd6/);
  });
});

test.describe('1280x820', () => {
  test.use({ viewport: { width: 1280, height: 820 } });
  const title = (page: Page) => page.getByRole('tabpanel').locator('.t-move-title');
  const step = (page: Page, name: string) => stepBar(page).getByRole('button', { name });

  test('review controls - the step bar: Go to start, Next, Previous and Go to end', async ({
    page,
  }) => {
    await seed(page, REVIEW);
    await expect(title(page)).toContainText('8... d5');

    await step(page, 'Go to start').click();
    await expect(title(page)).toHaveCount(0); // the start: no move yet
    await expect(step(page, 'Go to start')).toBeDisabled();
    await expect(step(page, 'Previous move')).toBeDisabled();

    await step(page, 'Next move').click();
    await expect(title(page)).toContainText('1. e4');
    await step(page, 'Next move').click();
    await expect(title(page)).toContainText('1... e5');
    await step(page, 'Previous move').click();
    await expect(title(page)).toContainText('1. e4');

    await step(page, 'Go to end').click();
    await expect(title(page)).toContainText('43. Rh8#');
    await expect(step(page, 'Go to end')).toBeDisabled();
    await expect(step(page, 'Next move')).toBeDisabled();
    await expect(step(page, 'Go to start')).toBeEnabled();
  });

  test('review controls - the step bar: Flip board turns the board round, and back', async ({
    page,
  }) => {
    await seed(page, REVIEW);
    await expect(board(page)).toHaveClass(BLACK_DOWN);
    await step(page, 'Flip board').click();
    await expect(board(page)).toHaveClass(WHITE_DOWN);
    await step(page, 'Flip board').click();
    await expect(board(page)).toHaveClass(BLACK_DOWN);
  });
});
