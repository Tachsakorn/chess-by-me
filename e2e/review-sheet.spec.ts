import { expect, test, type Page } from '@playwright/test';
import { seed } from './support';

/**
 * The white sheet under the review board (UI v5, U3): the panel ends above the step bar, All
 * Moves is a table that scrolls to whole rows (owner, 2026-11-30: the U2b report showed half a
 * row at the top on an iPhone SE), and a swipe on the board never steps through the game.
 */
const REVIEW = `/review/${encodeURIComponent('lichess:LAGvRNey')}`;
const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });
/** The move on the board: the move strip's current move (a phone since Walnut + Forest). */
const title = (page: Page) =>
  page.getByRole('list', { name: 'Moves', exact: true }).locator('[aria-current="true"]');

test.use({ isMobile: true, hasTouch: true });

for (const [width, height] of [
  [375, 667],
  [390, 844],
] as const) {
  test(`review sheet - ${width}x${height}: All Moves shows whole rows, the move on the board in view`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await seed(page, REVIEW, 'LAGvRNey', 16);
    await tab(page, 'All Moves').click();
    const table = page.getByRole('list', { name: 'All Moves' });
    // The arrow keys step through the game once the tabs no longer have the focus.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    for (const ply of [16, 40, 60, 84, 2]) {
      await page.keyboard.press('Home');
      for (let i = 0; i < ply; i += 1) await page.keyboard.press('ArrowRight');
      const view = await table.evaluate((list) => {
        const box = list.getBoundingClientRect();
        const rows = [...list.children].map((row) => row.getBoundingClientRect());
        const current = list.querySelector('[aria-current="true"]')!.getBoundingClientRect();
        return {
          top: box.top,
          bottom: box.bottom,
          rowHeight: rows[0]!.height,
          // the first row that shows at all starts at the top of the table: no half row
          firstShown: rows.find((row) => row.bottom > box.top + 0.5)!.top - box.top,
          current: { top: current.top, bottom: current.bottom },
        };
      });
      expect(view.rowHeight, `ply ${ply}`).toBeGreaterThanOrEqual(32);
      expect(Math.abs(view.firstShown), `ply ${ply}`).toBeLessThanOrEqual(0.5);
      expect(view.current.top, `ply ${ply}`).toBeGreaterThanOrEqual(view.top - 0.5);
      expect(view.current.bottom, `ply ${ply}`).toBeLessThanOrEqual(view.bottom + 0.5);
    }
  });

  test(`review sheet - ${width}x${height}: every panel ends above the step bar`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await seed(page, REVIEW, 'LAGvRNey', 16);
    const stepper = (await page
      .getByRole('navigation', { name: 'Step through the game' })
      .boundingBox())!;
    for (const name of ['Move', 'Summary', 'All Moves']) {
      await tab(page, name).click();
      // Measured once the new content has eased in (4px rise, useSwapMotion.ts).
      await page
        .locator('#review-panel')
        .evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
      const panel = (await page.locator('#review-panel').boundingBox())!;
      // Above the foot bar (Walnut + Forest, 2026-12-01: the bar is in the page, not floating).
      expect(panel.y + panel.height, name).toBeLessThanOrEqual(stepper.y + 0.5);
    }
    // The page itself never scrolls.
    expect(
      await page.evaluate(() => document.scrollingElement!.scrollHeight - window.innerHeight),
    ).toBe(0);
  });
}

test('review sheet - a tap near the edge of an All Moves row takes that row, not the next', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, REVIEW, 'LAGvRNey', 16);
  await tab(page, 'All Moves').click();
  const table = page.getByRole('list', { name: 'All Moves' });
  // 3. d4 (ply 5), with the table at its top: its row's bottom edge and top edge, inside the row.
  const move = table.getByRole('button', { name: /^d4/ }).first();
  for (const edge of ['bottom', 'top'] as const) {
    // To the start (a phone has no Go to start button since Walnut + Forest: the Home key).
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press('Home');
    const row = (await move.locator('xpath=ancestor::li').boundingBox())!;
    const box = (await move.boundingBox())!;
    const y = edge === 'bottom' ? row.y + row.height - 2 : row.y + 2;
    await page.touchscreen.tap(box.x + box.width / 2, y);
    await expect(table.locator('[aria-current="true"]'), edge).toHaveText(/^d4/);
  }
});

test('review sheet - a sideways swipe on the board does not step through the game', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, REVIEW, 'LAGvRNey', 16);
  await expect(title(page)).toHaveAttribute('aria-label', /^8\.\.\. d5/);
  const board = (await page.locator('cg-container').first().boundingBox())!;
  const square = board.width / 8;
  // Black is at the bottom: the sixth row from the top is White's 6th rank seen from Black's
  // side, empty from the a-file to the e-file at this move.
  const y = board.y + square * 5.5;
  for (const [from, to] of [
    [0.5, 4.5],
    [4.5, 0.5],
  ] as const) {
    await page.mouse.move(board.x + square * from, y);
    await page.mouse.down();
    await page.mouse.move(board.x + square * to, y, { steps: 8 });
    await page.mouse.up();
    await expect(title(page)).toHaveAttribute('aria-label', /^8\.\.\. d5/);
  }
  await expect(page.getByRole('tab')).toHaveCount(3);
});

test('review sheet - 320x568: the move name in the card stays whole, the words after it are cut', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await seed(page, REVIEW, 'LAGvRNey', 16);
  const move = page.locator('[class*="cardTitleMove"]').first();
  await expect(move).toBeVisible();
  const fit = await move.evaluate((name) => {
    const rest = name.nextElementSibling as HTMLElement;
    return {
      name: name.textContent,
      nameCut: name.scrollWidth > name.clientWidth + 0.5,
      restCut: rest.scrollWidth > rest.clientWidth + 0.5,
    };
  });
  expect(fit.name).toBeTruthy();
  expect(fit.nameCut).toBe(false);
  expect(fit.restCut).toBe(true);
});
