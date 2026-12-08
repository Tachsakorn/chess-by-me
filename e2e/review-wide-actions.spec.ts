import { expect, test, type Page } from '@playwright/test';
import { seed } from './support';

/**
 * Show and Best on a wide screen (owner, 2026-12-08, option B): the phone's two actions, icon-only,
 * at the left of the step bar, before a thin divider. Show draws the engine's best move and hides it again; Best plays it as a line of one's
 * own, greyed while it is on the board, and the line's Back to game is the way back. Both follow
 * the phone's rule for when they can be used.
 */
const ALL = 'LAGvRNey,HKl8S22m,f6WkG3uO';
const review = (id: string) => `/review/${encodeURIComponent(`lichess:${id}`)}`;
const showButton = (page: Page) =>
  page.getByRole('button', { name: "Show the engine's best move" });
const bestButton = (page: Page) =>
  page.getByRole('button', { name: "Play the engine's best move" });
const arrows = (page: Page) => page.locator('svg.cg-shapes line');

/** The position after `ply` half-moves, by the keyboard (Home, then right arrow). */
async function at(page: Page, ply: number): Promise<void> {
  await page.keyboard.press('Home');
  for (let i = 0; i < ply; i++) await page.keyboard.press('ArrowRight');
}

/** Whether Show and Best can be used at `ply` of `id`, on the screen size set now. */
async function states(page: Page, id: string, ply: number) {
  await seed(page, review(id), ALL);
  await at(page, ply);
  await expect(page.getByRole('heading', { name: 'Game Review' })).toBeVisible();
  return {
    show: await showButton(page).isEnabled(),
    best: await bestButton(page).isEnabled(),
  };
}

const stepBar = (page: Page) => page.getByRole('navigation', { name: 'Step through the game' });

/** The seven buttons of the wide step bar, in order, with their boxes. */
async function barButtons(page: Page) {
  return stepBar(page)
    .locator('button')
    .evaluateAll((list) =>
      list.map((el) => {
        const box = el.getBoundingClientRect();
        return {
          label: el.getAttribute('aria-label'),
          title: el.getAttribute('title'),
          left: box.left,
          right: box.right,
          width: box.width,
          height: box.height,
        };
      }),
    );
}

// The narrowest two-column width (useWide.ts: 900px), the narrowest big screen (1024px, where the
// column is 360px), iPad in landscape and the desktop drawing.
for (const size of [
  { width: 900, height: 820 },
  { width: 1024, height: 768 },
  { width: 1180, height: 820 },
  { width: 1280, height: 820 },
]) {
  test(`review wide - ${size.width}x${size.height}: Show, Best and the five steps fit one bar, 44px each`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await seed(page, review('f6WkG3uO'), ALL);
    await at(page, 15);
    const bar = stepBar(page);
    // Show and Best are in the step bar itself, not a row of their own.
    await expect(bar.locator('button')).toHaveCount(7);
    const buttons = await barButtons(page);
    expect(buttons.map((b) => b.label)).toEqual([
      "Show the engine's best move",
      "Play the engine's best move",
      'Go to start',
      'Previous move',
      'Next move',
      'Go to end',
      'Flip board',
    ]);
    // Icon-only, the label as the tooltip.
    expect(buttons[0]!.title).toBe(buttons[0]!.label);
    expect(buttons[1]!.title).toBe(buttons[1]!.label);
    await expect(showButton(page)).toHaveText('');
    await expect(bestButton(page)).toHaveText('');
    const box = (await bar.boundingBox())!;
    for (const [i, b] of buttons.entries()) {
      expect(b.width, `${b.label} width`).toBeGreaterThanOrEqual(44);
      expect(b.height, `${b.label} height`).toBeGreaterThanOrEqual(44);
      expect(b.left).toBeGreaterThanOrEqual(box.x);
      expect(b.right).toBeLessThanOrEqual(box.x + box.width + 0.5);
      if (i > 0)
        expect(b.left, `${b.label} clear of the one before`).toBeGreaterThan(buttons[i - 1]!.right);
    }
    // The thin divider between Best and the steps.
    const divider = bar.locator('span[aria-hidden="true"]').last();
    const line = (await divider.boundingBox())!;
    expect(line.width).toBeLessThanOrEqual(1.5);
    expect(line.x).toBeGreaterThan(buttons[1]!.right);
    expect(line.x + line.width).toBeLessThan(buttons[2]!.left);
  });
}

for (const size of [
  { width: 1180, height: 820 },
  { width: 1280, height: 820 },
]) {
  test.describe(`${size.width}x${size.height}`, () => {
    test.use({ viewport: size });

    test('review wide - at a Mistake, Show draws the best move and a second tap hides it', async ({
      page,
    }) => {
      await seed(page, review('f6WkG3uO'), ALL);
      // 8. Bh4?, a Mistake; the engine preferred 8. Bxf6.
      await at(page, 15);
      await expect(page.getByText('Mistake', { exact: true }).first()).toBeVisible();
      const show = showButton(page);
      await expect(show).toHaveAttribute('aria-pressed', 'false');
      await expect(arrows(page)).toHaveCount(0);

      await show.click();
      await expect(show).toHaveAttribute('aria-pressed', 'true');
      // The arrow, and the ring on the square it goes to.
      await expect(arrows(page)).toHaveCount(1);
      await expect(page.locator('svg.cg-shapes circle')).toHaveCount(1);

      await show.click();
      await expect(show).toHaveAttribute('aria-pressed', 'false');
      await expect(arrows(page)).toHaveCount(0);
    });

    test('review wide - at a Mistake, Best plays the best move and greys out until Back to game', async ({
      page,
    }) => {
      await seed(page, review('f6WkG3uO'), ALL);
      await at(page, 15);
      const best = bestButton(page);
      await expect(best).toBeEnabled();

      await best.click();
      await expect(page.getByText(/^Your line · from move 8$/)).toBeVisible();
      await expect(page.getByText('8. Bxf6', { exact: false }).first()).toBeVisible();
      await expect(best).toBeDisabled();

      await page.getByRole('button', { name: 'Back to game' }).click();
      await expect(page.getByRole('tab', { name: 'Move', exact: true })).toBeVisible();
      await expect(page.getByText('Mistake', { exact: true }).first()).toBeVisible();
      await expect(best).toBeEnabled();
    });

    test('review wide - Show and Best follow the phone at the start and at a Book move', async ({
      page,
    }) => {
      // The start: no game move to replace, so Best cannot be used; Show can.
      const wideStart = await states(page, 'LAGvRNey', 0);
      // 4. Bc4, a Book move in the middle of the opening.
      const wideBook = await states(page, 'LAGvRNey', 7);
      await page.setViewportSize({ width: 390, height: 844 });
      const phoneStart = await states(page, 'LAGvRNey', 0);
      const phoneBook = await states(page, 'LAGvRNey', 7);
      expect(wideStart).toEqual(phoneStart);
      expect(wideBook).toEqual(phoneBook);
      expect(wideStart).toEqual({ show: true, best: false });
    });

    test('review wide - Show and Best are reached with Tab and show the focus ring', async ({
      page,
    }) => {
      await seed(page, review('f6WkG3uO'), ALL);
      await at(page, 15);
      // After the move table (every move a button), in the order they are seen.
      const show = showButton(page);
      let reached = false;
      for (let i = 0; i < 200 && !reached; i++) {
        await page.keyboard.press('Tab');
        reached = await show.evaluate((el) => el === document.activeElement);
      }
      expect(reached).toBe(true);
      const ring = (el: Element) => getComputedStyle(el).outlineStyle;
      expect(await show.evaluate(ring)).not.toBe('none');
      await page.keyboard.press('Tab');
      await expect(bestButton(page)).toBeFocused();
      expect(await bestButton(page).evaluate(ring)).not.toBe('none');
    });
  });
}
