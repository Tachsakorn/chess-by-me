import { expect, test, type Page } from '@playwright/test';
import { GRAPH_INSET, graphX } from '../src/ui/review/graph';
import { seed } from './support';

/**
 * The evaluation graph of the review screen: since U3 (UI v5) it sits in Summary, under the
 * accuracies, and takes the height the panel has to spare (24 to 96px; 72 in the side column of a
 * landscape iPad). A dot on a won position shows whole, and a tap or a drag still goes to a move.
 * LAGvRNey is left at ply 84, a blunder by Black after which White is winning outright: the dot
 * of the move on the board sits at the very top of the graph.
 */
const SIZES = [
  { width: 375, height: 667 },
  { width: 390, height: 844 },
  { width: 402, height: 874 },
  { width: 430, height: 932 },
  { width: 820, height: 1180 },
  { width: 1180, height: 820 },
];

const graph = (page: Page) => page.getByRole('img', { name: /Evaluation across the game/ });
const title = (page: Page) => page.getByRole('tabpanel').locator('.t-move-title');
const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });

/**
 * The move on the board, read from the Move panel (a wide screen) or the move strip (a phone,
 * Walnut + Forest 2026-12-01); then back to Summary and its graph.
 */
async function moveShown(page: Page): Promise<string> {
  await tab(page, 'Move').click();
  const strip = page
    .getByRole('list', { name: 'Moves', exact: true })
    .locator('[aria-current="true"]');
  const text =
    (page.viewportSize()?.width ?? 0) < 900
      ? ((await strip.getAttribute('aria-label')) ?? '')
      : ((await title(page).textContent()) ?? '');
  await tab(page, 'Summary').click();
  return text;
}

for (const size of SIZES) {
  test(`graph - height, whole dots and tap or drag at ${size.width}x${size.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await seed(page, `/review/${encodeURIComponent('lichess:LAGvRNey')}`, 'LAGvRNey', 84);
    // Not on the Move panel: the graph is in Summary.
    await expect(graph(page)).toHaveCount(0);
    await tab(page, 'Summary').click();
    const box = (await graph(page).boundingBox())!;
    if (size.width >= 900) expect(box.height).toBeCloseTo(72, 0);
    else {
      expect(box.height).toBeGreaterThanOrEqual(24);
      // Half a pixel over for float rounding (seen once at 96.00006, test-speed round 2026-12-08).
      expect(box.height).toBeLessThanOrEqual(96.5);
    }
    // Whole, inside the panel and above the step bar.
    const panel = (await page.locator('#review-panel').boundingBox())!;
    const stepper = (await page
      .getByRole('navigation', { name: 'Step through the game' })
      .boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(panel.y + panel.height + 0.5);
    expect(box.y + box.height).toBeLessThanOrEqual(stepper.y);

    // The page still fits the screen.
    expect(
      await page.evaluate(() => document.scrollingElement!.scrollHeight - window.innerHeight),
    ).toBe(0);

    // The dot of the move on the board, at the top, lies whole inside the graph.
    const current = graph(page).locator('circle[r="4"]');
    const cy = Number(await current.getAttribute('cy'));
    expect(cy).toBe(GRAPH_INSET);
    expect(cy - 4).toBeGreaterThanOrEqual(0);

    // Round 4: every dot and the line lie whole inside the graph at the left and right as well.
    const dots = await graph(page)
      .locator('circle')
      .evaluateAll((list) =>
        list.map((c) => ({ cx: Number(c.getAttribute('cx')), r: Number(c.getAttribute('r')) })),
      );
    expect(dots.length).toBeGreaterThan(0);
    for (const dot of dots) {
      expect(dot.cx - dot.r).toBeGreaterThanOrEqual(0);
      expect(dot.cx + dot.r).toBeLessThanOrEqual(box.width);
    }
    const xs = (
      await graph(page)
        .locator('polyline')
        .evaluate((line) => line.getAttribute('points')!)
    )
      .split(' ')
      .map((pair) => Number(pair.split(',')[0]));
    expect(Math.min(...xs)).toBeCloseTo(GRAPH_INSET, 5);
    expect(Math.max(...xs)).toBeCloseTo(box.width - GRAPH_INSET, 5);

    // A tap on the place of the first move and of the move before last, near both edges, goes
    // to that move.
    await page.mouse.click(box.x + graphX(1 / 85, box.width), box.y + box.height / 2);
    expect(await moveShown(page)).toMatch(/^1\. /);
    await page.mouse.click(box.x + graphX(84 / 85, box.width), box.y + box.height / 2);
    expect(await moveShown(page)).toMatch(/^42\.\.\. /);

    // A tap over ply 43 (22. White) goes there, a drag to the right edge to the last move.
    await page.mouse.click(box.x + (box.width * 43) / 85, box.y + box.height / 2);
    expect(await moveShown(page)).toMatch(/^22\. /);
    await page.mouse.move(box.x + box.width * 0.1, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.6, box.y + 4, { steps: 5 });
    await page.mouse.move(box.x + box.width - 1, box.y + box.height - 2, { steps: 5 });
    await page.mouse.up();
    expect(await moveShown(page)).toMatch(/^43\. /);
  });
}

test.describe('with a finger', () => {
  test.use({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true });

  test('graph - a tap near its foot goes to the move, not to the chips below', async ({ page }) => {
    await seed(page, `/review/${encodeURIComponent('lichess:LAGvRNey')}`, 'LAGvRNey', 84);
    await tab(page, 'Summary').click();
    const box = (await graph(page).boundingBox())!;
    // Where ply 21 (11. White) is drawn, 3px above the graph's foot.
    await page.touchscreen.tap(box.x + graphX(21 / 85, box.width), box.y + box.height - 3);
    // Still on Summary (a chip would have opened the Move panel).
    await expect(tab(page, 'Summary')).toHaveAttribute('aria-selected', 'true');
    expect(await moveShown(page)).toMatch(/^11\. /);
    // Round 4: a finger on the place of the move before last, by the right edge.
    await page.touchscreen.tap(box.x + graphX(84 / 85, box.width), box.y + box.height / 2);
    expect(await moveShown(page)).toMatch(/^42\.\.\. /);
  });
});
