import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/**
 * Import depth (docs/import-depth-plan.md): a Chess.com account with few games a month is read
 * back month by month until 200, and Mirror setup shows the walk going on, then how many games
 * are used. Chess.com is answered here, slowly, with a fixture game under made-up ids.
 */
// The account's own games: the fixture's players renamed, so Mirror learns from all of them.
const pgn = (
  JSON.parse(
    readFileSync(new URL('../fixtures/lichess-HKl8S22m/game.json', import.meta.url), 'utf8'),
  ).pgn as string
)
  .replace('[White "ni5hu"]', '[White "TestPlayer"]')
  .replace('[Black "raphapap"]', '[Black "Other"]');
const JSON_CORS = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };

function monthUrl(back: number): string {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1));
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `https://api.chess.com/pub/player/testplayer/games/${d.getUTCFullYear()}/${month}`;
}

function monthGames(back: number, count: number, rules = 'chess') {
  const now = new Date();
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1) / 1000;
  return Array.from({ length: count }, (_, i) => ({
    url: `https://www.chess.com/game/live/${rules}${back}${i}`,
    uuid: `${String(back).padStart(8, '0')}-0000-4000-8000-${rules === 'chess' ? 0 : 1}${String(i).padStart(11, '0')}`,
    end_time: start + (i + 1) * 3600,
    rated: true,
    rules,
    time_class: 'blitz',
    time_control: '180',
    pgn,
    white: { username: 'TestPlayer', rating: 1500, result: 'win' },
    black: { username: 'Other', rating: 1500, result: 'resigned' },
  }));
}

/** The months from the third on wait for `hold`: the walk is seen half way, then goes on. */
async function sparseChessCom(page: Page, asked: string[], hold: Promise<void>): Promise<void> {
  const months = [0, 1, 2, 3, 4, 5];
  await page.route('https://api.chess.com/**', async (route) => {
    const url = route.request().url();
    const back = months.find((m) => url === monthUrl(m));
    if (back !== undefined) {
      asked.push(url);
      if (back >= 2) await hold;
      const games = [...monthGames(back, 40), ...(back === 0 ? monthGames(0, 2, 'oddschess') : [])];
      return route
        .fulfill({ status: 200, headers: JSON_CORS, body: JSON.stringify({ games }) })
        .catch(() => {});
    }
    const body = url.endsWith('/games/archives')
      ? { archives: months.map(monthUrl).reverse() }
      : url.endsWith('/stats')
        ? {}
        : { username: 'TestPlayer', url: 'https://www.chess.com/member/TestPlayer' };
    return route.fulfill({ status: 200, headers: JSON_CORS, body: JSON.stringify(body) });
  });
}

test('import depth - a sparse Chess.com account is read back to 200 games, with progress', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const asked: string[] = [];
  let release = () => {};
  await sparseChessCom(page, asked, new Promise<void>((resolve) => (release = resolve)));
  await page.goto('/dev/seed/?none=1&go=%2Fsettings');
  await page.waitForURL((url) => !url.pathname.startsWith('/dev/'));
  await page.evaluate(async () => {
    const MODULE = '/src/data/local.ts';
    const { local } = (await import(MODULE)) as {
      local: { setAccounts(accounts: unknown): Promise<void> };
    };
    await local.setAccounts({ lichess: null, chesscom: 'TestPlayer', primary: 'chesscom' });
  });
  await page.goto('/mirror');

  // While the months are read: "Building your Mirror" and how far the walk has got.
  await expect(page.getByRole('status').filter({ hasText: 'Building your Mirror' })).toBeVisible();
  await expect(page.getByText(/^Reading Chess\.com: \w{3} \d{4} · 80 of 200 games$/)).toBeVisible({
    timeout: 20_000,
  });
  release();

  // Done: five months read (40 a month), the sixth not, and the two variants left out.
  await expect(page.getByText(/Built from 200 games$/)).toBeVisible({
    timeout: 40_000,
  });
  await expect(
    page.getByText('200 used (the newest) · older games not read · 2 variant games left out'),
  ).toBeVisible();
  expect(asked).toEqual([0, 1, 2, 3, 4].map(monthUrl));
  for (const size of [15, 30, 100]) {
    await expect(
      page.getByRole('button', { name: new RegExp(`^Analyze ${size} games`) }),
    ).toBeEnabled();
  }
});

test('import depth - games analysed in the background count as kept: the sync reads no older ones', async ({
  page,
}) => {
  // R4 Task 4: 200 stored Lichess games, all analysed in the background. They no longer leave
  // room under the 200, so the update asks for new games only (no `until`).
  const seen: string[] = [];
  await page.route('https://lichess.org/api/games/user/**', (route) => {
    seen.push(new URL(route.request().url()).search);
    return route.fulfill({
      status: 200,
      headers: { ...JSON_CORS, 'content-type': 'application/x-ndjson' },
      body: '',
    });
  });
  await page.route('https://lichess.org/api/user/**', (route) =>
    route.fulfill({ status: 200, headers: JSON_CORS, body: '{"id":"ni5hu","username":"ni5hu"}' }),
  );
  await page.goto('/dev/seed/?none=1&go=%2Fdev%2Fbadges%2F');
  await page.waitForURL((url) => url.pathname.startsWith('/dev/badges'));
  await page.evaluate(async (text) => {
    const LOCAL = '/src/data/local.ts';
    const PGN = '/src/data/pgn.ts';
    const { local } = (await import(LOCAL)) as typeof import('../src/data/local');
    const { gameFromPgn } = (await import(PGN)) as typeof import('../src/data/pgn');
    const owner = 'lichess:ni5hu';
    const first = Date.UTC(2026, 5, 1);
    const games = Array.from({ length: 200 }, (_, i) => {
      const id = `lichess:Old${String(i).padStart(5, '0')}`;
      const record = gameFromPgn(text, { id, source: 'lichess', sourceUrl: null });
      return { ...record, id, playedAt: new Date(first + i * 3_600_000).toISOString() };
    });
    await local.putGames(games as never, owner);
    // Their analyses, written straight into the store (the contract check is not under test).
    const db = await new Promise<IDBDatabase>((resolve) => {
      const open = indexedDB.open('chessbyme');
      open.onsuccess = () => resolve(open.result);
    });
    await new Promise<void>((resolve) => {
      const tx = db.transaction('analyses', 'readwrite');
      for (const game of games) tx.objectStore('analyses').put({ gameId: game.id });
      tx.oncomplete = () => resolve();
    });
    db.close();
    for (const game of games) await local.addBackgroundAnalysed(game.id);
    await local.setAccounts({ lichess: 'ni5hu', chesscom: null, primary: 'lichess' });
  }, pgn);

  await page.goto('/settings');
  const askedOlder = () => seen.filter((search) => search.includes('until='));
  // Until the update is saved, or an older page is asked for (what this test guards against).
  await expect
    .poll(
      async () =>
        askedOlder().length > 0 ||
        (await page.evaluate(async () => {
          const LOCAL = '/src/data/local.ts';
          const { local } = (await import(LOCAL)) as typeof import('../src/data/local');
          return (await local.getImportSummary('lichess:ni5hu')) !== null;
        })),
      { timeout: 15_000 },
    )
    .toBe(true);
  expect(seen.length).toBeGreaterThan(0);
  expect(askedOlder()).toEqual([]);
});
