import { expect, test } from '@playwright/test';
import { seed } from './support';

/**
 * The board size rule of UI v5 (docs/ui-v3-plan.md 2.5): the board takes what is left, in whole
 * multiples of 8. 390x844 is the drawing: a 360px board. Walnut + Forest (2026-12-01, drawing
 * FINAL 3): on a phone the evaluation runs across the top of the board, as wide as it, with the
 * player strips right above and below the board (32px; 28px on a short phone).
 */
const REVIEW = `/review/${encodeURIComponent('lichess:LAGvRNey')}`;

// A phone: scrollbars float over the page (a desktop window keeps a gutter for one).
test.use({ isMobile: true, hasTouch: true });

for (const [width, height, side, strip] of [
  [390, 844, 360, 32],
  [375, 667, 296, 28],
  [430, 932, 400, 32],
] as const) {
  test(`board size - ${width}x${height}: ${side}px, the bar across, the strips on the board`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await seed(page, '/settings', 'LAGvRNey', 0);
    await page.goto(REVIEW);
    await page.locator('cg-container').first().waitFor();
    const board = await page.locator('cg-container').first().boundingBox();
    const bar = page.getByRole('img', { name: /^Evaluation/ });
    const strips = page.locator('[data-strip]');
    await expect(strips).toHaveCount(2);
    const barBox = await bar.boundingBox();
    const top = await strips.nth(0).boundingBox();
    const bottom = await strips.nth(1).boundingBox();
    if (!board || !barBox || !top || !bottom) throw new Error('not laid out');
    expect(board.width).toBe(side);
    expect(board.height).toBe(side);
    expect(side % 8).toBe(0);
    expect(barBox.width).toBe(side);
    expect(barBox.x).toBe(board.x);
    expect(barBox.y + barBox.height).toBeLessThanOrEqual(top.y);
    // centred: as much room on the left of the board as on its right
    const room = await page.evaluate(() => document.documentElement.clientWidth);
    expect(Math.abs(board.x - (room - board.x - board.width))).toBeLessThanOrEqual(1);
    expect(top.height).toBe(strip);
    expect(top.y + top.height).toBe(board.y);
    expect(bottom.y).toBe(board.y + board.height);
    // One screen: nothing to scroll.
    expect(await page.evaluate(() => document.scrollingElement!.scrollHeight)).toBeLessThanOrEqual(
      height,
    );
  });
}
