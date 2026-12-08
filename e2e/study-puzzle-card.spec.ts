import { expect, test } from '@playwright/test';
import { ICON } from '../src/ui/components/icons';
import {
  ENGINE,
  card,
  openPuzzle,
  tap,
  play,
  results,
  arrowBrushes,
  pieceOn,
  boardBadges,
  replayButton,
  toolbar,
  toolbarButtons,
  mainTool,
  marked,
} from './studySupport';

/** Study: the puzzle card, the game move and Hint (split from study.spec.ts, test-speed round 2026-12-08). */

test('study puzzle - the game move replayed on the board, with its badge, then back', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await openPuzzle(page);
  await expect(card(page)).toContainText('From your blitz game vs HlalVLSI');
  expect(await pieceOn(page, 'g5')).toBe('white bishop');
  await expect(boardBadges(page)).toHaveCount(0);
  // The move in the line is a button: a tap plays 8. Bh4, with its badge, the board's name says so.
  await replayButton(page).click();
  await expect.poll(() => pieceOn(page, 'h4')).toBe('white bishop');
  expect(await pieceOn(page, 'g5')).toBe('');
  await expect(boardBadges(page)).toHaveCount(1);
  await expect(page.getByRole('img', { name: 'Board after 8. Bh4, a mistake' })).toBeVisible();
  // Then by itself (about 1.5 s) the puzzle position again.
  await expect.poll(() => pieceOn(page, 'g5'), { timeout: 4_000 }).toBe('white bishop');
  await expect(boardBadges(page)).toHaveCount(0);
  await expect(page.getByRole('img', { name: 'Board after 7... h6' })).toBeVisible();
  await expect(card(page)).toHaveAttribute('data-stage', 'find');

  // The keyboard reaches it, and Enter replays it again.
  await replayButton(page).focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => pieceOn(page, 'h4')).toBe('white bishop');
  // A tap on the board ends it at once, and moves nothing: the knight on b1 stays.
  await tap(page, 'b1');
  await expect.poll(() => pieceOn(page, 'g5'), { timeout: 1_000 }).toBe('white bishop');
  await expect(boardBadges(page)).toHaveCount(0);
  await tap(page, 'c3');
  // Nothing should happen: give a move the time it would take to show.
  await page.waitForTimeout(400);
  expect(await pieceOn(page, 'b1')).toBe('white knight');
  expect(await pieceOn(page, 'c3')).toBe('');
  await expect(card(page)).toHaveAttribute('data-stage', 'find');
  // Nothing is kept: a replay is not a try.
  expect(await results(page)).toEqual({});
  await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();
});

test('study puzzle - the card says the game move in its sentence, a light box to tap; the toolbar Hint and Skip', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await openPuzzle(page);
  // What to find, then the sentence with the game move in it (owner, 2026-12-07).
  await expect(card(page).locator('p')).toHaveText([
    'Find a better move for White',
    'You played Bh4 here. From your blitz game vs HlalVLSI',
  ]);
  // The move is the card's one button: its notation in a light-grey box, no icon.
  await expect(card(page).getByRole('button')).toHaveCount(1);
  await expect(card(page).getByRole('button')).toHaveAccessibleName(
    'Show the move you played, Bh4',
  );
  await expect(replayButton(page)).toHaveText('Bh4');
  await expect(replayButton(page).locator('svg')).toHaveCount(0);
  const look = await replayButton(page).evaluate((el) => {
    const css = getComputedStyle(el);
    const fill = document.createElement('span');
    fill.style.background = 'var(--button-2-bg)';
    document.body.append(fill);
    const want = getComputedStyle(fill).backgroundColor;
    fill.remove();
    return { bg: css.backgroundColor, want, radius: css.borderRadius, font: css.fontFamily };
  });
  expect(look.bg).toBe(look.want);
  expect(look.radius).toBe('8px');
  expect(look.font).toMatch(/mono|Menlo|Consolas|Courier/i);
  // A visible focus ring from the keyboard.
  await replayButton(page).focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  expect(await replayButton(page).evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe(
    'none',
  );
  // The toolbar before a try: Hint and Skip, the game move no longer in it.
  await expect(toolbar(page)).toHaveAccessibleName('Puzzle actions');
  await expect(toolbarButtons(page)).toHaveText(['Hint', 'Skip']);
  // Hint is the lightbulb.
  await expect(page.getByRole('button', { name: 'Hint' }).locator('path')).toHaveAttribute(
    'd',
    ICON.bulb,
  );
});

test('study puzzle - every toolbar button is a target of at least 44 x 44', async ({ page }) => {
  test.setTimeout(60_000);
  await openPuzzle(page);
  const button = replayButton(page);
  await expect(button).toBeVisible();
  for (const each of await toolbarButtons(page).all()) {
    const box = (await each.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  // How far from the circle's centre a press still lands on the game move, each way.
  const reach = await button.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const cx = box.left + box.width / 2;
    const cy = box.top + box.height / 2;
    const hit = (x: number, y: number) => el.contains(document.elementFromPoint(x, y));
    const far = (dx: number, dy: number) => {
      let d = 0;
      while (d < 60 && hit(cx + dx * (d + 1), cy + dy * (d + 1))) d++;
      return d;
    };
    return { cx, cy, up: far(0, -1), down: far(0, 1), left: far(-1, 0), right: far(1, 0) };
  });
  expect(reach.up + reach.down + 1).toBeGreaterThanOrEqual(44);
  expect(reach.left + reach.right + 1).toBeGreaterThanOrEqual(44);
  // A press near the top of the target, on the edge of the circle, replays the move.
  await page.mouse.click(reach.cx, reach.cy - reach.up + 1);
  await expect.poll(() => pieceOn(page, 'h4')).toBe('white bishop');
});

test('study puzzle - the game move replayed with reduced motion: shown, held, then back', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openPuzzle(page);
  await expect(card(page)).toContainText('From your blitz game vs HlalVLSI');
  await replayButton(page).click();
  // No slide: the bishop is on h4 at once, with its badge.
  expect(await page.locator('cg-board piece.anim').count()).toBe(0);
  await expect.poll(() => pieceOn(page, 'h4'), { timeout: 300 }).toBe('white bishop');
  await expect(boardBadges(page)).toHaveCount(1);
  await expect.poll(() => pieceOn(page, 'g5'), { timeout: 4_000 }).toBe('white bishop');
  await expect(boardBadges(page)).toHaveCount(0);
});

test('study puzzle - Hint picks up the piece to move, its squares marked, not where it goes', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openPuzzle(page);
  await expect(card(page)).toContainText('Find a better move for White');
  // Before a first move: Hint, the game move and Skip, all three the quiet kind.
  const hint = page.getByRole('button', { name: 'Hint' });
  await expect(toolbarButtons(page)).toHaveText(['Hint', 'Skip']);
  await expect(toolbar(page).locator('[data-primary]')).toHaveCount(0);
  expect(await marked(page, 'move-dest')).toEqual([]);
  await hint.click();
  // The bishop on g5 picked up: its squares are dots, none of them singled out, no arrow.
  await expect
    .poll(() => marked(page, 'move-dest'))
    .toEqual(['c1', 'd2', 'e3', 'f4', 'f6', 'h4', 'h6']);
  expect(await page.locator('svg.cg-shapes-below line').count()).toBe(0);
  expect(await results(page)).toEqual({});
  // The hint is not a try, and the puzzle goes on: a wrong move, kept with hint: true.
  await tap(page, 'h4');
  await expect(card(page)).toHaveAttribute('data-stage', 'wrong', { timeout: ENGINE });
  expect((await results(page))['lichess:f6WkG3uO#15']).toMatchObject({
    result: 'failed',
    tries: 1,
    hint: true,
  });
  // After the try, Hint is still offered, beside the answer; the keyboard presses it too.
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(toolbarButtons(page)).toHaveText(['Hint', 'Answer']);
  expect(await marked(page, 'move-dest')).toEqual([]);
  await hint.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => marked(page, 'move-dest')).toContain('f6');
});

test('study puzzle - Hint during the replay of the game move: back to the position, piece picked up', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await openPuzzle(page);
  await expect(card(page)).toHaveAttribute('data-stage', 'find');
  await replayButton(page).click();
  await expect.poll(() => pieceOn(page, 'h4')).toBe('white bishop');
  await page.getByRole('button', { name: 'Hint' }).click();
  // At once the puzzle position (well before the replay would end), the bishop picked up.
  await expect.poll(() => pieceOn(page, 'g5'), { timeout: 1_000 }).toBe('white bishop');
  await expect
    .poll(() => marked(page, 'move-dest'), { timeout: 1_000 })
    .toEqual(['c1', 'd2', 'e3', 'f4', 'f6', 'h4', 'h6']);
  // It stays picked up after the replay's own time is over, and one tap plays the move.
  await page.waitForTimeout(1_800);
  expect(await marked(page, 'move-dest')).toContain('f6');
  await tap(page, 'f6');
  await expect(card(page)).not.toHaveAttribute('data-stage', 'find');
});

test('study puzzle - the game move again: look again, try again, then the answer', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openPuzzle(page);
  await expect(card(page)).toContainText('Find a better move for White');
  // No answer before a first try (owner, 2026-12-07): Skip stands in its place.
  await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show answer' })).toHaveCount(0);
  await play(page, 'g5', 'h4');
  await expect(card(page)).toHaveAttribute('data-stage', 'wrong', { timeout: ENGINE });
  await expect(page.getByRole('button', { name: 'Show answer' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Skip' })).toHaveCount(0);
  // The toolbar after a wrong try: Hint, Answer, and Try again the one main button.
  await expect(toolbarButtons(page)).toHaveText(['Hint', 'Answer', 'Try again']);
  await expect(mainTool(page)).toHaveAccessibleName('Try again');
  await expect(card(page)).toContainText('Bh4 is');
  await expect(card(page)).toContainText('The same move as in your game. Look again.');
  // The reply that punishes Bh4, in red; no words about it.
  await expect(page.locator('svg.cg-shapes-below line')).toHaveCount(1);
  expect(await arrowBrushes(page)).toEqual(['threat']);
  expect((await results(page))['lichess:f6WkG3uO#15']).toMatchObject({
    result: 'failed',
    tries: 1,
  });
  // Try again: back to the position.
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(card(page)).toContainText('Find a better move for White');
  await expect(page.locator('svg.cg-shapes-below line')).toHaveCount(0);
  // Escape does the same.
  await play(page, 'g5', 'h4');
  await expect(card(page)).toHaveAttribute('data-stage', 'wrong', { timeout: ENGINE });
  await expect(page.locator('svg.cg-shapes-below line')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(card(page)).toContainText('Find a better move for White');
  await expect(page.locator('svg.cg-shapes-below line')).toHaveCount(0);
  // After a try, the find card keeps Show answer (no Skip), Hint beside it.
  await expect(page.getByRole('button', { name: 'Skip' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Hint' })).toBeVisible();
  // Show answer: the engine's move on the board, and the puzzle kept as shown.
  await page.getByRole('button', { name: 'Show answer' }).click();
  await expect(card(page)).toContainText('The answer: Bxf6');
  await expect(card(page)).toContainText('In your game you played Bh4.');
  await expect(toolbarButtons(page)).toHaveText(['Try again', 'Game review', 'Next puzzle']);
  await expect(mainTool(page)).toHaveAccessibleName('Next puzzle');
  expect((await results(page))['lichess:f6WkG3uO#15']).toMatchObject({
    result: 'shown',
    tries: 2,
  });
  await page.getByRole('button', { name: 'Next puzzle' }).click();
  await expect(page).toHaveURL(/\/study\/lichess%3Af6WkG3uO%2333$/);
});
