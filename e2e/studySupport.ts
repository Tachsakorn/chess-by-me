import { type Page } from '@playwright/test';
import { seed } from './support';

/** Shared by the study-*.spec.ts files (split from study.spec.ts, test-speed round 2026-12-08). */
/**
 * Study (R2). The results of the puzzles are kept in the device storage of src/data/local.ts, in
 * a real browser's IndexedDB (Node has none); the page imports the module through the dev server.
 */

export type Local = typeof import('../src/data/local');

export const ALL = 'LAGvRNey,HKl8S22m,f6WkG3uO';
export const menuFree = (page: Page) => page.getByRole('main');
/** The hub's list of the reader's own topics, and under it the public puzzles (R5). */
const hubGroup = (page: Page, title: string) =>
  menuFree(page)
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: title, exact: true }) });
export const topics = (page: Page) => hubGroup(page, 'Topics');
export const publicGroup = (page: Page) => hubGroup(page, 'Not from your games');

/**
 * Changes a saved analysis straight in the store (the app's own writer refuses one that breaks
 * the contract): `no-moves` drops its move reviews, `older-rules` marks it as made under the
 * labelling rules before the current ones.
 */
export async function changeSavedAnalysis(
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

// ---- the puzzle screen (Task 9), with the real engine ----

/** 15. in f6WkG3uO (blitz, White): the game went 15. Bh4; the engine's move was 15. Bxf6. */
export const PUZZLE = '/study/lichess%3Af6WkG3uO%2315';
export const ENGINE = 60_000;
export const card = (page: Page) => page.locator('[data-stage]');
/** Opens the puzzle and waits for it: its placeholders (a header too) show while it is read. */
export async function openPuzzle(page: Page): Promise<void> {
  await seed(page, PUZZLE, ALL);
  await card(page).waitFor();
}

/** The middle of a square on the screen, whichever way round the board is (as try.spec.ts). */
export async function tap(page: Page, square: string): Promise<void> {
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
export async function play(page: Page, from: string, to: string): Promise<void> {
  await tap(page, from);
  await tap(page, to);
}
export const results = (page: Page) =>
  page.evaluate(async () => {
    const MODULE_PATH = '/src/data/local.ts';
    const { local } = (await import(MODULE_PATH)) as Local;
    return local.getStudyResults();
  });

/** The brushes of the arrows on the board, as chessground keys them (as analysis-board.spec.ts). */
export const arrowBrushes = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('svg.cg-shapes-below line')].map((line) => {
      let hash = '';
      for (let at: Element | null = line; at && !hash; at = at.parentElement) {
        hash = at.getAttribute('cgHash') ?? '';
      }
      return ['best', 'threat'].find((brush) => hash.includes(brush)) ?? '';
    }),
  );

/**
 * How the one arrow on the board is drawn: its colour and width, its head, the see-through of its
 * layer, whether that layer is under the pieces, and how many shapes are over the pieces.
 */
export const arrowLook = (page: Page) =>
  page.evaluate(() => {
    const line = document.querySelector('svg.cg-shapes-below line')!;
    const layer = line.closest('svg')!;
    const head = layer.querySelector(`${line.getAttribute('marker-end')!.slice(4, -1)} path`)!;
    const piece = document.querySelector('cg-board piece')!;
    return {
      colour: line.getAttribute('stroke'),
      head: head.getAttribute('fill') === line.getAttribute('stroke') && head.getAttribute('d'),
      width: line.getAttribute('stroke-width'),
      opacity: line.getAttribute('opacity'),
      layer: getComputedStyle(layer).opacity,
      under: Number(getComputedStyle(layer).zIndex) < Number(getComputedStyle(piece).zIndex),
      above: document.querySelectorAll('svg.cg-shapes line, svg.cg-shapes circle').length,
    };
  });

/** The piece standing on a square ("white bishop"), read from where it is drawn; '' if none. */
export const pieceOn = (page: Page, square: string) =>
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
export const boardBadges = (page: Page) => page.locator('[class*="tone-"]');
export const replayButton = (page: Page) =>
  page.getByRole('button', { name: 'Show the move you played, Bh4' });
export const toolbar = (page: Page) => page.getByRole('navigation', { name: 'Puzzle actions' });
export const toolbarButtons = (page: Page) => toolbar(page).getByRole('button');
export const progressRow = (page: Page) => page.locator('[data-progress]');
/** The one accent-filled button of the moment, if any. */
export const mainTool = (page: Page) => toolbar(page).locator('[data-primary]');

/** The squares chessground marks with a class ("selected", "move-dest"), read from where they are. */
export const marked = (page: Page, kind: string) =>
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

/** The id of the puzzle on the screen, from its address. */
export const shownId = (page: Page) =>
  decodeURIComponent(new URL(page.url()).pathname.replace('/study/', ''));

/** Holds the device storage closed (its open never answers) until `release` is called. */
export const holdStorage = (page: Page) =>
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

export const boardBox = (page: Page, selector: string) =>
  page.locator(selector).evaluate((el) => {
    const box = el.getBoundingClientRect();
    return { x: box.x, y: box.y, width: box.width, height: box.height };
  });

/** The review's move bar: where its buttons end (above its safe-area padding), and its height. */
export const reviewBar = (page: Page) =>
  page.locator('nav[aria-label="Step through the game"]').evaluate((nav) => {
    const box = nav.getBoundingClientRect();
    return {
      foot: box.bottom - parseFloat(getComputedStyle(nav).paddingBottom),
      height: box.height,
    };
  });
