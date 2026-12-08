import { expect, test, type Page } from '@playwright/test';
import {
  ENGINE,
  PUZZLE,
  card,
  marked,
  openPuzzle,
  pieceOn,
  play,
  progressRow,
  shownId,
  toolbar,
} from './studySupport';

/**
 * Study: a puzzle solved with the keyboard alone (R3, owner 2026-12-08): the move field (a move
 * typed in SAN or UCI, Enter plays it as a drag would), the keys h s n Esc ?, and when the field
 * shows (a mouse or trackpad; on a touch-only device once a key is pressed, for the session).
 */

const field = (page: Page) => page.getByRole('textbox', { name: 'Your move' });
const fieldError = (page: Page) => page.locator('[data-move-field] [role="alert"]');
const replyNote = (page: Page) => page.locator('p.visually-hidden[aria-live="polite"]');
const focusedName = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return 'body';
    return el.getAttribute('aria-label') ?? el.textContent ?? el.tagName;
  });

/** Presses Tab until the move field has focus, as a keyboard user would get there. */
async function tabToField(page: Page): Promise<void> {
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab');
    if (await field(page).evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error('Tab never reached the move field');
}

/** Types a move into the focused field and presses Enter. */
async function enter(page: Page, move: string): Promise<void> {
  await page.keyboard.type(move);
  await page.keyboard.press('Enter');
}

test('study puzzle keyboard - solved with the keyboard alone, then Open in Game Review', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await openPuzzle(page);
  await tabToField(page);
  // The field shows the keyboard focus ring.
  expect(
    await page
      .locator('[data-move-field] > div')
      .evaluate((el) => getComputedStyle(el).outlineStyle),
  ).not.toBe('none');
  // 15. Bxf6, typed in SAN: played as if dragged, judged by the engine.
  await enter(page, 'Bxf6');
  await expect(field(page)).toHaveValue('');
  await expect(card(page)).toContainText('Bxf6 is best', { timeout: ENGINE });
  await expect(card(page)).toContainText('Move 1 of 3');
  // Focus stays in the field, which takes no move while the engine replies.
  await expect(field(page)).toBeFocused();
  // The engine's reply is spoken; then the field takes the next move (the moves of
  // study-puzzle-solve.spec.ts: Ne2, Nd2 in UCI, a4).
  await expect(replyNote(page)).toHaveText(/^The engine replied \S+\.$/, { timeout: ENGINE });
  await expect(field(page)).toBeEditable({ timeout: ENGINE });
  await enter(page, 'Ne2');
  await expect(card(page)).toContainText('Move 2 of 3', { timeout: ENGINE });
  await expect(field(page)).toBeEditable({ timeout: ENGINE });
  await enter(page, 'b1d2');
  await expect(card(page)).toContainText('Move 3 of 3', { timeout: ENGINE });
  await expect(field(page)).toBeEditable({ timeout: ENGINE });
  await enter(page, 'a4');
  await expect(card(page)).toHaveAttribute('data-stage', /proved|slipped/, { timeout: ENGINE });
  // The result is in the card, which a screen reader reads out when it changes.
  await expect(card(page)).toHaveAttribute('aria-live', 'polite');
  await expect(card(page)).toContainText(/Proved|is a|slipped/);
  // The puzzle is over: the field takes no move, and Tab goes on to the toolbar.
  await expect(field(page)).not.toBeEditable();
  await expect(field(page)).toHaveAttribute('aria-disabled', 'true');
  for (let i = 0; i < 4 && (await focusedName(page)) !== 'Open in Game Review'; i++) {
    await page.keyboard.press('Tab');
  }
  expect(await focusedName(page)).toBe('Open in Game Review');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/review\//);
});

test('study puzzle keyboard - a move that cannot be played: said under the field, nothing moves', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openPuzzle(page);
  await tabToField(page);
  await enter(page, 'Rxe9');
  await expect(fieldError(page)).toHaveText("Rxe9 isn't a move. Type one as Nf3 or g1f3.");
  await expect(field(page)).toHaveAttribute('aria-invalid', 'true');
  // The text stays, to be put right; typing takes the error away.
  await expect(field(page)).toHaveValue('Rxe9');
  await page.keyboard.press('Backspace');
  await expect(fieldError(page)).toHaveCount(0);
  // Escape empties the field (and does not try again: nothing to try again here anyway).
  await page.keyboard.press('Escape');
  await expect(field(page)).toHaveValue('');
  await expect(field(page)).toBeFocused();
  // A move written right, but not legal here: the e-pawn is blocked.
  await enter(page, 'e5');
  await expect(fieldError(page)).toHaveText("e5 isn't a legal move here.");
  await expect(card(page)).toHaveAttribute('data-stage', 'find');
  expect(await pieceOn(page, 'g5')).toBe('white bishop');
  expect(await pieceOn(page, 'e4')).toBe('white pawn');
  // Lower case where only one move fits: the bishop takes on f6.
  await page.keyboard.press('Escape');
  await enter(page, 'bxf6');
  await expect(card(page)).toHaveAttribute('data-stage', /checking|playing|better-exists/);
  await expect(fieldError(page)).toHaveCount(0);
});

test('study puzzle keyboard - the game move typed again: wrong; Escape in the field tries again', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openPuzzle(page);
  await tabToField(page);
  await enter(page, 'g5h4');
  await expect(card(page)).toHaveAttribute('data-stage', 'wrong', { timeout: ENGINE });
  // Focus is not lost: still in the field, which takes no move now.
  await expect(field(page)).toBeFocused();
  await expect(field(page)).not.toBeEditable();
  // From the empty field, Escape is the screen's Try again.
  await page.keyboard.press('Escape');
  await expect(card(page)).toHaveAttribute('data-stage', 'find');
  await expect(field(page)).toBeEditable();
  await expect(field(page)).toBeFocused();
});

test('study puzzle keyboard - h Hint, s Skip, n only once Next puzzle shows, ? the list', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openPuzzle(page);
  const first = shownId(page);
  // n: no Next puzzle button yet, so nothing.
  await page.keyboard.press('n');
  await page.waitForTimeout(300);
  expect(shownId(page)).toBe(first);
  // ? lists the keys of this screen; Escape closes the list and does nothing else.
  await page.keyboard.press('?');
  const sheet = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('dt')).toHaveText([
    'Play the move you typed',
    'Hint',
    'Skip (before your first try)',
    'Next puzzle',
    'Try again',
    'Show this list',
  ]);
  await expect(sheet.locator('kbd')).toHaveText(['Enter', 'h', 's', 'n', 'Esc', '?']);
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(card(page)).toHaveAttribute('data-stage', 'find');
  // Letters typed into the field are a move, not keys.
  await field(page).focus();
  await page.keyboard.type('h');
  await expect(field(page)).toHaveValue('h');
  expect(await marked(page, 'move-dest')).toEqual([]);
  await page.keyboard.press('Escape');
  await field(page).blur();
  // h: Hint picks up the bishop, f6 among its squares (capital H too).
  await page.keyboard.press('H');
  await expect.poll(() => marked(page, 'move-dest')).toContain('f6');
  // s: Skip, before the first try: on to another puzzle.
  await page.keyboard.press('s');
  await expect.poll(() => shownId(page)).not.toBe(first);
});

test('study puzzle keyboard - n: Next puzzle once the puzzle is over', async ({ page }) => {
  test.setTimeout(120_000);
  await openPuzzle(page);
  await play(page, 'g5', 'h4');
  await expect(card(page)).toHaveAttribute('data-stage', 'wrong', { timeout: ENGINE });
  await page.getByRole('button', { name: 'Show answer' }).click();
  await expect(card(page)).toHaveAttribute('data-stage', 'shown');
  // No Skip once tried: s does nothing.
  await page.keyboard.press('s');
  await page.waitForTimeout(300);
  expect(shownId(page)).toBe('lichess:f6WkG3uO#15');
  await page.keyboard.press('n');
  await expect.poll(() => shownId(page)).not.toBe('lichess:f6WkG3uO#15');
});

test.describe('a touch-only phone', () => {
  test.use({ isMobile: true, hasTouch: true });

  test('study puzzle keyboard - no field until a key is pressed; then for the rest of the session', async ({
    page,
    context,
  }) => {
    test.setTimeout(120_000);
    await openPuzzle(page);
    // Hidden, taking no room: the screen as it was before the field.
    await expect(field(page)).toBeHidden();
    expect(
      await page.locator('[data-move-field]').evaluate((el) => getComputedStyle(el).display),
    ).toBe('none');
    // A key pressed (a keyboard joined to the phone): h shows the field and gives the hint.
    await page.keyboard.press('h');
    await expect(field(page)).toBeVisible();
    await expect.poll(() => marked(page, 'move-dest')).toContain('f6');
    // Still there after a reload: this browser session remembers it.
    await page.reload();
    await expect(card(page)).toHaveAttribute('data-stage', 'find');
    await expect(field(page)).toBeVisible();
    // A new session (another tab of its own) starts without it again.
    const other = await context.newPage();
    await other.goto(PUZZLE);
    await expect(card(other)).toHaveAttribute('data-stage', 'find');
    await expect(field(other)).toBeHidden();
  });
});

for (const [width, height, wide] of [
  [390, 844, false],
  [375, 667, false],
  [375, 812, false],
  [430, 932, false],
  [320, 568, false],
  [820, 1180, false],
  [1180, 820, true],
  [1280, 820, true],
  [667, 375, true],
  [568, 320, true],
] as const) {
  test.describe(`${width}x${height} with a mouse`, () => {
    test.use({ viewport: { width, height } });

    test('study puzzle keyboard - the field and its error fit: under the board, or beside it under the card', async ({
      page,
    }) => {
      test.setTimeout(60_000);
      await openPuzzle(page);
      await field(page).fill('e5');
      await field(page).press('Enter');
      await expect(fieldError(page)).toBeVisible();
      const box = await page.evaluate(() => {
        const rect = (selector: string) =>
          document.querySelector(selector)!.getBoundingClientRect();
        return {
          form: rect('[data-move-field]'),
          board: rect('cg-container'),
          card: rect('[data-stage]'),
          toolbar: rect('nav[aria-label="Puzzle actions"]'),
          scroll: document.scrollingElement!.scrollHeight - window.innerHeight,
        };
      });
      const progress = (await progressRow(page).boundingBox())!;
      expect(box.scroll).toBe(0);
      expect(box.form.bottom).toBeLessThanOrEqual(box.toolbar.top + 0.5);
      if (wide) {
        // In the side column, under the card, with the line that tells Enter and ?.
        expect(box.form.left).toBeGreaterThanOrEqual(box.board.right);
        expect(box.form.top).toBeGreaterThanOrEqual(box.card.bottom);
      } else {
        // Under the progress row, the board's width.
        expect(box.form.top).toBeGreaterThanOrEqual(progress.y + progress.height - 0.5);
        expect(Math.abs(box.form.width - box.board.width)).toBeLessThanOrEqual(1);
      }
      await field(page).fill('');
      await expect(page.getByText('Enter plays it · ? lists the keys')).toHaveCount(wide ? 1 : 0);
      await expect(toolbar(page)).toBeVisible();
    });
  });
}
