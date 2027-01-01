import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type { GameRecord } from '../src/contract';
import { seed } from './support';

/**
 * Best while the game is still being analysed (owner, 2026-12-08): greyed, as lines of one's own
 * open only once the whole game is analysed, but a press and its tooltip say why. Once the analysis
 * is done, Best plays the engine's move. The real engine analyses f6WkG3uO (not seeded).
 *
 * The game's last search (the position before the mate, which needs none) is held until the
 * waiting state is checked. Several engines search at once, so on a busy machine move 8 could get
 * its label last, in the same moment as the whole analysis ended, and Best was never seen greyed
 * (2026-12-31).
 */
const WAITING = 'Available when analysis finishes';

const LAST_SEARCHED = (
  JSON.parse(
    readFileSync(new URL('../fixtures/lichess-f6WkG3uO/game.json', import.meta.url), 'utf8'),
  ) as GameRecord
).moves.at(-1)!.fenBefore;

type Held = Window & { releaseLastSearch?: () => void };

/** Keeps the engine's `go` for `fen` back until `window.releaseLastSearch()`. */
async function holdSearch(page: Page, fen: string): Promise<void> {
  await page.addInitScript((held) => {
    const post = Worker.prototype.postMessage;
    const holding = new WeakSet<Worker>();
    const waiting: (() => void)[] = [];
    let released = false;
    Worker.prototype.postMessage = function (this: Worker, message: unknown, ...rest: never[]) {
      if (typeof message === 'string' && message.startsWith('position fen ')) {
        if (message === `position fen ${held}`) holding.add(this);
        else holding.delete(this);
      }
      const send = () => post.call(this, message, ...rest);
      if (!released && holding.has(this) && String(message).startsWith('go ')) waiting.push(send);
      else send();
    } as typeof Worker.prototype.postMessage;
    (window as Held).releaseLastSearch = () => {
      released = true;
      for (const send of waiting.splice(0)) send();
    };
  }, fen);
}

for (const size of [
  { name: 'phone', width: 390, height: 844 },
  { name: 'wide', width: 1180, height: 820 },
]) {
  test(`review best - ${size.name}: during analysis Best says why it is greyed, after it plays the move`, async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: size.width, height: size.height });
    await holdSearch(page, LAST_SEARCHED);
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
    await expect(best).toHaveAttribute('aria-disabled', 'true');
    await page.evaluate(() => (window as Held).releaseLastSearch!());
    await expect(best).not.toHaveAttribute('aria-disabled', 'true', { timeout: 200_000 });
    await expect(best).toBeEnabled();
    await best.click();
    await expect(page.getByText(/^Best line · from move 8$/)).toBeVisible();
    await expect(page.getByText('8. Bxf6', { exact: false }).first()).toBeVisible();
    await expect(note).toHaveCount(0);
  });
}
