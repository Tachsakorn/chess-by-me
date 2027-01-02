import { createServer, request, type Server } from 'node:http';
import { expect, test, type Page } from '@playwright/test';
import { card, play, progressRow, publicGroup } from '../studySupport';

/**
 * The public puzzles without a network (R5 Task 6), on the production build with its service
 * worker: a topic opened once online opens and is played offline, and still does after the app
 * was updated, which empties the service worker's cache (the puzzles are in the app's storage).
 *
 * The app is served through a server of this test, in front of the config's: it can go away (no
 * network), and it can hand out the service worker of another build (an update).
 */
test.use({ serviceWorkers: 'allow' });

const PORT = 5319;
const BUILT = 5318;
const BASE = `http://localhost:${PORT}`;
let server: Server;
let online = true;
let build = '';

test.beforeAll(async () => {
  server = createServer((incoming, outgoing) => {
    if (!online) {
      incoming.socket.destroy();
      return;
    }
    const forward = request(
      {
        host: 'localhost',
        port: BUILT,
        path: incoming.url,
        method: incoming.method,
        headers: { ...incoming.headers, host: `localhost:${BUILT}`, 'accept-encoding': 'identity' },
      },
      (answer) => {
        if (incoming.url !== '/sw.js') {
          outgoing.writeHead(answer.statusCode ?? 502, answer.headers);
          answer.pipe(outgoing);
          return;
        }
        let text = '';
        answer.setEncoding('utf8');
        answer.on('data', (part: string) => (text += part));
        answer.on('end', () => {
          outgoing.writeHead(200, {
            'content-type': 'text/javascript',
            'cache-control': 'no-cache',
          });
          outgoing.end(text.replace(/'chessbyme-app-[^']+/, (name) => name + build));
        });
      },
    );
    forward.on('error', () => incoming.socket.destroy());
    incoming.pipe(forward);
  });
  await new Promise<void>((done) => server.listen(PORT, 'localhost', done));
});
test.afterAll(() => {
  server.closeAllConnections();
  server.close();
});

const appCaches = (page: Page) =>
  page.evaluate(async () =>
    (await caches.keys()).filter((key) => key.startsWith('chessbyme-app-')),
  );
/** Plays the reader's moves, waiting for the stored reply after each but the last. */
async function solve(page: Page, moves: [string, string][]): Promise<void> {
  for (const [at, [from, to]] of moves.entries()) {
    await play(page, from, to);
    if (at === moves.length - 1) break;
    await expect(card(page)).toHaveAttribute('data-stage', 'right');
    await expect(card(page)).toHaveAttribute('data-stage', 'find');
  }
  await expect(card(page)).toHaveAttribute('data-stage', 'solved');
}

test('public puzzles - a topic opened online is played offline, and after an app update too', async ({
  page,
}) => {
  await page.goto(`${BASE}/study`);
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);
  await publicGroup(page)
    .getByRole('link', { name: /^Endgame/ })
    .click();
  await expect(card(page)).toContainText('Not from your games');

  online = false;
  server.closeAllConnections();
  await page.reload();
  // NzYGQ, the nearest to 1200: 38... Kb3 39. Bc1 a3 40. Bxa3 Kxa3.
  await expect(card(page)).toContainText('rated 1199');
  await solve(page, [
    ['c4', 'b3'],
    ['a4', 'a3'],
    ['b3', 'a3'],
  ]);
  await expect(progressRow(page)).toContainText('1 solved');

  // The update: another build's service worker, with an empty cache of its own.
  const [before] = await appCaches(page);
  online = true;
  build = '-next';
  await page.goto(`${BASE}/settings`);
  await expect.poll(() => appCaches(page), { timeout: 30_000 }).toEqual([`${before}-next`]);
  const kept = await page.evaluate(async () => {
    const [name] = (await caches.keys()).filter((key) => key.startsWith('chessbyme-app-'));
    return (await (await caches.open(name!)).keys()).map((one) => one.url);
  });
  expect(kept.filter((url) => /endgame/.test(url))).toEqual([]);

  online = false;
  server.closeAllConnections();
  await page.goto(`${BASE}/study/practice/endgame`);
  await expect(progressRow(page)).toContainText('1 solved');
  // T3OaU, the next: 44... h4 45. Kf4 h3.
  await solve(page, [
    ['h5', 'h4'],
    ['h4', 'h3'],
  ]);
  await expect(progressRow(page)).toContainText('2 solved');

  // A topic never opened online says so, with the way back to the one that is there.
  await page.goto(`${BASE}/study/practice/tactics`);
  await expect(page.getByRole('alert')).toContainText("Couldn't get these puzzles");
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(
    publicGroup(page).getByRole('link', { name: 'Endgame 1498 puzzles left' }),
  ).toBeVisible();
});
