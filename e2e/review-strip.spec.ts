import { expect, test, type Page } from '@playwright/test';
import { seed } from './support';

/**
 * The move strip of the review on a phone (2026-12-01): sliding it changes the move on the board
 * as it goes (the card, the board, the evaluation and the badge with it), as on chess.com; a
 * change from Next centres the move again without the strip jumping back and forth; sliding in a
 * line of one's own goes back to the game. The seed has LAGvRNey analysed and open at 8... d5.
 */
const REVIEW = `/review/${encodeURIComponent('lichess:LAGvRNey')}`;

const strip = (page: Page) => page.getByRole('list', { name: 'Moves', exact: true });
const current = (page: Page) => strip(page).locator('[aria-current="true"]');
const card = (page: Page) => page.locator('[data-card="move"]');
const boardSays = (page: Page) => page.locator('[data-palette]').first().getAttribute('aria-label');
const evalSays = (page: Page) =>
  page
    .getByRole('img', { name: /^Evaluation/ })
    .first()
    .getAttribute('aria-label');

/**
 * A finger dragging the strip to the left by `distance` px, through real touch events. With `stop`
 * the finger rests before it lifts, so the strip does not fling on past where it was aimed.
 */
async function swipe(page: Page, distance: number, stop = false) {
  const box = (await strip(page).boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const y = box.y + box.height / 2;
  let x = box.x + box.width * 0.8;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  const steps = 12;
  for (let i = 0; i < steps; i += 1) {
    x -= distance / steps;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
    await page.waitForTimeout(16);
  }
  if (stop) {
    await page.waitForTimeout(200);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
    await page.waitForTimeout(100);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(800); // the slide comes to rest
}

/** How far the move on the board is from the middle of the strip, in px. */
const offCentre = (page: Page) =>
  strip(page).evaluate((list) => {
    const on = list.querySelector<HTMLElement>('[aria-current="true"]')!;
    const a = on.getBoundingClientRect();
    const b = list.getBoundingClientRect();
    return Math.abs(a.left + a.width / 2 - (b.left + b.width / 2));
  });

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test('review strip - a swipe changes the move, and the card, board, evaluation and badge follow', async ({
  page,
}) => {
  await seed(page, REVIEW);
  await expect(current(page)).toHaveAttribute('aria-label', '8... d5');
  const before = {
    card: await card(page).innerText(),
    board: await boardSays(page),
    evaluation: await evalSays(page),
    badge: await page.locator('[class*="badge"][style*="--col"]').first().innerHTML(),
  };
  // Show on: the best move's arrow follows the new move too.
  await page.getByRole('button', { name: "Show the engine's best move" }).click();

  // Slide 9. exd6 (Best at +1.8, where 8... d5 is an Inaccuracy at +2.0, so the badge and the
  // evaluation must change; 9... Bxd6 and 10. hxg4 stay at +2.0) to the
  // middle. The distance is measured, not fixed, so a change to the strip's type or spacing does
  // not land the slide on another move of the same quality.
  const distance = await strip(page).evaluate((list) => {
    const centre = (element: Element) => {
      const box = element.getBoundingClientRect();
      return box.left + box.width / 2;
    };
    const target = list.querySelector('[aria-label="9. exd6"]')!;
    return centre(target) - centre(list.querySelector('[aria-current="true"]')!);
  });
  await swipe(page, distance, true);
  const label = (await current(page).getAttribute('aria-label'))!;
  expect(label).toBe('9. exd6');
  // The move in the middle of the strip is the one on the board.
  expect(await offCentre(page)).toBeLessThanOrEqual(2);
  const san = label.split(' ').at(-1)!;
  await expect(card(page)).toContainText(`${san} is`);
  expect(await card(page).innerText()).not.toBe(before.card);
  expect(await boardSays(page)).toContain(san);
  expect(await boardSays(page)).not.toBe(before.board);
  expect(await evalSays(page)).not.toBe(before.evaluation);
  expect(await page.locator('[class*="badge"][style*="--col"]').first().innerHTML()).not.toBe(
    before.badge,
  );
  await expect(page.locator('svg.cg-shapes-below line')).toHaveCount(1);
});

test('review strip - Next centres the next move once, without the strip going back and forth', async ({
  page,
}) => {
  await seed(page, REVIEW);
  await expect(current(page)).toHaveAttribute('aria-label', '8... d5');
  const start = await strip(page).evaluate((list) => list.scrollLeft);
  // Every scroll position of the strip from the tap on Next until it rests.
  await strip(page).evaluate((list) => {
    const seen: number[] = [];
    (window as unknown as { seen: number[] }).seen = seen;
    list.addEventListener('scroll', () => seen.push(list.scrollLeft));
  });
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.waitForTimeout(600);
  await expect(current(page)).toHaveAttribute('aria-label', '9. exd6');
  const seen = await page.evaluate(() => (window as unknown as { seen: number[] }).seen);
  // Forward only, never back: no feedback between the selection and the scroll.
  for (let i = 1; i < seen.length; i += 1) expect(seen[i]!).toBeGreaterThanOrEqual(seen[i - 1]!);
  expect(seen.at(-1) ?? start).toBeGreaterThan(start);
  expect(await offCentre(page)).toBeLessThanOrEqual(2);
  // Still 9. exd6: the strip's own scroll picked nothing.
  await page.waitForTimeout(300);
  await expect(current(page)).toHaveAttribute('aria-label', '9. exd6');
});

test('review strip - a tap on a move and the arrows centre it; a wheel slides it too', async ({
  page,
}) => {
  await seed(page, REVIEW);
  await strip(page).getByRole('button', { name: '10. hxg4' }).click();
  await expect(current(page)).toHaveAttribute('aria-label', '10. hxg4');
  await expect.poll(() => offCentre(page)).toBeLessThanOrEqual(2);
  await page.getByRole('button', { name: 'Previous move' }).click();
  await expect(current(page)).toHaveAttribute('aria-label', '9... Bxd6');
  await expect.poll(() => offCentre(page)).toBeLessThanOrEqual(2);

  const box = (await strip(page).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(250, 0);
  await expect(current(page)).not.toHaveAttribute('aria-label', '9... Bxd6');
});

test('review strip - sliding in a line of your own goes back to the game', async ({ page }) => {
  await seed(page, REVIEW);
  // Best on 8... d5?! (8. h3 before it was the best move already: Best is greyed there).
  await page.getByRole('button', { name: "Play the engine's best move" }).click();
  await expect(page.getByText(/^Your line · from move \d+$/)).toBeVisible();
  await swipe(page, 200);
  await expect(page.getByText(/^Your line · from move \d+$/)).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Move', exact: true })).toBeVisible();
  await expect(current(page)).toHaveCount(1);
});

for (const [width, height] of [
  [390, 844],
  [375, 667],
  [320, 568],
  [430, 932],
  [820, 1180],
] as const) {
  test(`review strip - ${width}x${height}: centred, both arrows shown, a swipe moves the board`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await seed(page, REVIEW);
    await expect(current(page)).toHaveAttribute('aria-label', '8... d5');
    expect(await offCentre(page)).toBeLessThanOrEqual(2);
    for (const name of ['Previous move', 'Next move']) {
      const arrow = (await page.getByRole('button', { name, exact: true }).boundingBox())!;
      expect(arrow.x).toBeGreaterThanOrEqual(0);
      expect(arrow.x + arrow.width).toBeLessThanOrEqual(width);
    }
    const board = (await page.locator('cg-container').first().boundingBox())!;
    const before = await boardSays(page);
    await swipe(page, 180);
    expect(await boardSays(page)).not.toBe(before);
    // The board never moves or changes size.
    expect(await page.locator('cg-container').first().boundingBox()).toEqual(board);
    expect(await page.evaluate(() => document.scrollingElement!.scrollHeight)).toBeLessThanOrEqual(
      height,
    );
  });
}
