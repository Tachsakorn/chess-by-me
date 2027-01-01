import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { seed, stepBar } from './support';

/**
 * Mirror mode (1.4, plan M4): the way in from Search and Home, the setup screen with and without
 * an account, and a real game against the bot with the real engine: a move, the bot's reply, a
 * take-back in Practice, resigning.
 */
const REPLY = 30_000;

async function tap(page: Page, from: string, to: string): Promise<void> {
  for (const square of [from, to]) {
    const spot = await page.evaluate((name) => {
      const board = document.querySelector('cg-board')!;
      const box = board.getBoundingClientRect();
      const white = board.closest('.cg-wrap')!.classList.contains('orientation-white');
      const file = 'abcdefgh'.indexOf(name[0]!);
      const rank = Number(name[1]) - 1;
      return {
        x: box.left + (((white ? file : 7 - file) + 0.5) * box.width) / 8,
        y: box.top + (((white ? 7 - rank : rank) + 0.5) * box.height) / 8,
      };
    }, square);
    await page.mouse.click(spot.x, spot.y);
  }
}

/** The clipboard, with Windows line ends read back as they were written. */
const clipboardText = async (page: Page) =>
  (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n');

/** U5: the times are in a sheet opened from the Time control row; a tap picks one and closes it. */
async function pickTime(page: Page, time: string): Promise<void> {
  await page.getByRole('button', { name: /^Time control/ }).click();
  await page.getByRole('radio', { name: new RegExp(`^${time.replace('+', '\\+')} `) }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

const moves = (page: Page) => page.getByRole('list', { name: 'Moves' }).getByRole('listitem');

test('mirror - without an account: Search, a level, a game with a take-back and a resignation', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/search');
  // Since Walnut + Forest (2026-12-01) Board has no Mirror row: the tab bar's Mirror.
  await page.getByRole('link', { name: 'Mirror', exact: true }).click();
  await expect(page).toHaveURL(/\/mirror$/);
  await expect(page.getByRole('heading', { name: 'Mirror' })).toBeVisible();
  // No mirror without an account: a level instead, with the reason under it.
  await expect(page.getByRole('combobox', { name: 'Level' })).toHaveText('1500');
  await expect(page.getByText('Connect an account in Settings')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Time control/ })).toContainText('5+0 Blitz');

  await page.getByRole('radio', { name: 'White' }).click();
  await pickTime(page, '10+0');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page).toHaveURL(/\/mirror\/play$/);
  // A phone (Walnut + Forest, 2026-12-01): "Mirror", the time control and the mode in a chip.
  await expect(page.getByRole('heading', { name: 'Mirror' })).toBeVisible();
  await expect(page.getByText('10+0 · Practice', { exact: true })).toBeVisible();
  await expect(page.getByText('Level 1500')).toBeVisible();
  await expect(page.getByText('Getting the engine ready')).toHaveCount(0, { timeout: REPLY });

  await tap(page, 'e2', 'e4');
  await expect(moves(page)).toHaveCount(2, { timeout: REPLY });
  await expect(moves(page).first()).toHaveText('1.e4');

  await tap(page, 'g1', 'f3');
  await expect(moves(page)).toHaveCount(4, { timeout: REPLY });
  await page.getByRole('button', { name: 'Take back' }).click();
  await expect(moves(page)).toHaveCount(2);

  await page.getByRole('button', { name: 'Resign' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Resign' }).click();
  await expect(page.getByRole('heading', { name: 'You lost' })).toBeVisible();
  await expect(page.getByText('0-1 by resignation')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play again' })).toBeVisible();

  // Plan M5: saved in My Games › Others at once, remembered as a Mirror game, opened in Review.
  await expect(page.getByText('Saved in Games.', { exact: true })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<unknown>((resolve) => {
            const open = indexedDB.open('chessbyme');
            open.onsuccess = () => {
              const get = open.result.transaction('kv').objectStore('kv').get('mirrorGames');
              get.onsuccess = () => resolve(get.result);
            };
          }),
      ),
    )
    .toMatchObject([{ mode: 'practice', level: 1500, userColor: 'white', outcome: 'loss' }]);

  // Share (owner, 2026-11-27): the system share sheet with the PGN as text when there is one...
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data: ShareData) => {
        (window as unknown as { shared: ShareData }).shared = data;
      },
    });
  });
  await page.getByRole('button', { name: 'Share this game' }).click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { shared?: ShareData }).shared?.text))
    .toContain('[Event "Mirror · Practice"]');
  const pgn = await page.evaluate(() => (window as unknown as { shared: ShareData }).shared.text!);
  expect(pgn).toContain('[Black "Level 1500"]');
  expect(pgn).toMatch(/1\. e4 \{\[%clk 0:10:00\]\}/);
  // ...otherwise the clipboard, with a short note.
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
  });
  await page.getByRole('button', { name: 'Share this game' }).click();
  await expect(page.getByText('PGN copied')).toBeVisible();
  expect(await clipboardText(page)).toBe(pgn);

  await page.getByRole('button', { name: 'Review' }).click();
  await expect(page).toHaveURL(/\/review\/pgn/);
  await expect(stepBar(page)).toBeVisible();
  // On the review too, next to Back; still there after a reload (read from storage).
  // The title stays in the middle of the header with the Share button there (BRIEF-UI 1.2).
  const title = await page.getByRole('heading', { name: 'Game Review' }).boundingBox();
  const header = await page
    .locator('header')
    .filter({ has: page.getByRole('heading', { name: 'Game Review' }) })
    .boundingBox();
  expect(Math.abs(title!.x + title!.width / 2 - (header!.x + header!.width / 2))).toBeLessThan(2);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
  });
  await page.reload();
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.getByRole('button', { name: 'Share this game' }).click();
  await expect(page.getByText('PGN copied')).toBeVisible();
  expect(await clipboardText(page)).toBe(pgn);

  await page.goto('/games');
  await expect(page.getByRole('link', { name: /You – Level 1500/ })).toHaveCount(1);
  expect(errors).toEqual([]);
});

// Direction C (2026-12-05): the Play your Mirror card left Home; Mirror is reached from its tab.
test('mirror - with an account: the Mirror tab and the facts of the mirror', async ({ page }) => {
  await seed(page, '/');
  await expect(page.getByRole('link', { name: /Play your Mirror/ })).toHaveCount(0);
  const tab = page.getByRole('navigation', { name: 'Main menu' }).getByRole('link', {
    name: 'Mirror',
  });
  await expect(tab).toBeVisible();
  await tab.click();
  await expect(page).toHaveURL(/\/mirror$/);
  await expect(page.getByText('ni5hu · Lichess')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/Built from \d+ games?$/)).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Level' })).toHaveCount(0);

  // A game that is not a Mirror game has no Share button on its review.
  await page.goto(`/review/${encodeURIComponent('lichess:LAGvRNey')}`);
  await expect(stepBar(page)).toBeVisible();
  await expect(page.getByText('Depth 18')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Share this game' })).toHaveCount(0);
});

test('mirror - the play screen without a game set up goes back to setup', async ({ page }) => {
  await page.goto('/mirror/play');
  await expect(page).toHaveURL(/\/mirror$/);
});

// STATUS round 73: a Mirror opened right after connecting, before the account's first games had
// arrived, was built from 0 games and never built again. It now waits for them.
test('mirror - opened before the first games arrive, it waits for them and counts them', async ({
  page,
}) => {
  const pgn = (
    JSON.parse(
      readFileSync(new URL('../fixtures/lichess-LAGvRNey/game.json', import.meta.url), 'utf8'),
    ) as { pgn: string }
  ).pgn;
  const cors = { 'access-control-allow-origin': '*' };
  let gamesAsked = false;
  // The games are held until the Mirror has been seen waiting for them.
  let release = () => {};
  const arrived = new Promise<void>((resolve) => (release = resolve));
  await page.route('https://lichess.org/api/games/user/**', async (route) => {
    gamesAsked = true;
    await arrived;
    const line = {
      id: 'FirstGame',
      createdAt: Date.now(),
      variant: 'standard',
      rated: true,
      status: 'mate',
      pgn,
    };
    await route
      .fulfill({
        status: 200,
        headers: { ...cors, 'content-type': 'application/x-ndjson' },
        body: `${JSON.stringify(line)}\n`,
      })
      .catch(() => {});
  });
  await page.route('https://lichess.org/api/user/**', (route) =>
    route.fulfill({
      status: 200,
      headers: { ...cors, 'content-type': 'application/json' },
      body: JSON.stringify({
        id: 'ni5hu',
        username: 'ni5hu',
        perfs: { blitz: { rating: 1500, games: 10 } },
      }),
    }),
  );
  await page.goto('/connect');
  await page.getByRole('textbox').first().fill('ni5hu');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/connect'));
  await expect.poll(() => gamesAsked).toBe(true);

  await page.goto('/mirror');
  await expect(page.getByRole('status').filter({ hasText: 'Building your Mirror' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Play/ })).toBeDisabled();
  await expect(page.getByText(/Built from 0 games/)).toHaveCount(0);
  release();
  // The game arrives: the Mirror is built from it, without opening the page again.
  await expect(page.getByText(/Built from 1 game$/)).toBeVisible({
    timeout: 30_000,
  });
});

// Speed round 1.4.1, A5 (owner: the file only): with games left to analyse, the Mirror page gets
// the engine file ready, so a batch does not wait for the download; no engine is started.
test('mirror - Analyse games: the engine file is fetched on the page, no engine started', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const made = { workers: 0 };
    (window as unknown as { made: typeof made }).made = made;
    const Original = Worker;
    window.Worker = class extends Original {
      constructor(...args: ConstructorParameters<typeof Worker>) {
        super(...args);
        // Engines only: the Mirror's own profile worker runs on this page anyway.
        if (String(args[0]).includes('stockfish')) made.workers += 1;
      }
    };
  });
  await seed(page, '/');
  const wasm = page.waitForResponse((response) => response.url().endsWith('.wasm'));
  await page
    .getByRole('navigation', { name: 'Main menu' })
    .getByRole('link', { name: 'Mirror' })
    .click();
  await expect(page.getByRole('button', { name: /^Analyze the 2 left, ~\d+ min$/ })).toBeVisible({
    timeout: 20_000,
  });
  expect((await wasm).ok()).toBe(true);
  expect(
    await page.evaluate(() => (window as unknown as { made: { workers: number } }).made.workers),
  ).toBe(0);
});

// Analyse games (owner, 2026-11-28): the seeded account has 3 games, 1 analysed, so the first
// button over what is left reads "2 left" (owner Q1); the others are disabled. The real engine
// analyses both games through the app's queue, at depth 14 (a choice of Settings): this is about
// the batch, and at 18 the first game alone took over 90 s on a slow computer (2026-12-31).
test('mirror - Analyse games: a button, the progress with time left, then the result', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.addInitScript(() => localStorage.setItem('cbm.depth', '14'));
  await seed(page, '/');
  await page
    .getByRole('navigation', { name: 'Main menu' })
    .getByRole('link', { name: 'Mirror' })
    .click();
  await expect(page.getByText('Rough Mirror · 1 analyzed game')).toBeVisible({
    timeout: 20_000,
  });
  const left = page.getByRole('button', { name: /^Analyze the 2 left, ~\d+ min$/ });
  await expect(left).toContainText('2 left');
  await expect(page.getByRole('button', { name: /^30 games/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: /^100 games/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: /^200 games/ })).toBeDisabled();
  // The pill holds only the count and the time (owner, 2026-11-29); what the Mirror would be after
  // it is the line under the row: 1 + 2 = 3, still rough.
  await expect(left).not.toContainText('Rough');
  await expect(
    page.getByText('Still a rough Mirror with all 3 games analyzed. The next step needs 10.'),
  ).toBeVisible();

  await left.click();
  // While it runs, the same outcome for the running batch.
  await expect(
    page.getByText(
      "You'd have 3 analyzed games: a rough Mirror, it copies how players of your rating slip.",
    ),
  ).toBeVisible();
  const progress = page.getByRole('status').filter({ hasText: /^\d\/2 · ~\d+ min left$/ });
  await expect(progress).toHaveText(/^0\/2 · ~\d+ min left$/);
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
  // Play stays usable meanwhile.
  await expect(page.getByRole('button', { name: 'Play Mirror', exact: true })).toBeEnabled();
  await expect(progress).toHaveText(/^1\/2 · ~\d+ min left$/, { timeout: 90_000 });

  await expect(page.getByText('2 games analyzed')).toBeVisible({ timeout: 90_000 });
  // Finished: where the Mirror now stands.
  await expect(
    page.getByText(
      'You have 3 analyzed games: a rough Mirror, it copies how players of your rating slip.',
    ),
  ).toBeVisible();
  // The Mirror is built again when the batch ends.
  await expect(page.getByText('Rough Mirror · 3 analyzed games')).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText('Every game here is analyzed.')).toBeVisible();
});

test('mirror - Analyse games: Cancel stops the batch and brings the buttons back', async ({
  page,
}) => {
  await seed(page, '/');
  await page
    .getByRole('navigation', { name: 'Main menu' })
    .getByRole('link', { name: 'Mirror' })
    .click();
  await page.getByRole('button', { name: /^Analyze the 2 left/ }).click();
  await expect(page.getByRole('status').filter({ hasText: /^0\/2/ })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('button', { name: /^Analyze the 2 left/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
});

/** A value of the app's `kv` store (null when missing). */
const kvGet = (page: Page, key: string) =>
  page.evaluate(
    (name) =>
      new Promise<unknown>((resolve) => {
        const open = indexedDB.open('chessbyme');
        open.onsuccess = () => {
          const get = open.result.transaction('kv').objectStore('kv').get(name);
          get.onsuccess = () => resolve(get.result ?? null);
        };
      }),
    key,
  );

const kvPut = (page: Page, key: string, value: unknown) =>
  page.evaluate(
    ([name, data]) =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open('chessbyme');
        open.onsuccess = () => {
          const tx = open.result.transaction('kv', 'readwrite');
          tx.objectStore('kv').put(data, name as string);
          tx.oncomplete = () => resolve();
        };
      }),
    [key, value] as const,
  );

const kvDelete = (page: Page, key: string) =>
  page.evaluate(
    (name) =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open('chessbyme');
        open.onsuccess = () => {
          const tx = open.result.transaction('kv', 'readwrite');
          tx.objectStore('kv').delete(name);
          tx.oncomplete = () => resolve();
        };
      }),
    key,
  );

/** One move, the bot's reply, then resigning: a finished game of 2 moves at least (saved). */
async function playAndResign(page: Page): Promise<void> {
  // The board first: "Getting the engine ready" is also absent before the screen is drawn.
  await page.locator('cg-board').waitFor();
  await expect(page.getByText('Getting the engine ready')).toHaveCount(0, { timeout: REPLY });
  await tap(page, 'e2', 'e4');
  await expect(moves(page)).toHaveCount(2, { timeout: REPLY });
  await page.getByRole('button', { name: 'Resign' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Resign' }).click();
  await expect(page.getByRole('heading', { name: 'You lost' })).toBeVisible();
}

// M6 (docs/mirror-m6-plan.md): 9 Serious blitz wins are stored; the 10th Serious blitz game (a
// loss) completes the block at 90%, so the Mirror becomes one step stronger. Older Practice, level
// and rapid losses must not count: counted, they would make the block a weaker one.
test('mirror - M6: a block of 10 Serious games moves the step, kept through a rebuild', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const owner = 'lichess:ni5hu';
  await seed(page, '/mirror');
  await expect(page.getByText('ni5hu · Lichess')).toBeVisible({ timeout: 20_000 });
  const start = Date.now() - 2 * 3_600_000;
  const entry = (i: number, over: Record<string, unknown> = {}) => ({
    gameId: `pgn:seed${i}`,
    mode: 'serious',
    owner,
    level: null,
    userColor: 'white',
    outcome: 'win',
    playedAt: new Date(start + i * 60_000).toISOString(),
    bucket: 'blitz',
    step: 0,
    ...over,
  });
  await kvPut(page, 'mirrorGames', [
    ...Array.from({ length: 10 }, (_, i) => entry(i, { mode: 'practice', outcome: 'loss' })),
    ...Array.from({ length: 10 }, (_, i) =>
      entry(10 + i, { owner: null, level: 1500, outcome: 'loss' }),
    ),
    ...Array.from({ length: 10 }, (_, i) => entry(20 + i, { bucket: 'rapid', outcome: 'loss' })),
    ...Array.from({ length: 9 }, (_, i) => entry(30 + i)),
  ]);

  await page.getByRole('radio', { name: 'White' }).click();
  await pickTime(page, '3+0');
  await page.getByRole('radio', { name: 'Serious' }).click();
  await page.getByRole('button', { name: 'Play Mirror', exact: true }).click();
  await expect(page.getByText('3+0 · Serious', { exact: true })).toBeVisible();
  await playAndResign(page);

  await expect
    .poll(() => kvGet(page, `mirror-adjust:${owner}`), { timeout: 10_000 })
    .toMatchObject({
      enabled: true,
      byBucket: {
        blitz: { step: 1, last: { wins: 9, draws: 0, losses: 1, direction: 'stronger' } },
      },
    });
  const saved = (await kvGet(page, 'mirrorGames')) as Array<Record<string, unknown>>;
  expect(saved.at(-1)).toMatchObject({ mode: 'serious', bucket: 'blitz', step: 0 });

  // Play again: the new game is played at the new step.
  await page.getByRole('button', { name: 'Play again' }).click();
  await playAndResign(page);
  await expect
    .poll(async () => ((await kvGet(page, 'mirrorGames')) as unknown[]).at(-1))
    .toMatchObject({ mode: 'serious', bucket: 'blitz', step: 1, outcome: 'loss' });

  // The Mirror built again from nothing keeps the adjustment.
  await kvDelete(page, `mirror:${owner}`);
  await page.goto('/mirror');
  await expect(page.getByText(/Built from \d+ games?$/)).toBeVisible({
    timeout: 20_000,
  });
  await expect.poll(() => kvGet(page, `mirror:${owner}`)).not.toBeNull();
  expect(await kvGet(page, `mirror-adjust:${owner}`)).toMatchObject({
    byBucket: { blitz: { step: 1 } },
  });

  // The box says it in plain words for the time picked, with Reset and the switch.
  await pickTime(page, '3+0');
  const box = page.getByRole('status').filter({ hasText: /Serious blitz/ });
  await expect(box).toContainText(
    'Made a bit stronger after you won 9 of your last 10 Serious blitz games.',
  );
  await expect(box).toContainText('1 of 10 Serious blitz games since then.');
  await pickTime(page, '10+0');
  await expect(
    // Its own count: the seeded rapid games, none of the blitz ones.
    page.getByText('Serious rapid games tune your Mirror: 10 of 10 played.'),
  ).toBeVisible();
  await pickTime(page, '3+0');

  // At phone width nothing in the box runs off the screen.
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  await page.getByRole('button', { name: 'Reset adjustment' }).click();
  await expect(
    page.getByText('Serious blitz games tune your Mirror: 0 of 10 played.'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reset adjustment' })).toHaveCount(0);
  await expect
    .poll(() => kvGet(page, `mirror-adjust:${owner}`))
    .toMatchObject({ byBucket: { blitz: { step: 0, last: null } } });

  const toggle = page.getByRole('switch', { name: 'Auto-adjust', exact: true });
  await expect(toggle).toBeChecked();
  await page.getByText('Auto-adjust', { exact: true }).click();
  await expect(toggle).not.toBeChecked();
  await expect(
    page.getByText('Auto-adjust is off. Your Mirror plays as built from your games.'),
  ).toBeVisible();
  await expect.poll(() => kvGet(page, `mirror-adjust:${owner}`)).toMatchObject({ enabled: false });
});

for (const [width, height] of [
  [320, 568],
  [375, 667],
] as const) {
  test(`mirror - ${width}x${height}: Play Mirror covers no choice; the page scrolls to it`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await seed(page, '/mirror');
    const play = page.getByRole('button', { name: 'Play Mirror' });
    await expect(play).toBeAttached();
    const covered = await play.evaluate((button) => {
      const bar = button.parentElement!.getBoundingClientRect();
      return [...document.querySelectorAll('button, [role=radio], [role=switch]')]
        .filter((el) => el !== button && !el.closest('nav'))
        .filter((el) => {
          const box = el.getBoundingClientRect();
          return box.bottom > bar.top && box.top < bar.bottom && box.top < innerHeight;
        })
        .map((el) => el.textContent?.trim());
    });
    expect(covered).toEqual([]);
    await play.scrollIntoViewIfNeeded();
    await expect(play).toBeInViewport({ ratio: 1 });
  });
}

test('mirror - 320x568: "Play as" and "Mode" read in full; the segments give up the width', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await seed(page, '/mirror');
  const group = page.getByRole('radiogroup', { name: 'Play as' });
  await expect(group).toBeAttached();
  const cut = await page.evaluate(() =>
    [
      ...document.querySelectorAll(
        '[class*="controlRow"] span, [class*="controlRow"] [class*="label"]',
      ),
    ]
      .filter((el) => el.scrollWidth > el.clientWidth + 0.5)
      .map((el) => el.textContent),
  );
  expect(cut).toEqual([]);
  await expect(page.getByText('Play as', { exact: true })).toBeVisible();
});

// Accessibility round 1: "Random" filled its segment from edge to edge, so with a slightly wider
// system font it was cut ("Rando…"). Measured as the word itself, with room on both sides.
test('mirror - 320x568: every word of the segments stands clear of its edges', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await seed(page, '/mirror');
  await expect(page.getByRole('radio', { name: 'Random' })).toBeVisible();
  const tight = await page.evaluate(() =>
    [
      ...document.querySelectorAll(
        '[aria-label="Play as"] [role=radio], [aria-label="Mode"] [role=radio]',
      ),
    ].flatMap((segment) => {
      const words = document.createTreeWalker(segment, NodeFilter.SHOW_TEXT).nextNode()!;
      const range = document.createRange();
      range.selectNodeContents(words);
      const word = range.getBoundingClientRect();
      const box = segment.getBoundingClientRect();
      const room = Math.min(word.left - box.left, box.right - word.right);
      return room < 4 ? [`${segment.textContent}: ${room.toFixed(1)}`] : [];
    }),
  );
  expect(tight).toEqual([]);
  const row = page.getByRole('radiogroup', { name: 'Play as' });
  expect(await row.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
});
