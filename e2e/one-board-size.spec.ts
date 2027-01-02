import { expect, test, type Page } from '@playwright/test';
import { seed } from './support';

/**
 * One board size (owner, 2026-11-30, U5.1; src/styles/board.css): whatever the screen and the mode,
 * the board is the same size and in the same place, as on chess.com. The review sets it: 390x844
 * 360, iPhone SE 296, 375x812 344, 430x932 400, 402x774 336, iPad as the review's; with the side rail (U7)
 * iPad on its side 648, the 1280x820 desktop drawing 688.
 */
const REVIEW = `/review/${encodeURIComponent('lichess:LAGvRNey')}`;

const board = async (page: Page) => {
  await page.locator('cg-container').first().waitFor();
  const box = await page.locator('cg-container').first().boundingBox();
  if (!box) throw new Error('no board');
  return { x: Math.round(box.x), y: Math.round(box.y), size: Math.round(box.width) };
};

for (const [width, height, side, phone] of [
  [390, 844, 360, true],
  [375, 667, 296, true],
  [375, 812, 344, true],
  [430, 932, 400, true],
  // An iPhone in Safari (owner, 2027-01-01): the height limits the board here.
  [402, 774, 336, true],
  [820, 1180, 608, false],
  // From 1024px wide the side rail takes 88px and the right column 360-420 (U7).
  [1180, 820, 648, false],
  [1280, 820, 688, false],
] as const) {
  test.describe(`${width}x${height}`, () => {
    test.use({ viewport: { width, height }, isMobile: phone, hasTouch: phone });

    test(`one board size - ${width}x${height}: review, analysis, Mirror play and a Study puzzle all ${side}px, in one place`, async ({
      page,
    }) => {
      // Mirror play against a level first (no account yet, so no Mirror to build).
      await page.goto('/mirror');
      await page.getByRole('radio', { name: 'White' }).click();
      await page.getByRole('button', { name: 'Play', exact: true }).click();
      await expect(page).toHaveURL(/\/mirror\/play$/);
      const mirror = await board(page);

      await seed(page, REVIEW, 'LAGvRNey,HKl8S22m,f6WkG3uO');
      const review = await board(page);
      await page.goto(`/study/${encodeURIComponent('lichess:f6WkG3uO#15')}`);
      const study = await board(page);
      await page.goto('/study/practice/opening');
      const practice = await board(page);
      await page.goto('/analysis');
      const analysis = await board(page);

      expect(review.size).toBe(side);
      // The same size and the same place on every screen (owner, 2026-12-01: on a phone the
      // analysis board and Mirror play keep the review's room above the board).
      expect(analysis).toEqual(review);
      expect(mirror).toEqual(review);
      expect(study).toEqual(review);
      expect(practice).toEqual(review);
    });
  });
}
