import { expect, test, type Page } from '@playwright/test';
import { seed } from './support';
import { ICON } from '../src/ui/components/icons';

/**
 * Study (R2). The results of the puzzles are kept in the device storage of src/data/local.ts, in
 * a real browser's IndexedDB (Node has none); the page imports the module through the dev server.
 */

type Local = typeof import('../src/data/local');

test('study - results are kept on the device', async ({ page }) => {
  // A development page that does not open the app's storage, so nothing holds the database.
  await page.goto('/dev/badges/');
  const result = await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase('chessbyme');
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
    const MODULE_PATH = '/src/data/local.ts'; // a page address, not a file for the type checker
    const { local } = (await import(MODULE_PATH)) as Local;
    const empty = await local.getStudyResults();
    await local.setStudyResult('lichess:a#11', { result: 'failed', at: 1, tries: 2 });
    const one = await local.getStudyResults();
    await local.setStudyResult('lichess:b#3', { result: 'solved', at: 2, tries: 1, hint: true });
    await local.setStudyResult('lichess:a#11', { result: 'solved', at: 3, tries: 3 });
    const two = await local.getStudyResults();
    await local.clearAll();
    const cleared = await local.getStudyResults();
    return { empty, one, two, cleared };
  });
  expect(result.empty).toEqual({});
  expect(result.one).toEqual({ 'lichess:a#11': { result: 'failed', at: 1, tries: 2 } });
  expect(result.two).toEqual({
    'lichess:a#11': { result: 'solved', at: 3, tries: 3 },
    'lichess:b#3': { result: 'solved', at: 2, tries: 1, hint: true },
  });
  expect(result.cleared).toEqual({});
});

test('study - the menu has five items and Study opens /study', async ({ page }) => {
  await seed(page, '/');
  const bar = page.getByRole('navigation', { name: 'Main menu' });
  await expect(bar.getByRole('link')).toHaveText(['Home', 'Games', 'Study', 'Mirror', 'Board']);
  await bar.getByRole('link', { name: 'Study' }).click();
  await expect(page).toHaveURL(/\/study$/);
  await expect(bar.getByRole('link', { name: 'Study' })).toHaveAttribute('aria-current', 'page');
});

test.describe('1280x820', () => {
  test.use({ viewport: { width: 1280, height: 820 } });

  test('study - the side rail has Study, chosen on /study', async ({ page }) => {
    await seed(page, '/study');
    const rail = page.locator('nav[aria-label="Main menu"]').filter({ visible: true });
    await expect(rail.getByRole('link')).toHaveText(['Home', 'Games', 'Study', 'Mirror', 'Board']);
    await expect(rail.getByRole('link', { name: 'Study' })).toHaveAttribute('aria-current', 'page');
  });
});

test('study - /courses opens Study', async ({ page }) => {
  await seed(page, '/courses');
  await expect(page).toHaveURL(/\/study$/);
});

const ALL = 'LAGvRNey,HKl8S22m,f6WkG3uO';
const menuFree = (page: Page) => page.getByRole('main');

test('study - the hub: the next puzzle, then the topics with what is left', async ({ page }) => {
  await seed(page, '/study', ALL);
  const main = menuFree(page);
  // The first puzzle of the fixtures (select.test.ts): slow games first, 15. in f6WkG3uO.
  await expect(main.getByText('Find a better move for White')).toBeVisible();
  await expect(main.getByText('From your blitz game vs HlalVLSI')).toBeVisible();
  await expect(main.getByRole('link', { name: /^Start/ })).toHaveAttribute(
    'href',
    '/study/lichess%3Af6WkG3uO%2315',
  );
  // A topic row carries its topic in the address: Next and Skip keep to it there.
  await expect(main.getByRole('link', { name: /^Opening 3 puzzles left/ })).toHaveAttribute(
    'href',
    '/study/lichess%3Af6WkG3uO%2315?topic=opening',
  );
  await expect(main.getByRole('link', { name: /^Middlegame 2 puzzles left/ })).toHaveAttribute(
    'href',
    '/study/lichess%3Af6WkG3uO%2333?topic=middlegame',
  );
  // No puzzles in these topics: shown, not tappable.
  for (const name of ['Endgame', 'Tactics']) {
    await expect(main.getByRole('link', { name: new RegExp(name) })).toHaveCount(0);
    await expect(main.getByText(name, { exact: true })).toBeVisible();
  }
  await expect(main.getByText('None yet')).toHaveCount(2);
  await expect(main.getByText('5 puzzles from 3 analysed games')).toBeVisible();
});

test('study - a solved puzzle is left out of the next one and the counts', async ({ page }) => {
  await seed(page, '/study', ALL);
  await page.evaluate(async () => {
    const MODULE_PATH = '/src/data/local.ts';
    const { local } = (await import(MODULE_PATH)) as Local;
    await local.setStudyResult('lichess:f6WkG3uO#15', { result: 'solved', at: 1, tries: 1 });
    await local.setStudyResult('lichess:HKl8S22m#3', { result: 'failed', at: 2, tries: 2 });
  });
  await page.reload();
  const main = menuFree(page);
  // The blitz game's 17. comes next; in Opening, HKl8S22m#3 was failed, so the untried 6. of
  // HKl8S22m (ply 11) comes before it.
  await expect(main.getByRole('link', { name: /^Start/ })).toHaveAttribute(
    'href',
    '/study/lichess%3Af6WkG3uO%2333',
  );
  await expect(main.getByRole('link', { name: /^Opening 2 puzzles left/ })).toHaveAttribute(
    'href',
    '/study/lichess%3AHKl8S22m%2311?topic=opening',
  );
});

test('study - analysed games with no clear mistakes: say so, and go to My Games', async ({
  page,
}) => {
  await seed(page, '/study', 'LAGvRNey');
  await expect(page.getByText('No clear mistakes yet')).toBeVisible();
  await page.getByRole('link', { name: 'Go to My Games' }).click();
  await expect(page).toHaveURL(/\/games$/);
});

test('study - no analysed games: the course starts here', async ({ page }) => {
  await seed(page, '/study', '');
  await expect(page.getByText('Your course starts here', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Go to My Games' }).click();
  await expect(page).toHaveURL(/\/games$/);
});

test('study - an account with no games: the course starts here', async ({ page }) => {
  await page.goto(`/dev/seed/?empty=1&go=${encodeURIComponent('/study')}`);
  await expect(page.getByText('Your course starts here', { exact: true })).toBeVisible();
});

test('study - when the device cannot be read, Try again reads it again', async ({ page }) => {
  await seed(page, '/', ALL);
  // Reading the saved analyses fails until the test lets it through.
  await page.addInitScript(() => {
    const w = window as unknown as { failStudy?: boolean };
    w.failStudy = true;
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function (this: IDBObjectStore, key: IDBValidKey) {
      if (w.failStudy && this.name === 'analyses') throw new Error('test: cannot read');
      return get.call(this, key);
    };
  });
  await page.goto('/study');
  await expect(page.getByRole('alert')).toContainText("Your puzzles couldn't be read");
  await page.evaluate(() => {
    (window as unknown as { failStudy?: boolean }).failStudy = false;
  });
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('Find a better move for White')).toBeVisible();
});

/**
 * Changes a saved analysis straight in the store (the app's own writer refuses one that breaks
 * the contract): `no-moves` drops its move reviews, `older-rules` marks it as made under the
 * labelling rules before the current ones.
 */
async function changeSavedAnalysis(
  page: Page,
  gameId: string,
  change: 'no-moves' | 'older-rules' | 'no-mistakes',
): Promise<void> {
  await page.evaluate(
    ([id, how]) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('chessbyme');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('analyses', 'readwrite');
          const store = tx.objectStore('analyses');
          const read = store.get(id);
          read.onsuccess = () => {
            const changed = { ...(read.result as Record<string, unknown>) };
            if (how === 'no-moves') delete changed.moves;
            else if (how === 'no-mistakes')
              changed.moves = (changed.moves as { category: string }[]).map((move) =>
                ['miss', 'mistake', 'blunder'].includes(move.category)
                  ? { ...move, category: 'good' }
                  : move,
              );
            else changed.rulesVersion = (changed.rulesVersion as number) - 1;
            store.put(changed);
          };
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    [gameId, change] as const,
  );
}

test('study - a damaged saved analysis is skipped and the rest are shown', async ({ page }) => {
  await seed(page, '/', ALL);
  // HKl8S22m's analysis loses its move reviews.
  await changeSavedAnalysis(page, 'lichess:HKl8S22m', 'no-moves');
  await page.goto('/study');
  const main = menuFree(page);
  await expect(main.getByText('2 puzzles from 2 analysed games')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(main.getByRole('link', { name: /^Start/ })).toHaveAttribute(
    'href',
    '/study/lichess%3Af6WkG3uO%2315',
  );
  // Only f6WkG3uO's two puzzles: one in Opening, one in Middlegame.
  await expect(main.getByRole('link', { name: /^Opening 1 puzzle left/ })).toBeVisible();
  await expect(main.getByRole('link', { name: /^Middlegame 1 puzzle left/ })).toBeVisible();
});

test('study - only analyses of an older version: say they need updating in Game Review', async ({
  page,
}) => {
  await seed(page, '/', 'f6WkG3uO');
  await changeSavedAnalysis(page, 'lichess:f6WkG3uO', 'older-rules');
  await page.goto('/study');
  const main = menuFree(page);
  await expect(main.getByText('Your analyses need updating', { exact: true })).toBeVisible();
  await expect(
    main.getByText(
      'They were made by an older version of the app. Open a game in Game Review to update it, and its puzzles appear here.',
    ),
  ).toBeVisible();
  await expect(main.getByText('Your course starts here')).toHaveCount(0);
  await main.getByRole('link', { name: 'Go to My Games' }).click();
  await expect(page).toHaveURL(/\/games$/);
});

test('study - no mistakes in the current analyses, older ones beside them: say how many to update', async ({
  page,
}) => {
  await seed(page, '/', 'f6WkG3uO,HKl8S22m');
  await changeSavedAnalysis(page, 'lichess:f6WkG3uO', 'no-mistakes');
  await changeSavedAnalysis(page, 'lichess:HKl8S22m', 'older-rules');
  await page.goto('/study');
  const main = menuFree(page);
  await expect(main.getByText('No clear mistakes yet', { exact: true })).toBeVisible();
  await expect(
    main.getByText(/1 analysed game needs updating: open it in Game Review\.$/),
  ).toBeVisible();
});

test('study - analyses of an older version beside current ones: a line says how many', async ({
  page,
}) => {
  await seed(page, '/', ALL);
  await changeSavedAnalysis(page, 'lichess:HKl8S22m', 'older-rules');
  await page.goto('/study');
  const main = menuFree(page);
  await expect(main.getByText(/^2 puzzles from 2 analysed games/)).toBeVisible();
  await expect(
    main.getByText(/1 analysed game needs updating: open it in Game Review\.$/),
  ).toBeVisible();
  await expect(main.getByRole('link', { name: /^Start/ })).toBeVisible();
  // Without one of an older version, no such line.
  await seed(page, '/study', ALL);
  await expect(main.getByText('5 puzzles from 3 analysed games')).toBeVisible();
  await expect(main.getByText(/need(s)? updating/)).toHaveCount(0);
});

test('study - every puzzle solved: say so, and the topics are not tappable', async ({ page }) => {
  await seed(page, '/study', ALL);
  await page.evaluate(async () => {
    const MODULE_PATH = '/src/data/local.ts';
    const { local } = (await import(MODULE_PATH)) as Local;
    for (const id of ['f6WkG3uO#15', 'f6WkG3uO#33', 'HKl8S22m#3', 'HKl8S22m#11', 'HKl8S22m#27']) {
      await local.setStudyResult(`lichess:${id}`, { result: 'solved', at: 1, tries: 1 });
    }
  });
  await page.reload();
  const main = menuFree(page);
  await expect(main.getByText('Every puzzle solved')).toBeVisible();
  // No "Next puzzle" heading when there is none left.
  await expect(main.getByRole('heading', { name: 'Next puzzle' })).toHaveCount(0);
  await expect(main.getByText('All solved')).toHaveCount(2);
  await expect(main.getByRole('link', { name: /Opening|Middlegame/ })).toHaveCount(0);
  await main.getByRole('link', { name: 'Go to My Games' }).click();
  await expect(page).toHaveURL(/\/games$/);
});

// ---- the puzzle screen (Task 9), with the real engine ----

/** 15. in f6WkG3uO (blitz, White): the game went 15. Bh4; the engine's move was 15. Bxf6. */
const PUZZLE = '/study/lichess%3Af6WkG3uO%2315';
const ENGINE = 60_000;
const card = (page: Page) => page.locator('[data-stage]');
/** Opens the puzzle and waits for it: its placeholders (a header too) show while it is read. */
async function openPuzzle(page: Page): Promise<void> {
  await seed(page, PUZZLE, ALL);
  await card(page).waitFor();
}

/** The middle of a square on the screen, whichever way round the board is (as try.spec.ts). */
async function tap(page: Page, square: string): Promise<void> {
  const { x, y } = await page.evaluate((name) => {
    const board = document.querySelector('cg-board')!;
    const box = board.getBoundingClientRect();
    const white = board.closest('.cg-wrap')!.classList.contains('orientation-white');
    const file = 'abcdefgh'.indexOf(name[0]!);
    const rank = Number(name[1]) - 1;
    const column = white ? file : 7 - file;
    const row = white ? 7 - rank : rank;
    return {
      x: box.left + ((column + 0.5) * box.width) / 8,
      y: box.top + ((row + 0.5) * box.height) / 8,
    };
  }, square);
  await page.mouse.click(x, y);
}
async function play(page: Page, from: string, to: string): Promise<void> {
  await tap(page, from);
  await tap(page, to);
}
const results = (page: Page) =>
  page.evaluate(async () => {
    const MODULE_PATH = '/src/data/local.ts';
    const { local } = (await import(MODULE_PATH)) as Local;
    return local.getStudyResults();
  });

/** The brushes of the arrows on the board, as chessground keys them (as analysis-board.spec.ts). */
const arrowBrushes = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('svg.cg-shapes line')].map((line) => {
      let hash = '';
      for (let at: Element | null = line; at && !hash; at = at.parentElement) {
        hash = at.getAttribute('cgHash') ?? '';
      }
      return ['best', 'threat'].find((brush) => hash.includes(brush)) ?? '';
    }),
  );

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

/** The piece standing on a square ("white bishop"), read from where it is drawn; '' if none. */
const pieceOn = (page: Page, square: string) =>
  page.evaluate((name) => {
    const board = document.querySelector('cg-board')!;
    const box = board.getBoundingClientRect();
    const white = board.closest('.cg-wrap')!.classList.contains('orientation-white');
    const size = box.width / 8;
    for (const piece of board.querySelectorAll('piece')) {
      if (piece.classList.contains('ghost')) continue;
      const at = piece.getBoundingClientRect();
      const column = Math.floor((at.left + at.width / 2 - box.left) / size);
      const row = Math.floor((at.top + at.height / 2 - box.top) / size);
      const file = 'abcdefgh'[white ? column : 7 - column];
      const rank = white ? 8 - row : row + 1;
      if (`${file}${rank}` === name)
        return piece.className.replace(/\s*\b(anim|fading|dragging)\b/g, '').trim();
    }
    return '';
  }, square);
const boardBadges = (page: Page) => page.locator('[class*="tone-"]');
const replayButton = (page: Page) =>
  page.getByRole('button', { name: 'Show the move you played, Bh4' });
const toolbar = (page: Page) => page.getByRole('navigation', { name: 'Puzzle actions' });
const toolbarButtons = (page: Page) => toolbar(page).getByRole('button');
const progressRow = (page: Page) => page.locator('[data-progress]');
/** The one accent-filled button of the moment, if any. */
const mainTool = (page: Page) => toolbar(page).locator('[data-primary]');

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

/** The squares chessground marks with a class ("selected", "move-dest"), read from where they are. */
const marked = (page: Page, kind: string) =>
  page.evaluate((cls) => {
    const board = document.querySelector('cg-board')!;
    const box = board.getBoundingClientRect();
    const white = board.closest('.cg-wrap')!.classList.contains('orientation-white');
    const size = box.width / 8;
    // Chessground keeps squares it no longer shows, hidden: only those on the board count.
    return [...board.querySelectorAll(`square.${cls}`)]
      .filter((square) => square.getBoundingClientRect().width > 0)
      .map((square) => {
        const at = square.getBoundingClientRect();
        const column = Math.floor((at.left + at.width / 2 - box.left) / size);
        const row = Math.floor((at.top + at.height / 2 - box.top) / size);
        return `${'abcdefgh'[white ? column : 7 - column]}${white ? 8 - row : row + 1}`;
      })
      .sort();
  }, kind);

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
  expect(await page.locator('svg.cg-shapes line').count()).toBe(0);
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
  await expect(page.locator('svg.cg-shapes line')).toHaveCount(1);
  expect(await arrowBrushes(page)).toEqual(['threat']);
  expect((await results(page))['lichess:f6WkG3uO#15']).toMatchObject({
    result: 'failed',
    tries: 1,
  });
  // Try again: back to the position.
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(card(page)).toContainText('Find a better move for White');
  await expect(page.locator('svg.cg-shapes line')).toHaveCount(0);
  // Escape does the same.
  await play(page, 'g5', 'h4');
  await expect(card(page)).toHaveAttribute('data-stage', 'wrong', { timeout: ENGINE });
  await expect(page.locator('svg.cg-shapes line')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(card(page)).toContainText('Find a better move for White');
  await expect(page.locator('svg.cg-shapes line')).toHaveCount(0);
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
  // The reply that punishes Qxf6, in red.
  await expect(page.locator('svg.cg-shapes line')).toHaveCount(1);
  expect(await arrowBrushes(page)).toEqual(['threat']);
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
  await expect(page.locator('svg.cg-shapes line')).toHaveCount(1);
  expect(await arrowBrushes(page)).toEqual(['best']);
  await expect(page.locator('cg-board piece.white.queen')).toHaveCount(1);
  await expect(toolbarButtons(page)).toHaveText(['Try again', 'Game review', 'Next puzzle']);
  // Still failed: the answer came after a slip.
  expect((await results(page))['lichess:f6WkG3uO#15']).toMatchObject({ result: 'failed' });
  await expect(page.getByRole('button', { name: 'Next puzzle' })).toBeVisible();
  // Try again: the puzzle position, the arrow gone.
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(card(page)).toContainText('Find a better move for White');
  await expect(page.locator('svg.cg-shapes line')).toHaveCount(0);
});

/** The id of the puzzle on the screen, from its address. */
const shownId = (page: Page) =>
  decodeURIComponent(new URL(page.url()).pathname.replace('/study/', ''));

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
  await expect(page.getByRole('heading', { name: /Middlegame · 1 of 2/ })).toBeVisible();
  // The other Middlegame puzzle, not the Opening one that comes first in the whole list.
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page).toHaveURL(/\/study\/lichess%3AHKl8S22m%2327\?topic=middlegame$/);
  await expect(page.getByRole('heading', { name: /Middlegame · 2 of 2/ })).toBeVisible();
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
    'Game review',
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
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(card(page)).toHaveAttribute('data-stage', 'wrong', { timeout: ENGINE });
  expect((await results(page))['lichess:f6WkG3uO#15']).toMatchObject({ result: 'failed' });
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
  await expect(toolbarButtons(page)).toHaveText(['Retry']);
  await expect(mainTool(page)).toHaveAccessibleName('Retry');
  await page.unroute('**/engines/**');
  await page.getByRole('button', { name: 'Retry' }).click();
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
  expect(await focused()).toBe('Game review');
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

/** Holds the device storage closed (its open never answers) until `release` is called. */
const holdStorage = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as { held?: (() => void)[]; release?: () => void };
    w.held = [];
    let holding = true;
    w.release = () => {
      holding = false;
      for (const go of w.held!.splice(0)) go();
    };
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (this: IDBFactory, ...args: [string, number?]) {
      const request = open.apply(this, args);
      const add = request.addEventListener.bind(request);
      request.addEventListener = ((type: string, listener: EventListener, options?: unknown) => {
        if (type !== 'success') return add(type, listener, options as boolean);
        add(type, (event) => {
          const go = () => listener.call(request, event);
          if (holding) w.held!.push(go);
          else go();
        });
      }) as typeof request.addEventListener;
      return request;
    };
  });

const boardBox = (page: Page, selector: string) =>
  page.locator(selector).evaluate((el) => {
    const box = el.getBoundingClientRect();
    return { x: box.x, y: box.y, width: box.width, height: box.height };
  });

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

/** The review's move bar: where its buttons end (above its safe-area padding), and its height. */
const reviewBar = (page: Page) =>
  page.locator('nav[aria-label="Step through the game"]').evaluate((nav) => {
    const box = nav.getBoundingClientRect();
    return {
      foot: box.bottom - parseFloat(getComputedStyle(nav).paddingBottom),
      height: box.height,
    };
  });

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
