import { expect, test } from '@playwright/test';
import { seed } from './support';
import {
  ALL,
  PUZZLE,
  ENGINE,
  card,
  openPuzzle,
  tap,
  play,
  results,
  arrowBrushes,
  arrowLook,
  toolbarButtons,
  progressRow,
  mainTool,
  marked,
  type Local,
} from './studySupport';

/** Study: solving a puzzle with the real engine: proved, after a hint, Play on, slipped, shown, kept (split from study.spec.ts, test-speed round 2026-12-08). */

test('study puzzle - the move found, then proved against the best replies', async ({ page }) => {
  test.setTimeout(240_000);
  await openPuzzle(page);
  await expect(page.getByRole('heading', { name: /Opening · 1 of 3/ })).toBeVisible();
  await expect(card(page)).toContainText('Find a better move for White');
  await expect(card(page)).toContainText('From your blitz game vs HlalVLSI');
  await play(page, 'g5', 'f6');
  await expect(card(page)).toContainText('Bxf6 is best', { timeout: ENGINE });
  await expect(card(page)).toContainText('Move 1 of 3');
  // The reader's move stays on the board with its badge for a moment before the engine replies.
  const shown = page.getByRole('img', { name: 'Board after 8. Bxf6, the best move' });
  await expect(shown).toBeVisible();
  await page.waitForTimeout(500);
  await expect(shown).toBeVisible();
  // The engine replies; the reader keeps the advantage for three more moves.
  await expect(card(page)).toHaveAttribute('data-stage', 'playing');
  await expect(page.locator('.cg-wrap')).toHaveClass(/orientation-white/);
  // The engine replies after the reader's move has been shown for a moment.
  await expect(page.getByRole('img', { name: /^Board after 8... / })).toBeVisible({
    timeout: ENGINE,
  });
  await play(page, 'g1', 'e2');
  await expect(card(page)).toContainText('Move 2 of 3', { timeout: ENGINE });
  // "Move 2 of 3" shows once the engine has replied: the reader's turn again.
  await play(page, 'b1', 'd2');
  await expect(card(page)).toContainText('Move 3 of 3', { timeout: ENGINE });
  await play(page, 'a2', 'a4');
  await expect(card(page)).toHaveAttribute('data-stage', /proved|slipped/, { timeout: ENGINE });
  const stage = await card(page).getAttribute('data-stage');
  expect((await results(page))['lichess:f6WkG3uO#15']).toMatchObject({
    result: stage === 'proved' ? 'solved' : 'failed',
    tries: 1,
  });
  await expect(page.getByRole('button', { name: 'Open in Game Review' })).toBeVisible();
  if (stage === 'proved') {
    await expect(toolbarButtons(page)).toHaveText(['Game review', 'Next puzzle']);
    // The progress row counts it at once.
    await expect(progressRow(page)).toContainText('1 solved');
  }
  await expect(mainTool(page)).toHaveAccessibleName('Next puzzle');
  // Next puzzle: the next one not solved (17. in the same game).
  await page.getByRole('button', { name: 'Next puzzle' }).click();
  await expect(page).toHaveURL(/\/study\/lichess%3Af6WkG3uO%2333$/);
  await expect(page.getByRole('heading', { name: /Middlegame/ })).toBeVisible();
});

test('study puzzle - solved after a hint still counts as solved, kept with hint', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await openPuzzle(page);
  await page.getByRole('button', { name: 'Hint' }).click();
  await expect.poll(() => marked(page, 'move-dest')).toContain('f6');
  // The bishop is picked up already: one tap on f6 plays it.
  await tap(page, 'f6');
  await expect(card(page)).toContainText('Bxf6 is best', { timeout: ENGINE });
  // The engine replies after the reader's move has been shown for a moment.
  await expect(page.getByRole('img', { name: /^Board after 8... / })).toBeVisible({
    timeout: ENGINE,
  });
  await play(page, 'g1', 'e2');
  await expect(card(page)).toContainText('Move 2 of 3', { timeout: ENGINE });
  await play(page, 'b1', 'd2');
  await expect(card(page)).toContainText('Move 3 of 3', { timeout: ENGINE });
  await play(page, 'a2', 'a4');
  await expect(card(page)).toHaveAttribute('data-stage', /proved|slipped/, { timeout: ENGINE });
  const stage = await card(page).getAttribute('data-stage');
  const kept = (await results(page))['lichess:f6WkG3uO#15'];
  expect(kept).toMatchObject({
    result: stage === 'proved' ? 'solved' : 'failed',
    tries: 1,
    hint: true,
  });
  expect(Object.keys(kept ?? {}).sort()).toEqual(['at', 'hint', 'result', 'tries']);
});

test('study puzzle - a good move with a better one left: Play on proves it from there', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openPuzzle(page);
  await expect(card(page)).toContainText('Find a better move for White');
  // 15. Be3, the engine's second choice: right, but Bxf6 is better.
  await play(page, 'g5', 'e3');
  await expect(card(page)).toHaveAttribute('data-stage', 'better-exists', { timeout: ENGINE });
  await expect(card(page)).toContainText('Be3 is');
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expect(toolbarButtons(page)).toHaveText(['Try again', 'Play on']);
  await expect(mainTool(page)).toHaveAccessibleName('Play on');
  await page.getByRole('button', { name: 'Play on' }).click();
  await expect(card(page)).toHaveAttribute('data-stage', 'playing');
  await expect(page.getByRole('button', { name: 'Play on' })).toHaveCount(0);
  // While the moves are played, the toolbar is empty.
  await expect(toolbarButtons(page)).toHaveCount(0);
  // The engine replies to Be3, then the reader plays on.
  await expect(card(page)).toContainText('Now keep the advantage', { timeout: ENGINE });
  await expect(card(page)).toContainText('Move 1 of 3');
  // The move is judged as part of the proof: on to the next one, or (a3 is weak) slipped.
  await play(page, 'a2', 'a3');
  await expect(card(page)).toContainText(/Move 2 of 3|The advantage slipped/, { timeout: ENGINE });
});

test('study puzzle - the advantage slipped: the move named, then the answer for it', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await openPuzzle(page);
  await play(page, 'g5', 'f6');
  await expect(card(page)).toContainText('Bxf6 is best', { timeout: ENGINE });
  // The engine takes back on f6 (the reader's turn again); then the queen takes on f6, and is lost.
  await expect(card(page)).toContainText('Now keep the advantage', { timeout: ENGINE });
  await play(page, 'f3', 'f6');
  await expect(card(page)).toHaveAttribute('data-stage', 'slipped', { timeout: ENGINE });
  await expect(card(page)).toContainText(/Qxf6 is a (blunder|mistake|miss)/);
  await expect(card(page)).toContainText('The advantage slipped after Bxf6.');
  // The card's badge is the move's own label, never the Inaccuracy one.
  const badge = card(page).locator('span[aria-hidden="true"]').first();
  await expect(badge).toHaveClass(/fill-(blunder|mistake|miss)/);
  await expect(badge).not.toHaveClass(/fill-inaccuracy/);
  // The reply that punishes Qxf6, in red: ...Qxf6, onto the queen it takes.
  await expect(page.locator('svg.cg-shapes-below line')).toHaveCount(1);
  expect(await arrowBrushes(page)).toEqual(['threat']);
  // Drawn as the green answer, only its colour differs (owner, 2026-12-08): one see-through layer
  // under the pieces, so the queen it takes keeps its own colours; nothing over the pieces.
  const red = await arrowLook(page);
  expect(red).toMatchObject({ under: true, layer: '0.6', above: 0 });
  expect((await results(page))['lichess:f6WkG3uO#15']).toMatchObject({ result: 'failed' });
  // Over: Open in Game Review is offered.
  await expect(page.getByRole('button', { name: 'Open in Game Review' })).toBeVisible();

  // Show answer: the position before Qxf6, the engine's move there drawn as an arrow.
  // Three at most: Game review in place of Try again here.
  await expect(toolbarButtons(page)).toHaveText(['Answer', 'Game review', 'Next puzzle']);
  await expect(mainTool(page)).toHaveAccessibleName('Next puzzle');
  await page.getByRole('button', { name: 'Show answer' }).click();
  await expect(card(page)).toHaveAttribute('data-stage', 'slip-shown');
  await expect(card(page)).toContainText('The answer: ');
  await expect(card(page)).toContainText(/kept the advantage\. You played Qxf6\./);
  await expect(page.locator('svg.cg-shapes-below line')).toHaveCount(1);
  expect(await arrowBrushes(page)).toEqual(['best']);
  const green = await arrowLook(page);
  expect({ ...green, colour: red.colour }).toEqual(red);
  expect(green.colour).not.toBe(red.colour);
  await expect(page.locator('cg-board piece.white.queen')).toHaveCount(1);
  await expect(toolbarButtons(page)).toHaveText(['Try again', 'Game review', 'Next puzzle']);
  // Still failed: the answer came after a slip.
  expect((await results(page))['lichess:f6WkG3uO#15']).toMatchObject({ result: 'failed' });
  await expect(page.getByRole('button', { name: 'Next puzzle' })).toBeVisible();
  // Try again: the puzzle position, the arrow gone.
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(card(page)).toContainText('Find a better move for White');
  await expect(page.locator('svg.cg-shapes-below line')).toHaveCount(0);
});

test('study puzzle - after Show answer the puzzle stays shown, whatever is played next', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openPuzzle(page);
  await play(page, 'g5', 'h4');
  await expect(card(page)).toHaveAttribute('data-stage', 'wrong', { timeout: ENGINE });
  await page.getByRole('button', { name: 'Show answer' }).click();
  await expect(card(page)).toHaveAttribute('data-stage', 'shown');
  expect((await results(page))['lichess:f6WkG3uO#15']).toMatchObject({ result: 'shown' });
  // Try again, and a wrong move: still shown, not failed.
  await page.getByRole('button', { name: 'Try again' }).click();
  await play(page, 'g5', 'h4');
  await expect(card(page)).toHaveAttribute('data-stage', 'wrong', { timeout: ENGINE });
  // Give a save the time it would take.
  await page.waitForTimeout(300);
  expect((await results(page))['lichess:f6WkG3uO#15']).toMatchObject({
    result: 'shown',
    tries: 1,
  });
});

test('study puzzle - a solved puzzle stays solved after a later wrong move', async ({ page }) => {
  test.setTimeout(120_000);
  await seed(page, '/study', ALL);
  await page.evaluate(async () => {
    const MODULE_PATH = '/src/data/local.ts';
    const { local } = (await import(MODULE_PATH)) as Local;
    await local.setStudyResult('lichess:f6WkG3uO#15', { result: 'solved', at: 1, tries: 1 });
  });
  await page.goto(PUZZLE);
  await expect(card(page)).toHaveAttribute('data-stage', 'find');
  await play(page, 'g5', 'h4');
  await expect(card(page)).toHaveAttribute('data-stage', 'wrong', { timeout: ENGINE });
  await page.getByRole('button', { name: 'Show answer' }).click();
  await expect(card(page)).toHaveAttribute('data-stage', 'shown');
  await page.waitForTimeout(300);
  expect((await results(page))['lichess:f6WkG3uO#15']).toEqual({
    result: 'solved',
    at: 1,
    tries: 1,
  });
});
