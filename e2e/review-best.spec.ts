import { expect, test, type Page } from '@playwright/test';
import { seed } from './support';

/**
 * Best on the review of a phone (2026-12-01, the chess.com reference): on 8... d5?! the engine's
 * best move 8... Nh6 goes on the board in its place, from the analysis already made (no engine),
 * with its badge, its card, its evaluation, Best greyed and Next turned into Resume; Resume, Next,
 * Previous and the move strip go back to the game. The seed has LAGvRNey analysed at 8... d5.
 */
const REVIEW = `/review/${encodeURIComponent('lichess:LAGvRNey')}`;

const card = (page: Page) => page.locator('[data-card="move"]');
const boardSays = (page: Page) => page.locator('[data-palette]').first().getAttribute('aria-label');
const evalSays = (page: Page) =>
  page
    .getByRole('img', { name: /^Evaluation/ })
    .first()
    .getAttribute('aria-label');
const best = (page: Page) => page.getByRole('button', { name: "Play the engine's best move" });
const resume = (page: Page) => page.getByRole('button', { name: 'Resume the game move' });
const next = (page: Page) => page.getByRole('button', { name: 'Next', exact: true });
const strip = (page: Page) => page.getByRole('list', { name: 'Moves', exact: true });

/** At 8... d5?!, the game move, as the seed leaves it. */
async function atTheMistake(page: Page) {
  await expect(card(page)).toContainText('d5 is inaccurate');
  await expect(card(page)).toContainText('+1.2 → +2.0');
  expect(await evalSays(page)).toContain('+2.0');
  expect(await boardSays(page)).toContain('8... d5');
  await expect(next(page)).toBeVisible();
  await expect(resume(page)).toHaveCount(0);
  await expect(best(page)).toBeEnabled();
}

/** Best pressed: 8... Nh6 in place of d5. */
async function inBest(page: Page) {
  await expect(card(page)).toContainText('Nh6 is best');
  await expect(card(page)).toContainText('+1.2 → +1.2');
  await expect(card(page)).toContainText('Better than the game move 8... d5?!');
  expect(await evalSays(page)).toContain('+1.2');
  expect(await boardSays(page)).toBe('Board after 8... Nh6, the best move');
  await expect(resume(page)).toBeVisible();
  await expect(next(page)).toHaveCount(0);
  await expect(best(page)).toBeDisabled();
}

async function swipe(page: Page, distance: number) {
  const box = (await strip(page).boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const y = box.y + box.height / 2;
  let x = box.x + box.width * 0.8;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 0; i < 12; i += 1) {
    x -= distance / 12;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(800);
}

test.use({ isMobile: true, hasTouch: true });

for (const [width, height] of [
  [390, 844],
  [375, 667],
  [320, 568],
  [430, 932],
  [820, 1180],
] as const) {
  test(`review best - ${width}x${height}: Best puts the best move in place, Resume brings the game move back`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await seed(page, REVIEW);
    await atTheMistake(page);
    const boardBox = await page.locator('cg-container').first().boundingBox();
    const cardBox = await card(page).boundingBox();
    // No engine: the best move's position comes from the analysis already made.
    const engine: string[] = [];
    page.on('request', (request) => {
      if (/stockfish/i.test(request.url())) engine.push(request.url());
    });

    await best(page).click();
    await inBest(page);
    // The star badge on the square it went to (h6), with the last move's squares lit.
    await expect(page.locator('[class*="badge"][style*="--col"] svg')).toHaveCount(1);
    // Same place and size for the board and the card: nothing moves.
    expect(await page.locator('cg-container').first().boundingBox()).toEqual(boardBox);
    expect(await card(page).boundingBox()).toEqual(cardBox);
    expect(await page.evaluate(() => document.scrollingElement!.scrollHeight)).toBeLessThanOrEqual(
      height,
    );

    await resume(page).click();
    await atTheMistake(page);
    expect(engine).toEqual([]);
  });
}

test.describe('review best', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('Show keeps working while the best move is shown', async ({ page }) => {
    await seed(page, REVIEW);
    await best(page).click();
    await inBest(page);
    const show = page.getByRole('button', { name: "Show the engine's best move" });
    await show.click();
    await expect(show).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('svg.cg-shapes-below line')).toHaveCount(1);
    await show.click();
    await expect(page.locator('svg.cg-shapes-below line')).toHaveCount(0);
  });

  test('Best is greyed on a move that was the best already (9. exd6)', async ({ page }) => {
    await seed(page, REVIEW);
    await next(page).click();
    await expect(card(page)).toContainText('exd6 is');
    await expect(best(page)).toBeDisabled();
  });

  test('Next leaves it for the game move after, Previous for the position before', async ({
    page,
  }) => {
    await seed(page, REVIEW);
    await best(page).click();
    await inBest(page);
    await next(page).or(resume(page)).first().waitFor();
    // Resume is where Next was: the step forward is the strip's arrow, and the key.
    await page.getByRole('button', { name: 'Next move', exact: true }).click();
    await expect(card(page)).toContainText('exd6 is');
    await expect(next(page)).toBeVisible();

    await page.getByRole('button', { name: 'Previous move', exact: true }).click(); // 8... d5
    await best(page).click();
    await inBest(page);
    await page.getByRole('button', { name: 'Previous move', exact: true }).click();
    await expect(card(page)).toContainText('h3 is');
    await expect(next(page)).toBeVisible();
    await expect(resume(page)).toHaveCount(0);
  });

  test('a tap or a slide on the move strip leaves it for the game', async ({ page }) => {
    await seed(page, REVIEW);
    await best(page).click();
    await inBest(page);
    await strip(page).getByRole('button', { name: '9. exd6' }).click();
    await expect(card(page)).toContainText('exd6 is');
    await expect(next(page)).toBeVisible();

    await page.getByRole('button', { name: 'Previous move', exact: true }).click();
    await best(page).click();
    await inBest(page);
    await swipe(page, 200);
    await expect(resume(page)).toHaveCount(0);
    await expect(next(page)).toBeVisible();
    await expect(card(page)).not.toContainText('Nh6 is best');
  });

  test('Back to game is Resume', async ({ page }) => {
    await seed(page, REVIEW);
    await best(page).click();
    await inBest(page);
    await page.getByRole('button', { name: 'Back to game' }).click();
    await atTheMistake(page);
  });
});
