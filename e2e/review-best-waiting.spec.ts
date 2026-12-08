import { expect, test } from '@playwright/test';
import { seed } from './support';

/**
 * Best while the game is still being analysed (owner, 2026-12-08): greyed, as lines of one's own
 * open only once the whole game is analysed, but a press and its tooltip say why. Once the analysis
 * is done, Best plays the engine's move. The real engine analyses f6WkG3uO (not seeded).
 */
const WAITING = 'Available when analysis finishes';

for (const size of [
  { name: 'phone', width: 390, height: 844 },
  { name: 'wide', width: 1180, height: 820 },
]) {
  test(`review best - ${size.name}: during analysis Best says why it is greyed, after it plays the move`, async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: size.width, height: size.height });
    await seed(page, `/review/${encodeURIComponent('lichess:f6WkG3uO')}`);
    // 8. Bh4?, a Mistake once the analysis reaches it; the engine preferred 8. Bxf6.
    await page.keyboard.press('Home');
    for (let i = 0; i < 15; i++) await page.keyboard.press('ArrowRight');
    // The board's own label, the same on a phone and a wide screen.
    const atMistake = page.getByRole('img', { name: 'Board after 8. Bh4, a mistake' });
    await expect(atMistake).toBeVisible({ timeout: 120_000 });

    const best = page.getByRole('button', { name: "Play the engine's best move" });
    const note = page.getByRole('status').filter({ hasText: WAITING });
    // Still analysing: greyed, yet pressable, with the reason as its tooltip.
    await expect(best).toHaveAttribute('aria-disabled', 'true');
    // Not the native disabled (Playwright's toBeEnabled counts aria-disabled as disabled).
    expect(await best.evaluate((button) => (button as HTMLButtonElement).disabled)).toBe(false);
    await expect(best).toHaveAttribute('title', WAITING);
    await expect(note).toHaveCount(0);

    // force: Playwright's click would wait for aria-disabled to go, a person's tap does not.
    await best.click({ force: true });
    await expect(note).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Game Review' })).toHaveCSS('opacity', '0');
    // Nothing was played: still the game move, no line of one's own.
    await expect(page.getByText(/^Your line/)).toHaveCount(0);
    await expect(atMistake).toBeVisible();
    // The note goes after a moment, and the title comes back.
    await expect(note).toHaveCount(0, { timeout: 5_000 });
    await expect(page.getByRole('heading', { name: 'Game Review' })).toHaveCSS('opacity', '1');

    // Once the whole game is analysed, Best plays the engine's move.
    await expect(best).not.toHaveAttribute('aria-disabled', 'true', { timeout: 200_000 });
    await expect(best).toBeEnabled();
    await best.click();
    await expect(page.getByText(/^Your line · from move 8$/)).toBeVisible();
    await expect(page.getByText('8. Bxf6', { exact: false }).first()).toBeVisible();
    await expect(note).toHaveCount(0);
  });
}
