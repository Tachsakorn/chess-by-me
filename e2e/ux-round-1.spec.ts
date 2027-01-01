import { expect, test, type Page } from '@playwright/test';
import { seed } from './support';

/**
 * The UX review of 2026-12-11, round 1 (owner's decisions #1, #4, #5, #6, #7): the layouts that
 * changed. The wording is checked where each screen is tested, and in src/i18n/index.test.ts.
 */
const REVIEW = `/review/${encodeURIComponent('lichess:LAGvRNey')}`;
const REPLY = 30_000;

const PHONES = [
  [390, 844],
  [375, 667],
  [320, 568],
] as const;

async function tap(page: Page, from: string, to: string): Promise<void> {
  for (const square of [from, to]) {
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

for (const [width, height] of PHONES) {
  test(`ux round 1 - ${width}x${height}: Summary has accuracy on one line and a taller graph`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await seed(page, REVIEW);
    await page.getByRole('tab', { name: 'Summary' }).click();
    const panel = page.locator('#review-panel');
    const line = panel.locator('p').filter({ hasText: /^Accuracy/ });
    await expect(line).toHaveCount(1);
    // One line: no taller than one line of text.
    expect((await line.boundingBox())!.height).toBeLessThanOrEqual(26);
    const graph = panel.getByRole('img', { name: /^Evaluation across the game/ });
    // It was 24 px on every phone before (finding review-01): it takes the room the line frees.
    expect((await graph.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    // A short phone gives the graph the chips' room (they sat under the fold there before).
    const chips = panel.getByRole('button');
    if (height < 760) await expect(chips).toHaveCount(0);
    else await expect(chips.first()).toBeVisible();
    expect(await page.evaluate(() => document.scrollingElement!.scrollHeight)).toBeLessThanOrEqual(
      height,
    );
  });

  test(`ux round 1 - ${width}x${height}: Home has no visible Continue heading, still named for a screen reader`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await seed(page, '/');
    const heading = page.getByRole('heading', { name: 'Continue', exact: true });
    await expect(heading).toHaveCount(1);
    const size = await heading.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return box.width * box.height;
    });
    expect(size).toBeLessThanOrEqual(1);
    await expect(page.getByRole('link', { name: /Continue review/ })).toBeVisible();
  });

  test(`ux round 1 - ${width}x${height}: Play Mirror sits under the Game group, not floating`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await seed(page, '/mirror');
    const play = page.getByRole('button', { name: /^Play( Mirror)?$/ });
    await play.scrollIntoViewIfNeeded();
    const position = await play.evaluate((el) => {
      for (let node: Element | null = el; node; node = node.parentElement) {
        const value = getComputedStyle(node).position;
        if (value === 'sticky' || value === 'fixed') return value;
      }
      return 'static';
    });
    expect(position).toBe('static');
    // After the Game group (its last choice, Mode) and before the Mirror group.
    const mode = await page.getByRole('radio', { name: 'Serious' }).boundingBox();
    const button = (await play.boundingBox())!;
    const mirrorGroup = await page.getByText('Auto-adjust').boundingBox();
    expect(button.y).toBeGreaterThan(mode!.y + mode!.height);
    expect(button.y + button.height).toBeLessThan(mirrorGroup!.y);
  });
}

test('ux round 1 - a wide screen keeps Continue as a heading you can see', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 820 });
  await seed(page, '/');
  await expect(page.getByRole('heading', { name: 'Continue', exact: true })).toBeVisible();
});

test('ux round 1 - Games filter goes from fastest to slowest, then Opened', async ({ page }) => {
  await seed(page, '/games');
  await expect(page.getByRole('tab')).toHaveText(['All', 'Bullet', 'Blitz', 'Rapid', 'Opened']);
});

for (const [width, height] of PHONES) {
  test(`ux round 1 - ${width}x${height}: Mirror game over puts Share, Play again and Review in one row`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    // Measured once in place: the game-over section rises in otherwise.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height });
    await seed(page, '/mirror');
    await page.getByRole('radio', { name: 'White' }).click();
    await page.getByRole('button', { name: /^Play( Mirror)?$/ }).click();
    await page.waitForURL(/\/mirror\/play$/);
    await page.locator('cg-board').waitFor();
    await expect(page.getByText('Getting the engine ready')).toHaveCount(0, { timeout: REPLY });
    await tap(page, 'e2', 'e4');
    await expect(page.getByRole('list', { name: 'Moves' }).getByRole('listitem')).toHaveCount(2, {
      timeout: REPLY,
    });
    await page.getByRole('button', { name: 'Resign' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Resign' }).click();
    await expect(page.getByRole('heading', { name: 'You lost' })).toBeVisible();

    const names = ['Share this game', 'Play again', 'Review'];
    const boxes = [];
    for (const name of names) {
      const button = page.getByRole('button', { name, exact: true });
      await expect(button).toBeVisible();
      boxes.push((await button.boundingBox())!);
    }
    // One row, left to right, every button whole on the screen. The blue button is as tall as the
    // group its tools are in, so the row is one middle line.
    const middle = (box: { y: number; height: number }) => box.y + box.height / 2;
    for (const box of boxes) {
      expect(Math.abs(middle(box) - middle(boxes[0]!))).toBeLessThanOrEqual(1);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    expect(boxes[0]!.x).toBeLessThan(boxes[1]!.x);
    expect(boxes[1]!.x).toBeLessThan(boxes[2]!.x);
    expect(await page.evaluate(() => document.scrollingElement!.scrollHeight)).toBeLessThanOrEqual(
      height,
    );
  });
}

for (const [width, height] of [
  [1180, 820],
  [1280, 820],
] as const) {
  test(`ux round 1 - ${width}x${height}: Mirror keeps Play in the left column and the groups close on the right`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await seed(page, '/mirror');
    const play = (await page.getByRole('button', { name: /^Play( Mirror)?$/ }).boundingBox())!;
    const serious = (await page.getByRole('radio', { name: 'Serious' }).boundingBox())!;
    const autoAdjust = (await page.getByText('Auto-adjust').boundingBox())!;
    // Play under the status card, left of the Game group.
    expect(play.x + play.width).toBeLessThan(serious.x);
    // The tuning group right under the Game group and its note, not pushed down the page.
    expect(autoAdjust.y - (serious.y + serious.height)).toBeLessThan(120);
  });
}
