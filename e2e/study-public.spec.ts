import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { outsideRequests, seed, usePhoneFont } from './support';
import {
  ALL,
  boardBadges,
  card,
  changeSavedAnalysis,
  mainTool,
  marked,
  menuFree,
  pieceOn,
  play,
  progressRow,
  publicGroup,
  results,
  tap,
  toolbar,
  toolbarButtons,
  topics,
  type Local,
} from './studySupport';

/**
 * Study with the public puzzles (R5): Lichess puzzles for a reader with few of their own, judged by
 * their stored answers, without an engine. No account here, so the level is 1200.
 */

type Row = [id: string, fen: string, moves: string, rating: number];
/** The shipped puzzles of a topic in the order a reader at 1200 gets them: the nearest first. */
function inOrder(topic: string): Row[] {
  const file = new URL(`../src/data/publicPuzzles/${topic}.json`, import.meta.url);
  const { puzzles } = JSON.parse(readFileSync(file, 'utf8')) as { puzzles: Row[] };
  return puzzles
    .map((row, at) => ({ row, at, off: Math.abs(row[3] - 1200) }))
    .sort((a, b) => a.off - b.off || a.row[3] - b.row[3] || a.at - b.at)
    .map(({ row }) => row);
}
const OPENING = inOrder('opening');
/** LGPDw, rated 1200: after 8. Qxb7 Black plays 8... Bxc3+ 9. bxc3 Qd1#. */
const FIRST = OPENING[0]!;

const open = async (page: Page, topic = 'opening') => {
  await page.goto(`/study/practice/${topic}`);
  await card(page).waitFor();
};
/** Plays a right move that is not the last, and waits for the stored reply. The card's new words
 *  stay after the reply, so a slow computer cannot miss them as it could the held move. */
const playOn = async (page: Page, from: string, to: string) => {
  const before = (await card(page).locator('p').first().textContent())!;
  await play(page, from, to);
  await expect(card(page).locator('p').first()).not.toHaveText(before);
  await expect(card(page)).toContainText('is right');
  await expect(card(page)).toHaveAttribute('data-stage', 'find');
};
/** Marks every puzzle of a topic but one as solved; written at once, not one by one. */
const onlyLeft = async (page: Page, topic: string, left: string) => {
  await page.goto('/study');
  await page.evaluate(
    ([name, ids]) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('chessbyme');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const tx = request.result.transaction('kv', 'readwrite');
          const solved = { result: 'solved', at: 1, tries: 1 };
          tx.objectStore('kv').put(
            Object.fromEntries(ids.map((id) => [`public:${name}:${id}`, solved])),
            'study:results',
          );
          tx.oncomplete = () => {
            request.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    [
      topic,
      inOrder(topic)
        .map(([id]) => id)
        .filter((id) => id !== left),
    ] as const,
  );
};
const button = (page: Page, name: string) => toolbar(page).getByRole('button', { name });
const field = (page: Page) => page.getByRole('textbox', { name: 'Your move' });

test('study public - the test reads the puzzles as the app orders them', () => {
  expect(FIRST).toEqual([
    'LGPDw',
    'r2qk2r/ppp2ppp/2n2n2/4b3/2P3b1/1QN1P3/PP3PPP/R1B1KBNR w KQkq - 5 8',
    'b3b7 e5c3 b2c3 d8d1',
    1200,
  ]);
});

test('study public - solved from the stored answers: no engine, no other site, kept after a reload', async ({
  page,
}) => {
  const outside = outsideRequests(page);
  const engine: string[] = [];
  page.on('request', (request) => {
    if (/stockfish|\/engines\//.test(request.url())) engine.push(request.url());
  });
  await open(page);
  await expect(page).toHaveTitle('Opening puzzle · Study · Chess by me');
  await expect(card(page)).toContainText('Find the best move for Black');
  await expect(card(page)).toContainText('Not from your games · rated 1200');
  await expect(progressRow(page)).toHaveText('Opening · not from your games0 solved');
  await expect(toolbarButtons(page)).toHaveText(['Hint', 'Skip']);

  await play(page, 'e5', 'c3');
  await expect(card(page)).toContainText('Bxc3+ is right');
  await expect(card(page)).toContainText('Now find the next move.');
  // The stored reply, then the reader's turn again.
  await expect(card(page)).toHaveAttribute('data-stage', 'find');
  await expect.poll(() => pieceOn(page, 'c3')).toBe('white pawn');
  await expect(card(page)).toContainText('Bxc3+ is right');
  await expect(toolbarButtons(page)).toHaveText(['Hint', 'Answer']);

  await play(page, 'd8', 'd1');
  await expect(card(page)).toHaveAttribute('data-stage', 'solved');
  await expect(card(page)).toContainText('Solved');
  await expect(card(page)).toContainText('You found every move.');
  await expect(boardBadges(page).first()).toBeVisible();
  await expect(toolbarButtons(page)).toHaveText(['Next puzzle']);
  await expect(progressRow(page)).toContainText('1 solved');
  await expect
    .poll(async () => (await results(page))['public:opening:LGPDw'])
    .toEqual({ result: 'solved', at: expect.any(Number) as unknown as number, tries: 1 });

  await page.reload();
  await expect(progressRow(page)).toContainText('1 solved');
  // Solved ones do not come back: the next nearest.
  await expect(card(page)).toContainText(`rated ${OPENING[1]![3]}`);
  expect(engine).toEqual([]);
  expect(outside).toEqual([]);
});

test('study public - wrong, Try again, Hint and Answer each do their job; the piece goes back to where it was played from', async ({
  page,
}) => {
  await open(page);
  await playOn(page, 'e5', 'c3');
  // The second move, wrong.
  await play(page, 'a7', 'a6');
  await expect(card(page)).toHaveAttribute('data-stage', 'wrong');
  await expect(card(page)).toContainText("a6 isn't the move");
  await expect(card(page)).toContainText('Look again: one move here is much stronger.');
  // No engine has looked at it: no badge, on the card or the board.
  await expect(boardBadges(page)).toHaveCount(0);
  await expect(toolbarButtons(page)).toHaveText(['Hint', 'Answer', 'Try again']);
  await expect
    .poll(async () => (await results(page))['public:opening:LGPDw']?.result)
    .toBe('failed');

  await button(page, 'Try again').click();
  await expect(card(page)).toHaveAttribute('data-stage', 'find');
  await expect.poll(() => pieceOn(page, 'a7')).toBe('black pawn');
  // Not back at the start: the first move still stands.
  await expect.poll(() => pieceOn(page, 'c3')).toBe('white pawn');

  await button(page, 'Hint').click();
  await expect.poll(() => marked(page, 'selected')).toEqual(['d8']);
  // From a wrong move, Hint goes back to the position first.
  await tap(page, 'd8');
  await play(page, 'a7', 'a6');
  await expect(card(page)).toHaveAttribute('data-stage', 'wrong');
  await button(page, 'Hint').click();
  await expect(card(page)).toHaveAttribute('data-stage', 'find');
  await expect.poll(() => marked(page, 'selected')).toEqual(['d8']);

  await button(page, 'Show answer').click();
  await expect(card(page)).toHaveAttribute('data-stage', 'shown');
  await expect(card(page)).toContainText('The answer: Qd1#');
  await expect.poll(() => pieceOn(page, 'd1')).toBe('black queen');
  await expect(toolbarButtons(page)).toHaveText(['Try again', 'Next puzzle']);
  // Played out after the answer, the result stays "shown" for this visit.
  await button(page, 'Try again').click();
  await expect(card(page)).toHaveAttribute('data-stage', 'find');
  // The hint asked for before the answer does not come back by itself: the piece would be picked
  // up already, and the reader's tap on it would put it down.
  await page.waitForTimeout(300);
  expect(await marked(page, 'selected')).toEqual([]);
  await play(page, 'd8', 'd1');
  await expect(card(page)).toHaveAttribute('data-stage', 'solved');
  // True words: the answer was seen, and the count does not move.
  await expect(card(page)).not.toContainText('You found every move.');
  const kept = (await results(page))['public:opening:LGPDw'];
  expect(kept).toMatchObject({ result: 'shown', hint: true });
  await expect(progressRow(page)).toContainText('0 solved');
});

test('study public - a hint is for the position it was asked in, not for the next one', async ({
  page,
}) => {
  await open(page);
  await button(page, 'Hint').click();
  await expect.poll(() => marked(page, 'selected')).toEqual(['e5']);
  await tap(page, 'c3');
  await expect(card(page)).toContainText('Bxc3+ is right');
  await expect(card(page)).toHaveAttribute('data-stage', 'find');
  await page.waitForTimeout(300);
  expect(await marked(page, 'selected')).toEqual([]);
});

test('study public - Skip and Next go on to the next nearest; Back leaves for Study', async ({
  page,
}) => {
  await open(page);
  await button(page, 'Skip').click();
  await expect(card(page)).toContainText(`rated ${OPENING[1]![3]}`);
  expect(await results(page)).toEqual({});
  // akOuV, by Black: 8... Qh4+ first. A wrong move, the answer, then Next.
  await expect(card(page)).toContainText('Find the best move for Black');
  await play(page, 'a7', 'a6');
  await button(page, 'Show answer').click();
  await mainTool(page).click();
  await expect(card(page)).toContainText('Find the best move');
  await expect(card(page)).toHaveAttribute('data-stage', 'find');
  await expect(page).toHaveURL(/\/study\/practice\/opening$/);
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page).toHaveURL(/\/study$/);
});

test('study public - with the keyboard: h, s, n, Escape, ? and a typed move; focus is not lost', async ({
  page,
}) => {
  await open(page);
  await page.keyboard.press('h');
  await expect.poll(() => marked(page, 'selected')).toEqual(['e5']);
  await page.keyboard.press('?');
  const sheet = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(sheet).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();

  // A wrong move typed, Escape back, then the right one.
  await field(page).focus();
  await page.keyboard.type('a6');
  await page.keyboard.press('Enter');
  await expect(card(page)).toHaveAttribute('data-stage', 'wrong');
  await page.keyboard.press('Escape');
  await expect(card(page)).toHaveAttribute('data-stage', 'find');
  await page.keyboard.type('Bxc3+');
  await page.keyboard.press('Enter');
  await expect(card(page)).toContainText('Bxc3+ is right');
  // The reply, which only the board shows, is spoken.
  await expect(page.getByText('The reply is bxc3.')).toHaveCount(1);
  await expect(field(page)).toBeFocused();
  await page.keyboard.type('d8d1');
  await page.keyboard.press('Enter');
  await expect(card(page)).toHaveAttribute('data-stage', 'solved');
  await page.keyboard.press('n');
  await expect(card(page)).toContainText(`rated ${OPENING[1]![3]}`);
  // The field that had focus went with its puzzle: focus is on the heading, as on a new screen.
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  // The second and the third are rated the same; the reader plays Black in one, White in the other.
  await expect(card(page)).toContainText('Find the best move for Black');
  await page.keyboard.press('s');
  await expect(card(page)).toContainText('Find the best move for White');
  await expect(card(page)).toHaveAttribute('data-stage', 'find');
  await expect(progressRow(page)).toContainText('1 solved');
});

test('study public - castling and a promotion are played on the board, and must be the exact move', async ({
  page,
}) => {
  // wXapV: 10. O-O-O+ Kc8 11. Nxe4.
  await onlyLeft(page, 'opening', 'wXapV');
  await open(page);
  await playOn(page, 'e1', 'c1');
  await expect(card(page)).toContainText('O-O-O+ is right');
  await play(page, 'c3', 'e4');
  await expect(card(page)).toHaveAttribute('data-stage', 'solved');

  // qeTTq: 41... Re2+ 42. Kxe2 c1=Q. A knight there is another move, and wrong.
  await onlyLeft(page, 'endgame', 'qeTTq');
  await open(page, 'endgame');
  await playOn(page, 'd2', 'e2');
  await play(page, 'c2', 'c1');
  await page.getByRole('button', { name: 'Knight' }).click();
  await expect(card(page)).toHaveAttribute('data-stage', 'wrong');
  await button(page, 'Try again').click();
  await play(page, 'c2', 'c1');
  await page.getByRole('button', { name: 'Queen' }).click();
  await expect(card(page)).toHaveAttribute('data-stage', 'solved');
});

test('study public - the topic in the address decides; an unknown one goes to Study', async ({
  page,
}) => {
  await open(page);
  await page.goto('/study/practice/endgame');
  await expect(page.getByRole('heading', { level: 1, name: 'Endgame' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: 'Opening' })).toBeVisible();
  await expect(card(page)).toContainText('rated 1200');
  await page.goto('/study/practice/nothing');
  await expect(page).toHaveURL(/\/study$/);
});

test('study public - Enter on a button keeps focus in the buttons', async ({ page }) => {
  await open(page);
  await play(page, 'a7', 'a6');
  await button(page, 'Try again').focus();
  await page.keyboard.press('Enter');
  await expect(button(page, 'Hint')).toBeFocused();
});

test('study public - every puzzle of a topic solved: says so, and back to Study', async ({
  page,
}) => {
  await onlyLeft(page, 'opening', FIRST[0]);
  await open(page);
  await playOn(page, 'e5', 'c3');
  await play(page, 'd8', 'd1');
  await expect(progressRow(page)).toContainText('1500 solved');
  await mainTool(page).click();
  await expect(page.getByText('Every puzzle solved')).toBeVisible();
  // The same on opening it again.
  await page.reload();
  await expect(page.getByText('Every puzzle solved')).toBeVisible();
  await page.getByRole('button', { name: 'Back to Study' }).click();
  await expect(page).toHaveURL(/\/study$/);
});

test('study public - a topic that does not exist opens Study', async ({ page }) => {
  await page.goto('/study/practice/checkers');
  await expect(page).toHaveURL(/\/study$/);
});

// ---- where the puzzle sits ----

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

    test('study public - fits the screen, every word whole', async ({ page }) => {
      // The longest topic name, and the most solved there can be while one is left.
      await open(page, 'middlegame');
      await usePhoneFont(page);
      await expect(progressRow(page).locator('p > span').first()).toHaveText(
        width < 360 ? 'not from your games' : 'Middlegame · not from your games',
        { useInnerText: true, ignoreCase: true },
      );
      await page
        .locator('[data-progress] p > span:last-child')
        .evaluate((el) => (el.textContent = '1499 solved'));
      const cut = await page
        .locator('[data-progress] p > span, [data-stage] p, nav[aria-label="Puzzle actions"] span')
        .evaluateAll((els) =>
          els
            .filter(
              (el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1,
            )
            .filter((el) => getComputedStyle(el).overflow !== 'visible')
            .map((el) => el.textContent),
        );
      expect(cut).toEqual([]);
      const box = await page.evaluate(() => {
        const nav = document.querySelector('nav[aria-label="Puzzle actions"]')!;
        const row = document.querySelector('[data-progress]')!;
        const board = document.querySelector('cg-container')!;
        return {
          scroll: document.scrollingElement!.scrollHeight - window.innerHeight,
          bar: nav.getBoundingClientRect().bottom,
          barTop: nav.getBoundingClientRect().top,
          rowTop: row.getBoundingClientRect().top,
          rowBottom: row.getBoundingClientRect().bottom,
          boardBottom: board.getBoundingClientRect().bottom,
        };
      });
      expect(box.scroll).toBeLessThanOrEqual(0);
      expect(box.bar).toBeLessThanOrEqual(height);
      expect(box.rowTop).toBeGreaterThanOrEqual(box.boardBottom - 0.5);
      if (width < 1024) expect(box.rowBottom).toBeLessThanOrEqual(box.barTop + 0.5);
    });
  });
}

// ---- the group on the hub ----

/** The puzzle files the page fetches (on the dev server their addresses are modules too). */
function puzzleFiles(page: Page): string[] {
  const files: string[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (request.resourceType() === 'fetch' && /publicPuzzles\/.*\.json/.test(pathname)) {
      files.push(pathname.replace(/.*\//, ''));
    }
  });
  return files;
}
const keep = (page: Page, all: Record<string, 'solved' | 'failed'>) =>
  page.evaluate(async (went) => {
    const MODULE_PATH = '/src/data/local.ts';
    const { local } = (await import(MODULE_PATH)) as Local;
    for (const [id, result] of Object.entries(went)) {
      await local.setStudyResult(id, { result, at: 1, tries: 1 });
    }
  }, all);

test('study public - the hub: the group under Topics, the reader’s own puzzles as before, nothing downloaded', async ({
  page,
}) => {
  const files = puzzleFiles(page);
  await seed(page, '/study', ALL);
  const group = publicGroup(page);
  await expect(group.getByRole('link')).toHaveCount(4);
  for (const name of ['Opening', 'Middlegame', 'Endgame', 'Tactics']) {
    const row = group.getByRole('link', { name: `${name} 1500 puzzles left` });
    await expect(row).toHaveAttribute('href', `/study/practice/${name.toLowerCase()}`);
  }
  await expect(group).toContainText(
    'Puzzles from Lichess, near your rating. Downloaded once, then they work offline.',
  );
  const box = async (at: ReturnType<typeof topics>) => (await at.boundingBox())!;
  const own = await box(topics(page));
  expect((await box(group)).y).toBeGreaterThanOrEqual(own.y + own.height);
  // The reader's own: as without the group.
  const main = menuFree(page);
  await expect(main.getByRole('link', { name: /^Start/ })).toHaveAttribute(
    'href',
    '/study/lichess%3Af6WkG3uO%2315',
  );
  await expect(topics(page).getByRole('link', { name: 'Opening 3 puzzles left' })).toBeVisible();
  await expect(main.getByText('5 puzzles from 3 analyzed games')).toBeVisible();
  expect(files).toEqual([]);
});

test('study public - opening a topic downloads its file only, and once', async ({ page }) => {
  const files = puzzleFiles(page);
  await seed(page, '/study', ALL);
  await publicGroup(page)
    .getByRole('link', { name: /^Endgame/ })
    .click();
  await expect(page).toHaveURL(/\/study\/practice\/endgame$/);
  await expect(card(page)).toContainText('Not from your games');
  await expect(page.getByRole('heading', { level: 1, name: 'Endgame' })).toBeFocused();
  await page.getByRole('button', { name: 'Back' }).click();
  await publicGroup(page)
    .getByRole('link', { name: /^Endgame/ })
    .click();
  await card(page).waitFor();
  await page.reload();
  await card(page).waitFor();
  expect(files).toEqual(['endgame.json']);
});

test('study public - solved ones are counted on the hub, and only there', async ({ page }) => {
  await seed(page, '/study', ALL);
  await keep(page, { 'public:tactics:a': 'solved', 'public:tactics:b': 'failed' });
  await page.reload();
  await expect(
    publicGroup(page).getByRole('link', { name: 'Tactics 1499 puzzles left' }),
  ).toBeVisible();
  await expect(topics(page).getByText('None yet')).toHaveCount(2);
  await expect(menuFree(page).getByText('5 puzzles from 3 analyzed games')).toBeVisible();
});

test('study public - 20 puzzles of their own and none of these tried: no group; once one is tried it stays', async ({
  page,
}) => {
  await seed(page, '/study', ALL);
  await expect(publicGroup(page)).toBeVisible();
  // The index (R4) with fifteen more puzzles, copies of one of them: 20 in all.
  const own = await page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open('chessbyme');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('kv', 'readwrite');
          const store = tx.objectStore('kv');
          let count = 0;
          const read = store.get('study:index');
          read.onsuccess = () => {
            const index = read.result as {
              entries: Record<string, { puzzles: { id: string }[] }>;
            };
            const { puzzles } = index.entries['lichess:f6WkG3uO']!;
            const one = puzzles[0]!;
            for (let i = 0; i < 15; i += 1) puzzles.push({ ...one, id: `${one.id}-${i}` });
            for (const entry of Object.values(index.entries)) count += entry.puzzles.length;
            store.put(index, 'study:index');
          };
          tx.oncomplete = () => {
            open.result.close();
            resolve(count);
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
  expect(own).toBe(20);
  await page.reload();
  await expect(menuFree(page).getByText('20 puzzles from 3 analyzed games')).toBeVisible();
  await expect(publicGroup(page)).toHaveCount(0);
  await keep(page, { 'public:opening:a': 'failed' });
  await page.reload();
  await expect(publicGroup(page)).toBeVisible();
  await expect(publicGroup(page).getByRole('link')).toHaveCount(4);
});

for (const [name, message, arrange] of [
  ['no games', 'Analyze a game first', (page: Page) => seed(page, '/study', '')],
  [
    'no account',
    'Analyze a game first',
    async (page: Page) => {
      await page.goto('/study');
    },
  ],
  [
    'analyses of older rules',
    'Your analyses need updating',
    async (page: Page) => {
      await seed(page, '/', 'f6WkG3uO');
      await changeSavedAnalysis(page, 'lichess:f6WkG3uO', 'older-rules');
      await page.goto('/study');
    },
  ],
  ['no clear mistakes', 'No clear mistakes yet', (page: Page) => seed(page, '/study', 'LAGvRNey')],
  [
    'every puzzle solved',
    'Every puzzle solved',
    async (page: Page) => {
      await seed(page, '/study', 'f6WkG3uO');
      await keep(page, { 'lichess:f6WkG3uO#15': 'solved', 'lichess:f6WkG3uO#33': 'solved' });
      await page.reload();
    },
  ],
] as const) {
  test(`study public - the hub with ${name}: the message and its button first, then the group`, async ({
    page,
  }) => {
    await arrange(page);
    await expect(menuFree(page).getByText(message, { exact: true })).toBeVisible();
    const button = (await page.getByRole('link', { name: 'Go to Games' }).boundingBox())!;
    await expect(publicGroup(page).getByRole('link')).toHaveCount(4);
    expect((await publicGroup(page).boundingBox())!.y).toBeGreaterThan(button.y + button.height);
  });
}

test('study public - storage that cannot be read: only the error, no group', async ({ page }) => {
  await seed(page, '/', ALL);
  await page.addInitScript(() => {
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function (this: IDBObjectStore, key: IDBValidKey) {
      if (this.name === 'analyses') throw new Error('test: cannot read');
      return get.call(this, key);
    };
  });
  await page.goto('/study');
  await expect(page.getByRole('alert')).toContainText("Your puzzles couldn't be read");
  await expect(publicGroup(page)).toHaveCount(0);
});

// ---- getting the file ----

test('study public - never downloaded and no connection: says so; Try again opens it once back', async ({
  page,
}) => {
  await page.goto('/study');
  let online = false;
  await page.route(/endgame\.json/, (route) =>
    online || route.request().resourceType() !== 'fetch' ? route.continue() : route.abort(),
  );
  await publicGroup(page)
    .getByRole('link', { name: /^Endgame/ })
    .click();
  const message = page.getByRole('alert');
  await expect(message).toContainText("Couldn't get these puzzles");
  await expect(message).toContainText(
    'Connect to the internet once, and they stay on this device.',
  );
  // Still none: the message again, not an endless placeholder.
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(message).toContainText("Couldn't get these puzzles");
  await expect(page.getByRole('button', { name: 'Back' })).toBeVisible();
  online = true;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(card(page)).toContainText('Not from your games');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
});

test('study public - a damaged copy is fetched again; a full device plays from memory', async ({
  page,
}) => {
  const files = puzzleFiles(page);
  await open(page, 'endgame');
  await page.evaluate(async () => {
    const MODULE_PATH = '/src/data/local.ts';
    const { local } = (await import(MODULE_PATH)) as Local;
    await local.setPublicPuzzles('endgame', { version: 1, topic: 'endgame', puzzles: [['x']] });
  });
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (
      this: IDBObjectStore,
      value: unknown,
      key?: IDBValidKey,
    ) {
      if (String(key).startsWith('public:')) throw new DOMException('full', 'QuotaExceededError');
      return put.call(this, value, key);
    };
  });
  await page.reload();
  await expect(card(page)).toContainText('Not from your games');
  expect(files).toEqual(['endgame.json', 'endgame.json']);
});
