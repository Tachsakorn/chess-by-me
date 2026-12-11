import { expect, test, type Page } from '@playwright/test';

/**
 * Mirror play on a phone (Walnut + Forest, 2026-12-01, drawing FINAL 7): whose move it is in the
 * banner, Offer draw (the bot accepts or declines) and Resign (asks first), all on one screen.
 * Against a level: no account is needed.
 */
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const REPLY = 30_000;

async function tap(page: Page, from: string, to: string): Promise<void> {
  for (const square of [from, to]) {
    const spot = await page.evaluate((name) => {
      const board = document.querySelector('cg-board')!;
      const box = board.getBoundingClientRect();
      const file = 'abcdefgh'.indexOf(name[0]!);
      const rank = Number(name[1]) - 1;
      return {
        x: box.left + ((file + 0.5) * box.width) / 8,
        y: box.top + ((7 - rank + 0.5) * box.height) / 8,
      };
    }, square);
    await page.mouse.click(spot.x, spot.y);
  }
}

const moves = (page: Page) => page.getByRole('list', { name: 'Moves' }).getByRole('listitem');

async function start(page: Page) {
  await page.goto('/mirror');
  await page.getByRole('radio', { name: 'White' }).click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page).toHaveURL(/\/mirror\/play$/);
  // The board first: "Getting the engine ready" is also absent before the screen is drawn.
  await page.locator('cg-board').waitFor();
  await expect(page.getByText('Getting the engine ready')).toHaveCount(0, { timeout: REPLY });
}

test('mirror play - the move strip stands 16px above the top strip, the banner 8px below the bottom one', async ({
  page,
}) => {
  await start(page);
  await tap(page, 'e2', 'e4');
  await expect(moves(page)).toHaveCount(2, { timeout: REPLY });
  await expect(page.getByRole('status')).toHaveText('Your move');
  // owner, 2026-12-10: the bot's clock sat right under the chosen move, cramped (6px); 8px was
  // still close on an iPhone (2026-12-11), and there is room above the strip, so the strip moves
  // up to 16px. The banner keeps its 8px; the two sides need not match.
  for (const [width, height] of [
    [390, 844],
    [375, 667],
    [320, 568],
  ] as const) {
    await page.setViewportSize({ width, height });
    const gaps = await page.evaluate(() => {
      const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      const chip = box('ol[aria-label="Moves"] li:last-child');
      const top = box('[data-strip="black"]');
      const bottom = box('[data-strip="white"]');
      const banner = box('[role="status"]');
      return { above: top.top - chip.bottom, below: banner.top - bottom.bottom };
    });
    expect(gaps.above, `${width}x${height}`).toBe(16);
    expect(gaps.below, `${width}x${height}`).toBe(8);
    // Still one screen, with nothing to scroll.
    expect(await page.evaluate(() => document.scrollingElement!.scrollHeight)).toBe(height);
  }
});

test('mirror play - the banner, Offer draw and Resign', async ({ page }) => {
  await start(page);
  await expect(page.getByRole('status').filter({ hasText: 'Your move' })).toBeVisible();
  // No Mirror line for a level, and no tab bar during a game.
  await expect(page.getByText('Your Mirror opens and slips like you do.')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Home' })).toHaveCount(0);

  const draw = page.getByRole('button', { name: 'Offer draw' });
  await expect(draw).toBeDisabled();
  await tap(page, 'e2', 'e4');
  await expect(moves(page)).toHaveCount(2, { timeout: REPLY });
  await tap(page, 'g1', 'f3');
  await expect(moves(page)).toHaveCount(4, { timeout: REPLY });
  await expect(page.getByRole('status').filter({ hasText: 'Your move' })).toBeVisible();

  // The page fits the screen with the actions at its foot.
  expect(await page.evaluate(() => document.scrollingElement!.scrollHeight)).toBeLessThanOrEqual(
    844,
  );
  const resignBox = (await page.getByRole('button', { name: 'Resign' }).boundingBox())!;
  expect(resignBox.y + resignBox.height).toBeLessThanOrEqual(844);

  // Offer draw: the bot, a level near equal, takes it or says no.
  await draw.click();
  await expect(
    page.getByText('Draw declined').or(page.getByRole('heading', { name: 'Draw' })),
  ).toBeVisible();
  if (await page.getByRole('heading', { name: 'Draw' }).count()) return;

  // Resign asks first; Cancel keeps playing, Resign ends the game.
  await page.getByRole('button', { name: 'Resign' }).click();
  const ask = page.getByRole('alertdialog');
  await ask.getByRole('button', { name: 'Cancel' }).click();
  await expect(ask).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'You lost' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Resign' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Resign' }).click();
  await expect(page.getByRole('heading', { name: 'You lost' })).toBeVisible();
});
