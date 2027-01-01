import { expect, test } from '@playwright/test';

/**
 * A first-time visitor who reviews a game at once (docs/STATUS.md, "engine-cache", 2026-12-16): the
 * engine file is downloaded before the service worker controls the page, so the worker never sees
 * it. The file must be kept on the device all the same: without it the background analysis waits
 * for another review, and the next visit downloads the 7 MB again.
 */
test.use({ serviceWorkers: 'allow' });

const ENGINE = /\/engines\/stockfish-[^/]*lite[^/]*\.wasm$/;

test('engine - a first visit that reviews a game at once keeps the engine file', async ({
  page,
}) => {
  // The service worker is registered only once the engine file is here: a slow phone, every time.
  await page.addInitScript((engine) => {
    if (sessionStorage.getItem('visited')) return;
    sessionStorage.setItem('visited', '1');
    const register = navigator.serviceWorker.register.bind(navigator.serviceWorker);
    navigator.serviceWorker.register = async (...args) => {
      const here = () =>
        performance
          .getEntriesByType('resource')
          .some((entry) => new RegExp(engine).test(entry.name) && 'responseEnd' in entry);
      while (!here()) await new Promise((resolve) => setTimeout(resolve, 50));
      (window as unknown as { hadController: boolean }).hadController =
        navigator.serviceWorker.controller !== null;
      return register(...args);
    };
  }, ENGINE.source);
  const downloads: string[] = [];
  page.on('response', (response) => {
    if (ENGINE.test(response.url()) && !response.fromServiceWorker())
      downloads.push(response.url());
  });

  await page.goto('/search');
  const sheet = page.getByRole('form', { name: 'Review any game' });
  await sheet.getByRole('textbox').fill('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 *');
  await sheet.getByRole('button', { name: 'Review' }).click();
  const panel = page.locator('#review-panel');
  await expect(panel).toContainText('Drag a piece to try your own move', { timeout: 120_000 });
  expect(downloads).toHaveLength(1);
  expect(
    await page.evaluate(() => (window as unknown as { hadController: boolean }).hadController),
  ).toBe(false);

  // Kept, whole, under its own address and in the engine's own cache.
  const path = new URL(downloads[0]!).pathname;
  const kept = () =>
    page.evaluate(async (address) => {
      for (const name of await caches.keys()) {
        const found = await (await caches.open(name)).match(address);
        if (found) {
          const size = (await found.blob()).size;
          return {
            cache: name.replace(/-[0-9a-f]+$/, ''),
            type: found.headers.get('content-type'),
            size,
          };
        }
      }
      return null;
    }, path);
  const size = (await (await page.request.get(path)).body()).length;
  await expect
    .poll(kept, { timeout: 20_000 })
    .toEqual({ cache: 'chessbyme-engine', type: 'application/wasm', size });

  // The next visit uses the kept file: nothing is downloaded, and it runs.
  downloads.length = 0;
  await page.goto('/search');
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await sheet.getByRole('textbox').fill('1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5 Be7 5. e3 O-O *');
  await sheet.getByRole('button', { name: 'Review' }).click();
  await expect(panel).toContainText('Drag a piece to try your own move', { timeout: 120_000 });
  expect(downloads).toEqual([]);
});
