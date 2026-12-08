import { expect, test } from '@playwright/test';
import { seed } from './support';
import {
  ALL,
  PUZZLE,
  card,
  replayButton,
  toolbar,
  progressRow,
  holdStorage,
  boardBox,
  reviewBar,
} from './studySupport';

/** Study: where the puzzle sits while read and once shown, at every test size (split from study.spec.ts, test-speed round 2026-12-08). */

for (const viewport of [
  { width: 390, height: 844 },
  { width: 320, height: 568 },
  { width: 1280, height: 820 },
]) {
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    test('study puzzle - while it is read: the header and placeholders, the board where it will be', async ({
      page,
    }) => {
      test.setTimeout(60_000);
      await seed(page, '/study', ALL);
      await holdStorage(page);
      await page.goto(PUZZLE);
      // Never a blank page: Back, the title, and a placeholder board.
      await expect(page.getByRole('button', { name: 'Back' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Study' })).toBeVisible();
      await expect(page.getByRole('status')).toHaveText('Loading the puzzle');
      const placeholder = await boardBox(page, '[data-skeleton-board]');
      await page.evaluate(() => (window as unknown as { release: () => void }).release());
      await expect(card(page)).toHaveAttribute('data-stage', 'find');
      await expect(page.locator('[data-skeleton-board]')).toHaveCount(0);
      // The board comes exactly where its placeholder was.
      expect(await boardBox(page, '[role="img"][aria-label^="Board after"]')).toEqual(placeholder);
    });
  });
}

for (const [width, height, phone] of [
  [390, 844, true],
  [375, 667, true],
  [375, 812, true],
  [430, 932, true],
  [320, 568, true],
  [820, 1180, false],
  [1180, 820, false],
  [1280, 820, false],
] as const) {
  test.describe(`${width}x${height}`, () => {
    test.use({ viewport: { width, height }, isMobile: phone, hasTouch: phone });

    test('study puzzle - the toolbar sits where the review move bar sits, the page does not scroll', async ({
      page,
    }) => {
      test.setTimeout(60_000);
      await seed(page, `/review/${encodeURIComponent('lichess:f6WkG3uO')}`, ALL);
      await page.locator('cg-container').first().waitFor();
      const bar = await reviewBar(page);
      await page.goto(PUZZLE);
      await expect(card(page)).toHaveAttribute('data-stage', 'find');
      const box = await page.evaluate(() => {
        const rect = (selector: string) =>
          document.querySelector(selector)!.getBoundingClientRect();
        const nav = rect('nav[aria-label="Puzzle actions"]');
        const board = rect('cg-container');
        return {
          top: nav.top,
          bottom: nav.bottom,
          left: nav.left,
          right: nav.right,
          boardBottom: board.bottom,
          boardRight: board.right,
          scroll: document.scrollingElement!.scrollHeight - window.innerHeight,
        };
      });
      // Every label whole, not cut short.
      const labels = await toolbar(page)
        .locator('button > span:last-child')
        .evaluateAll((spans) =>
          spans.map((el) => [el.textContent, el.scrollWidth <= el.clientWidth]),
        );
      expect(labels).toEqual([
        ['Hint', true],
        ['Skip', true],
      ]);
      // The progress row: under the board, above the toolbar, in view.
      const row = (await progressRow(page).boundingBox())!;
      expect(row.y).toBeGreaterThanOrEqual(box.boardBottom - 0.5);
      expect(row.y + row.height).toBeLessThanOrEqual(height);
      if (width < 1024) expect(row.y + row.height).toBeLessThanOrEqual(box.top + 0.5);
      // The game move in the card: a target of at least 44 x 44 here too.
      const reach = await replayButton(page).evaluate((el) => {
        const r = el.getBoundingClientRect();
        const hit = (x: number, y: number) => el.contains(document.elementFromPoint(x, y));
        const cx = r.left + 6;
        const cy = r.top + r.height / 2;
        let up = 0;
        while (up < 40 && hit(cx, cy - up - 1)) up++;
        let down = 0;
        while (down < 40 && hit(cx, cy + down + 1)) down++;
        return up + down + 1;
      });
      expect(reach).toBeGreaterThanOrEqual(44);
      // One screen: nothing to scroll, the whole toolbar in view.
      expect(box.scroll).toBeLessThanOrEqual(0);
      expect(box.bottom).toBeLessThanOrEqual(height);
      if (width < 1024) {
        // Under the board, its foot where the review's move bar has its foot.
        expect(box.top).toBeGreaterThanOrEqual(box.boardBottom);
        expect(Math.abs(box.bottom - bar.foot)).toBeLessThanOrEqual(1);
      } else {
        // Wide: beside the board, at the foot of the side column.
        expect(box.left).toBeGreaterThanOrEqual(box.boardRight);
      }
      // Never taller than the review's move bar.
      if (width < 1024) expect(box.bottom - box.top).toBeLessThanOrEqual(bar.height);
    });
  });
}
