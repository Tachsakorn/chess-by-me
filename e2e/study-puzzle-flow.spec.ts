import { expect, test } from '@playwright/test';
import { seed } from './support';
import {
  ALL,
  menuFree,
  PUZZLE,
  ENGINE,
  card,
  openPuzzle,
  play,
  results,
  toolbar,
  toolbarButtons,
  mainTool,
  shownId,
  holdStorage,
  type Local,
} from './studySupport';

/** Study: Skip, Next, Game Review, failures, the keyboard and Back (split from study.spec.ts, test-speed round 2026-12-08). */

test('study puzzle - from the Next puzzle card, Skip goes through every topic, saving nothing', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await seed(page, '/study', ALL);
  await menuFree(page)
    .getByRole('link', { name: /^Start/ })
    .click();
  await expect(page).toHaveURL(/\/study\/lichess%3Af6WkG3uO%2315$/);
  // The owner's iPhone (2026-12-07): Next went 2 -> 1 -> 2. Skip each one, five times.
  const seen: string[] = [];
  for (let i = 0; i < 6; i++) {
    await expect(card(page)).toHaveAttribute('data-stage', 'find');
    // No topic in the address: Next and Skip may go to any topic.
    expect(new URL(page.url()).search).toBe('');
    seen.push(shownId(page));
    const skip = page.getByRole('button', { name: 'Skip' });
    if (i === 0) {
      // A button like the others: the keyboard reaches it and Enter presses it.
      await skip.focus();
      await page.keyboard.press('Enter');
    } else {
      await skip.click();
    }
    await expect(page).not.toHaveURL(new RegExp(`${encodeURIComponent(seen[i]!)}$`));
  }
  // All five fixture puzzles once (Opening and Middlegame), then the one opened longest ago.
  expect(new Set(seen.slice(0, 5)).size).toBe(5);
  expect(seen[5]).toBe(seen[0]);
  // A skipped puzzle is not failed or shown: nothing is saved.
  expect(await results(page)).toEqual({});
});

test('study puzzle - from a topic row, Skip keeps to that topic, after a reload too', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await seed(page, '/study', ALL);
  await menuFree(page)
    .getByRole('link', { name: /^Middlegame 2 puzzles left/ })
    .click();
  await expect(page).toHaveURL(/\/study\/lichess%3Af6WkG3uO%2333\?topic=middlegame$/);
  await expect(page.getByRole('heading', { name: /^Middlegame$/ })).toBeVisible();
  // The other Middlegame puzzle, not the Opening one that comes first in the whole list.
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page).toHaveURL(/\/study\/lichess%3AHKl8S22m%2327\?topic=middlegame$/);
  await expect(page.getByRole('heading', { name: /^Middlegame$/ })).toBeVisible();
  // A reload keeps the topic: Skip still stays in Middlegame.
  await page.reload();
  await expect(card(page)).toHaveAttribute('data-stage', 'find');
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page).toHaveURL(/\/study\/lichess%3Af6WkG3uO%2333\?topic=middlegame$/);
  expect(await results(page)).toEqual({});
});

test('study puzzle - from a topic row with no other puzzle left, Skip goes back to Study', async ({
  page,
}) => {
  await seed(page, '/study', ALL);
  await page.evaluate(async () => {
    const MODULE_PATH = '/src/data/local.ts';
    const { local } = (await import(MODULE_PATH)) as Local;
    await local.setStudyResult('lichess:HKl8S22m#27', { result: 'solved', at: 1, tries: 1 });
  });
  await page.reload();
  await menuFree(page)
    .getByRole('link', { name: /^Middlegame 1 puzzle left/ })
    .click();
  await expect(page).toHaveURL(/\/study\/lichess%3Af6WkG3uO%2333\?topic=middlegame$/);
  await expect(card(page)).toHaveAttribute('data-stage', 'find');
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page).toHaveURL(/\/study$/);
});

test('study puzzle - Open in Game Review, once over: the game at the move, then back', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openPuzzle(page);
  const open = page.getByRole('button', { name: 'Open in Game Review' });
  // Not while the puzzle is on: before a move, nor after a wrong one.
  await expect(card(page)).toHaveAttribute('data-stage', 'find');
  await expect(open).toHaveCount(0);
  await play(page, 'g5', 'h4');
  await expect(card(page)).toHaveAttribute('data-stage', 'wrong', { timeout: ENGINE });
  await expect(open).toHaveCount(0);
  // The answer shown: over. Game review in the toolbar, beside the main button; nothing in the
  // header but Back.
  await page.getByRole('button', { name: 'Show answer' }).click();
  await expect(card(page)).toHaveAttribute('data-stage', 'shown');
  await expect(open).toBeVisible();
  await expect(toolbar(page).getByRole('button', { name: 'Open in Game Review' })).toHaveText(
    'Game Review',
  );
  await expect(page.locator('header button')).toHaveCount(1);
  // The keyboard reaches it: the review of the game, at 8. Bh4 with its badge.
  await open.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/review\/lichess%3Af6WkG3uO$/);
  await expect(page.getByRole('img', { name: 'Board after 8. Bh4, a mistake' })).toBeVisible();
  // The result was kept before leaving.
  expect((await results(page))['lichess:f6WkG3uO#15']).toMatchObject({ result: 'shown' });
  // Back: the puzzle again.
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page).toHaveURL(/\/study\/lichess%3Af6WkG3uO%2315$/);
  await expect(card(page)).toContainText('Find a better move for White');
});

test('study puzzle - the opening book fails to load: Retry loads it and the move is judged', async ({
  page,
}) => {
  test.setTimeout(120_000);
  // From the start: the screen must not have the book from somewhere else.
  await page.route('**/openings*', (route) => route.abort());
  await openPuzzle(page);
  await expect(card(page)).toHaveAttribute('data-stage', 'find');
  await play(page, 'g5', 'h4');
  await expect(card(page)).toContainText("Couldn't check this move", { timeout: ENGINE });
  await page.unroute('**/openings*');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(card(page)).toHaveAttribute('data-stage', 'wrong', { timeout: ENGINE });
  expect((await results(page))['lichess:f6WkG3uO#15']).toMatchObject({ result: 'failed' });
});

test('study puzzle - the engine fails: not a wrong answer, and Retry checks the move', async ({
  page,
}) => {
  test.setTimeout(120_000);
  // The engine's files cannot be fetched until the test lets them through.
  await page.route('**/engines/**', (route) => route.abort());
  await openPuzzle(page);
  await expect(card(page)).toHaveAttribute('data-stage', 'find');
  // 15. Be3: not the game move, so its position has to be searched.
  await play(page, 'g5', 'e3');
  await expect(card(page)).toContainText("Couldn't check this move", { timeout: ENGINE });
  await expect(card(page)).toContainText('The engine stopped. Try again.');
  // Still checking underneath: nothing is kept, the move is not wrong.
  await expect(card(page)).toHaveAttribute('data-stage', 'checking');
  expect(await results(page)).toEqual({});
  await expect(toolbarButtons(page)).toHaveText(['Try again']);
  await expect(mainTool(page)).toHaveAccessibleName('Try again');
  await page.unroute('**/engines/**');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(card(page)).toHaveAttribute('data-stage', 'better-exists', { timeout: ENGINE });
  await expect(card(page)).toContainText('Be3 is');
});

test('study puzzle - the keyboard: when the buttons change, focus goes to the new main one', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openPuzzle(page);
  await play(page, 'g5', 'h4');
  await expect(card(page)).toHaveAttribute('data-stage', 'wrong', { timeout: ENGINE });
  const focused = () =>
    page.evaluate(() => {
      const el = document.activeElement;
      return el && el !== document.body ? (el.textContent ?? el.tagName) : 'body';
    });
  // Show answer by keyboard: the card changes, and focus is on Next puzzle, not lost.
  await page.getByRole('button', { name: 'Show answer' }).focus();
  await page.keyboard.press('Enter');
  await expect(card(page)).toHaveAttribute('data-stage', 'shown');
  await expect.poll(focused).toBe('Next puzzle');
  // Try again by keyboard: the find card's buttons (none of them main), the first of them.
  await page.keyboard.press('Shift+Tab');
  expect(await focused()).toBe('Game Review');
  await page.keyboard.press('Shift+Tab');
  expect(await focused()).toBe('Try again');
  await page.keyboard.press('Enter');
  await expect(card(page)).toHaveAttribute('data-stage', 'find');
  await expect.poll(focused).toBe('Hint');
  // Focus elsewhere is left alone: from Back, a change of buttons does not take it.
  await page.getByRole('button', { name: 'Back' }).focus();
  await play(page, 'g5', 'h4');
  await expect(card(page)).toHaveAttribute('data-stage', 'wrong', { timeout: ENGINE });
  expect(await focused()).not.toBe('Try again');
});

test('study puzzle - Back works while the puzzle is read', async ({ page }) => {
  await seed(page, '/study', ALL);
  await holdStorage(page);
  await page.goto(PUZZLE);
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page).toHaveURL(/\/study$/);
});

test('study puzzle - Back goes to Study', async ({ page }) => {
  await openPuzzle(page);
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page).toHaveURL(/\/study$/);
});

test('study puzzle - an unknown puzzle: say so, and go back to Study', async ({ page }) => {
  await seed(page, '/study/lichess%3Anothere%231', ALL);
  await expect(page.getByText("This puzzle isn't here")).toBeVisible();
  await page.getByRole('button', { name: 'Back to Study' }).click();
  await expect(page).toHaveURL(/\/study$/);
});
