import { readFileSync } from 'node:fs';
import { expect, test, type Page, type Route, type Worker } from '@playwright/test';
import { seed } from './support';

/**
 * Account data stays deleted (1.1.1, Fable review 1.1 B4-01, B4-02): an update from the site or
 * an analysis that is still running when the user disconnects or clears everything must not
 * write that account's data back, and typing another username deletes the first one's data.
 * Lichess is answered here, held until the user has acted, so its answer is still on its way.
 */
const fixturePgn = JSON.parse(
  readFileSync(new URL('../fixtures/lichess-LAGvRNey/game.json', import.meta.url), 'utf8'),
).pgn as string;
const CORS = { 'access-control-allow-origin': '*' };

/** Holds Lichess's answers until released, and counts the requests asked and answered. */
interface Lichess {
  release(): void;
  answered(): number;
  waiting(): number;
}

async function heldLichess(page: Page, held = true): Promise<Lichess> {
  let release = () => {};
  const gate = held ? new Promise<void>((resolve) => (release = resolve)) : Promise.resolve();
  let asked = 0;
  let answered = 0;
  const answer = async (route: Route, body: string, type: string) => {
    asked += 1;
    await gate;
    await route
      .fulfill({ status: 200, headers: { ...CORS, 'content-type': type }, body })
      .catch(() => {});
    answered += 1;
  };
  await page.route('https://lichess.org/api/games/user/**', async (route) => {
    const line = {
      id: 'LateGame1',
      createdAt: Date.now(),
      variant: 'standard',
      rated: true,
      status: 'mate',
      pgn: fixturePgn,
    };
    await answer(
      route,
      `${JSON.stringify(line)}
`,
      'application/x-ndjson',
    );
  });
  await page.route('https://lichess.org/api/user/**', async (route) => {
    const name = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop() ?? '');
    const user = {
      id: name.toLowerCase(),
      username: name,
      perfs: { blitz: { rating: 1500, games: 10, prog: 3 } },
    };
    await answer(route, JSON.stringify(user), 'application/json');
  });
  return {
    release: () => release(),
    answered: () => answered,
    waiting: () => asked - answered,
  };
}

/** Waits until the page has nothing left to run: what an answer just given sets off is done. */
async function settled(page: Page): Promise<void> {
  for (let i = 0; i < 2; i++)
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => requestIdleCallback(() => resolve(), { timeout: 2_000 })),
    );
}

interface Stored {
  owners: Record<string, number>;
  analyses: number;
  kv: string[];
}
function stored(page: Page): Promise<Stored> {
  return page.evaluate(
    () =>
      new Promise<Stored>((resolve) => {
        const open = indexedDB.open('chessbyme');
        open.onsuccess = () => {
          const tx = open.result.transaction(['games', 'analyses', 'kv']);
          const games = tx.objectStore('games').getAll();
          const analyses = tx.objectStore('analyses').count();
          const kv = tx.objectStore('kv').getAllKeys();
          tx.oncomplete = () => {
            open.result.close();
            const owners: Record<string, number> = {};
            for (const row of games.result as { owner: string }[])
              owners[row.owner] = (owners[row.owner] ?? 0) + 1;
            resolve({
              owners,
              analyses: analyses.result,
              kv: (kv.result as string[]).filter((k) => k.startsWith('ratings:')),
            });
          };
        };
      }),
  );
}

/** Home › the gear (Settings) › the Lichess row, by taps, so nothing running is stopped. */
async function openLichessAccount(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('link', { name: /Lichess/ }).click();
  await page.waitForURL(/\/connect/);
}

test('accounts - Disconnect during an update from Lichess deletes everything for good', async ({
  page,
}) => {
  const lichess = await heldLichess(page);
  await seed(page, '/');
  await openLichessAccount(page);
  await page.getByRole('button', { name: 'Disconnect' }).click();
  await page.getByRole('button', { name: 'Disconnect and delete' }).click();
  await page.waitForURL(/\/connect$/);
  // Lichess answers after the account is gone: the games (new and older) and the ratings, all
  // answered, and what they set off done, before the check.
  lichess.release();
  await expect.poll(() => lichess.waiting()).toBe(0);
  expect(lichess.answered()).toBeGreaterThanOrEqual(2);
  await settled(page);
  expect(await stored(page)).toEqual({ owners: {}, analyses: 0, kv: [] });
});

test('accounts - Clear saved data while a game is analysed deletes everything for good', async ({
  page,
}) => {
  const lichess = await heldLichess(page);
  const engines = new Set<Worker>();
  page.on('worker', (worker) => {
    engines.add(worker);
    worker.on('close', () => engines.delete(worker));
  });
  await seed(page, '/', '');
  // A game is opened: its analysis starts; the user goes on to Settings › Privacy at once.
  await page
    .getByRole('link', { name: /Continue|Not analyzed|ni5hu/ })
    .first()
    .click();
  await page.waitForURL(/\/review\//);
  await expect(page.getByText(/Analyzing|Downloading|Loading the engine/).first()).toBeVisible();
  await page.goBack();
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('link', { name: 'Privacy' }).click();
  await page.getByRole('button', { name: 'Clear saved data' }).click();
  await page.getByRole('button', { name: 'Clear everything' }).click();
  await page.waitForURL(/\/connect$/);
  // The analysis stopped (its engines closed) and the update answered, before the check.
  lichess.release();
  await expect.poll(() => lichess.waiting()).toBe(0);
  expect(lichess.answered()).toBeGreaterThanOrEqual(2);
  await expect.poll(() => engines.size, { timeout: 60_000 }).toBe(0);
  await settled(page);
  expect(await stored(page)).toEqual({ owners: {}, analyses: 0, kv: [] });
});

test("accounts - another username asks first, then deletes the first account's data", async ({
  page,
}) => {
  await heldLichess(page, false);
  await seed(page, '/');
  await expect
    .poll(async () => (await stored(page)).owners['lichess:ni5hu'] ?? 0)
    .toBeGreaterThan(0);
  await openLichessAccount(page);
  await page.getByRole('textbox').fill('OtherPlayer');
  await page.getByRole('button', { name: 'Change account' }).click();
  // The same question as Disconnect, naming the account whose data goes.
  const sheet = page.getByRole('alertdialog');
  await expect(sheet).toContainText('ni5hu');
  await sheet.getByRole('button', { name: 'Disconnect and delete' }).click();
  await page.waitForURL(/\/settings$/);
  await expect.poll(async () => (await stored(page)).owners['lichess:ni5hu'] ?? 0).toBe(0);
  expect((await stored(page)).kv).not.toContain('ratings:lichess:ni5hu');
});
