import { expect, test } from '@playwright/test';
import { seed } from './support';

/**
 * The foot of the review on a phone (Walnut + Forest, 2026-12-01, drawing FINAL 3): Show draws
 * the engine's best move and hides it again, Best plays it on the board as a move of one's own,
 * Flip turns the board, Next and the move strip step through the game. The seed has LAGvRNey
 * analysed and open at move 16.
 */
test.use({ viewport: { width: 390, height: 844 } });

const review = `/review/${encodeURIComponent('lichess:LAGvRNey')}`;

test('review bar - Show draws the best move, a second tap hides it', async ({ page }) => {
  await seed(page, review);
  const show = page.getByRole('button', { name: "Show the engine's best move" });
  await expect(show).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('svg.cg-shapes-below line')).toHaveCount(0);

  await show.click();
  await expect(show).toHaveAttribute('aria-pressed', 'true');
  // The arrow, and the ring on the square it goes to.
  await expect(page.locator('svg.cg-shapes-below line')).toHaveCount(1);
  await expect(page.locator('svg.cg-shapes-below circle')).toHaveCount(1);

  // It follows the position: still one arrow after a step.
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.locator('svg.cg-shapes-below line')).toHaveCount(1);

  await show.click();
  await expect(show).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('svg.cg-shapes-below line')).toHaveCount(0);
});

test('review bar - Best plays the best move as a line of your own', async ({ page }) => {
  await seed(page, review);
  // On 8... d5?!: the engine's 8... Nh6 in its place (review-best.spec has the rest).
  await page.getByRole('button', { name: "Play the engine's best move" }).click();
  await expect(page.getByText(/^Your line · from move \d+$/)).toBeVisible();
  await page.getByRole('button', { name: 'Back to game' }).click();
  await expect(page.getByRole('tab', { name: 'Move', exact: true })).toBeVisible();
});

test('review bar - Next, the move strip and Flip', async ({ page }) => {
  await seed(page, review);
  const strip = page.getByRole('list', { name: 'Moves', exact: true });
  const current = strip.locator('[aria-current="true"]');
  await expect(current).toHaveText(/d5/);

  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(current).toHaveText(/exd6/);
  await page.getByRole('button', { name: 'Previous move' }).click();
  await expect(current).toHaveText(/d5/);
  await strip.getByRole('button', { name: '9... Bxd6' }).click();
  await expect(current).toHaveText(/Bxd6/);

  const bottomName = page.locator('[class*="player"]').last();
  const before = await bottomName.textContent();
  await page.getByRole('button', { name: 'Flip board' }).click();
  await expect(bottomName).not.toHaveText(before ?? '');
});

test('review bar - the page fits the screen, nothing under the foot bar', async ({ page }) => {
  for (const size of [
    { width: 390, height: 844 },
    { width: 375, height: 667 },
  ]) {
    await page.setViewportSize(size);
    await seed(page, review);
    const scroll = await page.evaluate(() => document.scrollingElement!.scrollHeight);
    expect(scroll).toBeLessThanOrEqual(size.height);
    const bar = await page.getByRole('navigation', { name: 'Step through the game' }).boundingBox();
    const strip = await page.getByRole('list', { name: 'Moves', exact: true }).boundingBox();
    expect(strip!.y + strip!.height).toBeLessThanOrEqual(bar!.y + 1);
  }
});
