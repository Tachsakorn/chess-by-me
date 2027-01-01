import { readFileSync } from 'node:fs';
import { expect, test, type Page, type Route } from '@playwright/test';
import { seed } from './support';

/**
 * Older games of the account (R4 Task 9, owner's decision 4 (a)): once every game kept is analysed
 * and Study has fewer than 20 puzzles left to solve, the background asks Lichess for one page of
 * older games, stores it and analyses it. Dev server, the switch on with `?bg=on`, fast mode
 * `?bgFast=1`, real engine at depth 14. The three fixture games are analysed and their dates moved
 * into the last days (so the 12-month limit never ages these tests); every puzzle is marked solved.
 * Lichess is answered here: a request with both `until` and `since` is the back-fill's; any other
 * (the sync) gets an empty page.
 */

type Local = typeof import('../src/data/local');
type AppStore = typeof import('../src/ui/app/appStore');

const OWNER = 'lichess:ni5hu';
const OLDER = 'lichess:BackFill01';
const ENGINE = 120_000;
const DAY = 86_400_000;
const CORS = { 'access-control-allow-origin': '*' };

const fixture = JSON.parse(
  readFileSync(new URL('../fixtures/lichess-f6WkG3uO/game.json', import.meta.url), 'utf8'),
) as { pgn: string };

/** One Lichess export line: the fixture game under another id, started at `createdAt`. */
function olderLine(createdAt: number): string {
  return JSON.stringify({
    id: 'BackFill01',
    rated: true,
    variant: 'standard',
    createdAt,
    status: 'resign',
    winner: 'white',
    players: { white: { rating: 1750 }, black: { rating: 1680 } },
    pgn: fixture.pgn,
  });
}

const isBackfill = (url: string) => {
  const search = new URL(url).searchParams;
  return search.has('until') && search.has('since');
};

interface Debug {
  state: string;
  backfill: string;
  backfillAsked: number;
  fileReady: boolean;
}
const debug = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { __cbmBackground?: () => Debug }).__cbmBackground?.() ?? null,
  );

function local<T>(page: Page, run: string, arg?: unknown): Promise<T> {
  return page.evaluate(
    async ({ run, arg }) => {
      const MODULE = '/src/data/local.ts';
      const { local } = (await import(MODULE)) as Local;
      return (
        new Function('local', 'arg', `return (async () => { ${run} })()`) as never as (
          l: unknown,
          a: unknown,
        ) => Promise<T>
      )(local, arg);
    },
    { run, arg },
  );
}

const storedIds = (page: Page) =>
  local<string[]>(page, `return (await local.listGames('${OWNER}')).map((g) => g.id);`);
const cursor = (page: Page) =>
  local<{ before: number | null; exhausted: boolean; added: string[] }>(
    page,
    `return local.getBackfill('${OWNER}');`,
  );

/**
 * The account short of puzzles, the engine file brought by the Analysis board, then Home, where
 * the background may run. `answer` answers the back-fill's requests.
 */
async function shortOfPuzzles(
  page: Page,
  answer: (route: Route, url: string) => Promise<void> | void,
): Promise<{ oldest: number }> {
  await page.route('https://lichess.org/api/user/**', (route) =>
    route.fulfill({ status: 200, headers: CORS, body: '{"id":"ni5hu","username":"ni5hu"}' }),
  );
  await page.route('https://lichess.org/api/games/user/**', (route) => {
    const url = route.request().url();
    if (isBackfill(url)) return answer(route, url);
    return route.fulfill({
      status: 200,
      headers: { ...CORS, 'content-type': 'application/x-ndjson' },
      body: '',
    });
  });
  await seed(page, '/study?bgFast=1&bg=on', 'LAGvRNey,f6WkG3uO,HKl8S22m', undefined, 'on');
  // The hub has built the Study index of the three analyses.
  await expect
    .poll(() =>
      local<number>(page, 'return Object.keys((await local.getStudyIndex()).entries).length;'),
    )
    .toBe(3);
  const oldest = await local<number>(
    page,
    `const games = await local.listGames('${OWNER}');
     const now = Date.now();
     const moved = games.map((g, i) => ({ ...g, playedAt: new Date(now - (i + 1) * ${DAY}).toISOString().replace(/\\.\\d{3}Z$/, 'Z') }));
     await local.putGames(moved, '${OWNER}');
     const index = await local.getStudyIndex();
     for (const entry of Object.values(index.entries)) {
       for (const p of entry.puzzles ?? []) await local.setStudyResult(p.id, { result: 'solved', at: now, tries: 1 });
     }
     return Math.min(...moved.map((g) => Date.parse(g.playedAt)));`,
  );
  await page.evaluate(() => localStorage.setItem('cbm.depth', '14'));
  await page.goto('/analysis?bgFast=1');
  await expect.poll(async () => (await debug(page))?.fileReady, { timeout: ENGINE }).toBe(true);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
  return { oldest };
}

test.describe.configure({ timeout: 240_000 });

test('backfill - Study short of puzzles: one older Lichess page is read, stored and analysed', async ({
  page,
}) => {
  const asked: string[] = [];
  const { oldest } = await shortOfPuzzles(page, (route, url) => {
    asked.push(url);
    const until = Number(new URL(url).searchParams.get('until'));
    return route.fulfill({
      status: 200,
      headers: { ...CORS, 'content-type': 'application/x-ndjson' },
      body: olderLine(until - DAY),
    });
  });
  await expect.poll(() => asked.length, { timeout: 30_000 }).toBe(1);
  const search = new URL(asked[0]!).searchParams;
  expect(search.get('max')).toBe('50');
  expect(Number(search.get('until'))).toBe(oldest - 1);
  const yearAgo = new Date();
  yearAgo.setUTCFullYear(yearAgo.getUTCFullYear() - 1);
  expect(Math.abs(Number(search.get('since')) - yearAgo.getTime())).toBeLessThan(DAY);
  await expect.poll(() => storedIds(page)).toContain(OLDER);
  // One game on a page of 50: nothing older is left.
  expect(await cursor(page)).toMatchObject({ exhausted: true, added: [OLDER] });
  // The background analyses it like any game.
  await expect
    .poll(
      () =>
        local<boolean>(
          page,
          `return (await local.listSummaries()).some((s) => s.gameId === '${OLDER}');`,
        ),
      { timeout: ENGINE },
    )
    .toBe(true);
  await page.waitForTimeout(5_000);
  expect(asked).toHaveLength(1);
});

test('backfill - a 429 from Lichess ends it for this visit; the next visit asks again', async ({
  page,
}) => {
  const asked: string[] = [];
  await shortOfPuzzles(page, (route, url) => {
    asked.push(url);
    return route.fulfill({ status: 429, headers: CORS, body: '' });
  });
  await expect.poll(() => asked.length, { timeout: 30_000 }).toBe(1);
  await expect.poll(async () => (await debug(page))?.backfill).toBe('off');
  // Not asked again in this visit (counted in the app: after a 429 the app's requests to
  // Lichess wait a while without reaching the network).
  await page.waitForTimeout(5_000);
  expect(asked).toHaveLength(1);
  expect((await debug(page))?.backfillAsked).toBe(1);
  expect(await cursor(page)).toEqual({ before: null, month: null, exhausted: false, added: [] });
  // The next visit.
  await page.goto('/analysis?bgFast=1');
  await expect.poll(async () => (await debug(page))?.fileReady, { timeout: ENGINE }).toBe(true);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect.poll(() => asked.length, { timeout: 30_000 }).toBe(2);
});

test('backfill - a page that comes back during a sync, or after Clear saved data, is not stored', async ({
  page,
}) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  const asked: string[] = [];
  await shortOfPuzzles(page, async (route, url) => {
    asked.push(url);
    if (asked.length === 1) await held;
    const until = Number(new URL(url).searchParams.get('until'));
    await route
      .fulfill({
        status: 200,
        headers: { ...CORS, 'content-type': 'application/x-ndjson' },
        body: olderLine(until - DAY),
      })
      .catch(() => {});
  });
  await expect.poll(() => asked.length, { timeout: 30_000 }).toBe(1);
  // A sync starts while the page is on its way, and is held until the page has come back.
  let releaseSync = () => {};
  const syncHeld = new Promise<void>((resolve) => (releaseSync = resolve));
  await page.route('https://lichess.org/api/user/**', async (route) => {
    await syncHeld;
    await route
      .fulfill({ status: 200, headers: CORS, body: '{"id":"ni5hu","username":"ni5hu"}' })
      .catch(() => {});
  });
  await page.evaluate(async () => {
    const MODULE = '/src/ui/app/appStore.ts';
    const { useApp } = (await import(MODULE)) as AppStore;
    void useApp.getState().refreshFromSite();
  });
  release();
  await page.waitForTimeout(2_000);
  expect(await storedIds(page)).not.toContain(OLDER);
  expect((await cursor(page)).added).toEqual([]);
  releaseSync();
  // Asked again once the sync is over; this time it is stored.
  await expect.poll(() => storedIds(page), { timeout: 30_000 }).toContain(OLDER);

  // Again, with Clear saved data while the page is on its way.
  await page.goto('/analysis?bgFast=1');
  await expect.poll(async () => (await debug(page))?.fileReady, { timeout: ENGINE }).toBe(true);
  let releaseAgain = () => {};
  const heldAgain = new Promise<void>((resolve) => (releaseAgain = resolve));
  await page.unroute('https://lichess.org/api/games/user/**');
  const again: string[] = [];
  await page.route('https://lichess.org/api/games/user/**', async (route) => {
    const url = route.request().url();
    if (!isBackfill(url)) {
      return route.fulfill({
        status: 200,
        headers: { ...CORS, 'content-type': 'application/x-ndjson' },
        body: '',
      });
    }
    again.push(url);
    await heldAgain;
    await route
      .fulfill({
        status: 200,
        headers: { ...CORS, 'content-type': 'application/x-ndjson' },
        body: olderLine(Number(new URL(url).searchParams.get('until')) - DAY),
      })
      .catch(() => {});
  });
  // The cursor is exhausted after the first page: start this account again from nothing.
  await local(
    page,
    `await local.setBackfill('${OWNER}', { before: null, month: null, exhausted: false, added: [] });`,
  );
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect.poll(() => again.length, { timeout: 30_000 }).toBe(1);
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('link', { name: 'Privacy' }).click();
  await page.getByRole('button', { name: 'Clear saved data' }).click();
  await page.getByRole('button', { name: 'Clear everything' }).click();
  await page.waitForURL(/\/connect$/);
  releaseAgain();
  await page.waitForTimeout(2_000);
  expect(await storedIds(page)).toEqual([]);
  expect(await cursor(page)).toEqual({ before: null, month: null, exhausted: false, added: [] });
});
