import { expect, test, type Page } from '@playwright/test';
import { seed } from './support';

/**
 * The landing page (/welcome, owner 2026-12-19): a top bar, the promise and the way in, three
 * feature lines, and the board alone: it plays Morphy's Opera Game with the app's own badge on every
 * move (Book moves included) and nothing else on it (no card, owner 2026-12-20); after the mate it
 * fades out and back in to the start. No pause button. One screen on a wide screen; on a phone it
 * scrolls.
 */

const WIDE = { width: 1280, height: 820 };

/** A first visit: no account in the app's storage, then `go`. */
async function noAccount(page: Page, go = '/'): Promise<void> {
  // The page must not load the engine: any request for it fails the test that made it.
  await page.route('**/engines/**', (route) => {
    throw new Error(`the landing page asked for the engine: ${route.request().url()}`);
  });
  await page.goto(`/dev/seed/?none=1&go=${encodeURIComponent(go)}`);
  await page.waitForURL((url) => !url.pathname.startsWith('/dev/'));
  await page.locator('h1').first().waitFor();
}

/** Lets the arrival animations finish, so things are measured where they land. */
async function settled(page: Page): Promise<void> {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => {})),
    ),
  );
}

/**
 * Steps a fake clock move by move up to `target` (the board sets its next timer only after it has
 * drawn a move, so one long jump would not chain). One move every 1.2 s, 1.9 s after a Brilliant
 * one (10. Nxb5 and 13. Rxd7, the 19th and 25th).
 */
async function playTo(page: Page, target: number): Promise<void> {
  for (let ply = await plyOf(page); ply < target; ply += 1) {
    await expect(board(page)).toHaveAttribute('data-ply', String(ply));
    await page.clock.runFor(ply === 19 || ply === 25 ? 1900 : 1200);
  }
  await expect(board(page)).toHaveAttribute('data-ply', String(target));
}

const startButton = (page: Page) => page.getByRole('link', { name: 'Review my games' });
const board = (page: Page) => page.locator('[data-ply]');
const plyOf = async (page: Page) => Number(await board(page).getAttribute('data-ply'));
/** The quality badge: the one mark on the board placed by both column and row. */
const badge = (page: Page) => board(page).locator('span[style*="--col"][style*="--row"]');
/** The board's opacity where its fade ends (the fake clock holds CSS transitions, so the
 *  transition is set aside to read it). */
const fadeTarget = (page: Page) =>
  board(page).evaluate((el: HTMLElement) => {
    el.style.transition = 'none';
    const opacity = getComputedStyle(el).opacity;
    el.style.transition = '';
    return opacity;
  });
/** Anything the review's card was (owner, 2026-12-20: only badges on this board). */
const card = (page: Page) => page.locator('[data-card], [data-tone]');

test('welcome - a first visit to / without an account lands on the landing page', async ({
  page,
}) => {
  await noAccount(page, '/');
  await expect(page).toHaveURL(/\/welcome$/);
  // The promise is the large title; the name is in the top bar.
  await expect(
    page.getByRole('heading', { level: 1, name: 'See where every game was won and lost.' }),
  ).toBeVisible();
  await expect(page.getByRole('banner')).toContainText('Chess by me');
  await expect(page.locator('.btn-primary')).toHaveCount(1);
  const features = page.getByRole('list', { name: 'What the review gives you' });
  await expect(features.getByRole('listitem')).toHaveText([
    /^Every move marked/,
    /^Accuracy and turning points/,
    /^Private/,
  ]);
  await expect(page.getByRole('contentinfo')).toHaveText(
    'No account needed · Your games stay on your device',
  );
});

test('welcome - with an account, / stays on Home', async ({ page }) => {
  await seed(page, '/');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
});

test('welcome - "Review my games" and "Open the app" open Connect', async ({ page }) => {
  await page.route(/lichess\.org|chess\.com/, (route) => route.abort());
  for (const name of ['Review my games', 'Open the app']) {
    await noAccount(page, '/welcome');
    await page.getByRole('link', { name }).click();
    await expect(page).toHaveURL(/\/connect$/);
    await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
  }
});

test('welcome - "Paste a PGN instead" opens Board with the review field ready', async ({
  page,
}) => {
  await noAccount(page, '/welcome');
  await page.getByRole('link', { name: 'Paste a PGN instead' }).click();
  await expect(page).toHaveURL(/\/search$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Board' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Game link or PGN' })).toBeFocused();
});

test('welcome - only the board: named for screen readers, no strips, no caption', async ({
  page,
}) => {
  await noAccount(page, '/welcome');
  await expect(
    page.getByRole('img', {
      name: 'Animated board: the Opera Game, Paul Morphy against Duke Karl of Brunswick and Count Isouard, Paris 1858',
    }),
  ).toBeVisible();
  await expect(page.locator('[data-strip]')).toHaveCount(0);
  await expect(page.locator('figcaption')).toHaveCount(0);
  // No coordinates on this board, and its moves are not read out.
  await expect(board(page).getByText('a', { exact: true })).toBeHidden();
  await expect(board(page).locator('[aria-live]')).toHaveCount(0);
});

test('welcome - one badge at a time on the square the move landed on, Book moves included, and no card', async ({
  page,
}) => {
  await page.setViewportSize(WIDE);
  await page.clock.install();
  await noAccount(page, '/welcome');
  await expect(badge(page)).toHaveCount(0);
  // 1. e4 (Book) on e4, 1... e5 (Book) on e5, 3... Bg4 (Inaccuracy) on g4, 15... Nxd7 (Blunder)
  // on d7, 16. Qb8+ (Brilliant) on b8, 17. Rd8# (Best) on d8.
  for (const [ply, col, row] of [
    [1, 4, 4],
    [2, 4, 3],
    [6, 6, 4],
    [30, 3, 1],
    [31, 1, 0],
    [33, 3, 0],
  ] as const) {
    await playTo(page, ply);
    await expect(badge(page), `move ${ply}`).toHaveCount(1);
    await expect(badge(page), `move ${ply}`).toHaveAttribute(
      'style',
      new RegExp(`--col: ${col};.*--row: ${row}`),
    );
    await expect(card(page), `move ${ply}`).toHaveCount(0);
  }
  // Decorative: the badges sit in a layer hidden from screen readers.
  expect(await badge(page).evaluate((el) => el.closest('[aria-hidden="true"]') !== null)).toBe(
    true,
  );
});

test("welcome - 16. Qb8+ shows Brilliant's badge on b8 and nothing else", async ({ page }) => {
  await page.clock.install();
  await noAccount(page, '/welcome');
  await playTo(page, 31);
  // The badge on b8 is Brilliant's four-point sparkle (BoardBadge's own drawing).
  await expect(badge(page)).toHaveAttribute('style', /--col: 1;.*--row: 0/);
  await expect(badge(page).locator('path[d^="M50 20 Q55"]')).toHaveCount(1);
  await expect(card(page)).toHaveCount(0);
  await expect(page.getByText('Accuracy White')).toHaveCount(0);
});

test('welcome - the mate holds about 8 s, then the board fades out, goes home unseen and fades in', async ({
  page,
}) => {
  await page.clock.install();
  await noAccount(page, '/welcome');
  await playTo(page, 33);
  await page.clock.runFor(7_800);
  await expect(board(page)).toHaveAttribute('data-ply', '33');
  await expect(board(page)).not.toHaveAttribute('data-fading');
  // 8 s: the board starts to fade out, still on the mate.
  await page.clock.runFor(400);
  await expect(board(page)).toHaveAttribute('data-fading', '');
  await expect(board(page)).toHaveAttribute('data-ply', '33');
  // Faded out: the pieces go home while the board is unseen (no slide back across it).
  await page.clock.runFor(450);
  await expect(board(page)).toHaveAttribute('data-ply', '0');
  await expect(board(page)).toHaveAttribute('data-fading', '');
  expect(await fadeTarget(page)).toBe('0');
  // Then it fades in at the start, and the game plays again.
  await page.clock.runFor(250);
  await expect(board(page)).not.toHaveAttribute('data-fading');
  expect(await fadeTarget(page)).toBe('1');
  await playTo(page, 1);
});

test('welcome - the board plays on its own, with no pause button and no faded edge', async ({
  page,
}) => {
  await noAccount(page, '/welcome');
  await expect.poll(() => plyOf(page), { timeout: 10_000 }).toBeGreaterThanOrEqual(2);
  // No pause button (owner, 2026-12-19, an approved exception to WCAG 2.2.2) and nothing faded.
  await expect(board(page).getByRole('button')).toHaveCount(0);
  const mask = await page.evaluate(
    () => getComputedStyle(document.querySelector('[data-ply] [role="img"] > div')!).maskImage,
  );
  expect(mask).toBe('none');
});

test('welcome - the board waits while the tab is hidden', async ({ page }) => {
  await noAccount(page, '/welcome');
  await expect.poll(() => plyOf(page), { timeout: 10_000 }).toBeGreaterThanOrEqual(1);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(board(page)).not.toHaveAttribute('data-running');
  const stopped = await plyOf(page);
  await page.waitForTimeout(2600);
  expect(await plyOf(page)).toBe(stopped);
});

for (const size of [
  WIDE,
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 1024, height: 768 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
]) {
  test(`welcome - one screen at ${size.width}x${size.height}: two columns, the words and the board centred together`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await noAccount(page, '/welcome');
    await settled(page);
    await expect(page.getByRole('navigation')).toHaveCount(0);
    const m = await page.evaluate(() => {
      const rect = (q: string) => document.querySelector(q)!.getBoundingClientRect();
      return {
        scrollHeight: document.documentElement.scrollHeight,
        scrollWidth: document.documentElement.scrollWidth,
        board: rect('[data-ply]'),
        top: rect('h1').top,
        bottom: rect('main ul').bottom,
        button: rect('.btn-primary'),
        footer: rect('footer'),
      };
    });
    expect(m.scrollHeight).toBeLessThanOrEqual(size.height);
    expect(m.scrollWidth).toBeLessThanOrEqual(size.width);
    // The landing board's own size, from the screen's height: 62% of it between 480 and 720
    // (whole squares), never wider than its column.
    const fromHeight = Math.min(Math.max(480, size.height * 0.62), 720);
    expect(m.board.width).toBeLessThanOrEqual(fromHeight);
    expect(m.board.width).toBeGreaterThanOrEqual(Math.min(fromHeight - 8, 440));
    expect(m.board.height).toBeLessThanOrEqual(size.height * 0.7);
    // The words left of the board block, as one group centred against it (within 24px).
    expect(m.button.right).toBeLessThan(m.board.left);
    const groupMiddle = (m.top + m.bottom) / 2;
    const boardMiddle = (m.board.top + m.board.bottom) / 2;
    expect(Math.abs(groupMiddle - boardMiddle)).toBeLessThanOrEqual(4);
    // The foot line is on the screen.
    expect(m.footer.bottom).toBeLessThanOrEqual(size.height);
  });
}

test('welcome - phone: the way in, then the board, then the features; no card', async ({
  page,
}) => {
  await noAccount(page, '/welcome');
  await settled(page);
  const m = await page.evaluate(() => {
    const rect = (q: string) => document.querySelector(q)!.getBoundingClientRect();
    return {
      scrollWidth: document.documentElement.scrollWidth,
      button: rect('.btn-primary'),
      board: rect('[data-ply]'),
      features: rect('main ul'),
    };
  });
  expect(m.scrollWidth).toBeLessThanOrEqual(390);
  expect(m.button.bottom).toBeLessThan(m.board.top);
  expect(m.board.bottom).toBeLessThan(m.features.top);
  await expect(card(page)).toHaveCount(0);
});

test('welcome - at 320x568 nothing runs off the side and the button is on the first screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await noAccount(page, '/welcome');
  await settled(page);
  const box = (await startButton(page).boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(568);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('welcome - light and dark change only the colours', async ({ page }) => {
  const look = async () => {
    await noAccount(page, '/welcome');
    return page.evaluate(() => {
      const button = document.querySelector('.btn-primary')!;
      return {
        ground: getComputedStyle(document.body).backgroundColor,
        button: getComputedStyle(button).backgroundColor,
        buttonHeight: button.getBoundingClientRect().height,
        board: document.querySelector('[data-ply]')!.getBoundingClientRect().width,
      };
    });
  };
  await page.emulateMedia({ colorScheme: 'light' });
  const light = await look();
  await page.addInitScript(() => localStorage.setItem('cbm.theme', 'dark'));
  const dark = await look();
  expect(light.ground).toBe('rgb(242, 242, 247)');
  expect(dark.ground).toBe('rgb(11, 11, 13)');
  expect(dark.button).toBe(light.button);
  expect(dark.buttonHeight).toBe(light.buttonHeight);
  expect(dark.board).toBe(light.board);
});

test.describe('welcome with reduced motion', () => {
  test.use({ reducedMotion: 'reduce', viewport: WIDE });
  test('nothing moves: the final position, still, with its badge and no card', async ({ page }) => {
    await noAccount(page, '/welcome');
    await expect(board(page)).toHaveAttribute('data-ply', '33');
    await expect(badge(page)).toHaveAttribute('style', /--col: 3;.*--row: 0/);
    await expect(card(page)).toHaveCount(0);
    await expect(board(page).getByRole('button')).toHaveCount(0);
    await page.waitForTimeout(2600);
    await expect(board(page)).toHaveAttribute('data-ply', '33');
    const moving = await page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) =>
          (a.effect as KeyframeEffect)
            .getKeyframes()
            .some((f) => (f.transform && f.transform !== 'none') || f.translate || f.scale),
        )
        .map((a) => (a as CSSAnimation).animationName ?? 'script'),
    );
    expect(moving).toEqual([]);
  });
});
