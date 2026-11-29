import { expect, test, type Page } from '@playwright/test';

/**
 * Speed round 1.4.1, A1 (docs/analysis-speed-plan.md): engine results are kept on the device, so
 * an analysis cut short by a reload picks up where it stopped. The positions searched before the
 * reload are not searched again: the analysis after it asks the engine only for the others.
 * Real engine, dev server.
 */
const PGN =
  '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Nb8 10. d4 Nbd7 *';
/** Positions of the game: the start and one after each of its 20 half-moves; none is over. */
const POSITIONS = 21;

/** Counts every search the page asks an engine for (`go ...` sent to an engine worker). */
async function countSearches(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const searches = { count: 0 };
    (window as unknown as { searches: typeof searches }).searches = searches;
    const send = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (this: Worker, message: unknown, ...rest: never[]) {
      if (typeof message === 'string' && message.startsWith('go ')) searches.count += 1;
      return send.call(this, message, ...rest);
    } as typeof Worker.prototype.postMessage;
  });
}

const searchesSoFar = (page: Page) =>
  page.evaluate(() => (window as unknown as { searches: { count: number } }).searches.count);

/** How many results the device keeps (the `chessbyme-searches` database). */
const kept = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const open = indexedDB.open('chessbyme-searches');
        open.onupgradeneeded = () => open.transaction?.abort();
        open.onerror = () => resolve(0);
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains('searches')) {
            db.close();
            resolve(0);
            return;
          }
          const request = db.transaction('searches').objectStore('searches').count();
          request.onsuccess = () => {
            db.close();
            resolve(request.result);
          };
        };
      }),
  );

test('resume - an analysis cut short by a reload does not search again what it had searched', async ({
  page,
}) => {
  await countSearches(page);
  await page.goto('/search');
  await page.getByRole('button', { name: /Paste PGN/ }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('textbox').fill(PGN);
  await sheet.getByRole('button', { name: 'Review' }).click();
  await page.waitForURL(/\/review\//);

  // Part of the game searched and kept, then the page is loaded anew.
  await expect.poll(() => kept(page), { timeout: 120_000 }).toBeGreaterThanOrEqual(4);
  const before = await kept(page);
  expect(before).toBeLessThan(POSITIONS);
  await page.reload();

  // The review starts the analysis again and finishes it.
  const panel = page.locator('#review-panel');
  await expect(panel).toContainText('Drag a piece to try your own move', { timeout: 120_000 });
  // Only the positions not kept before the reload were searched (more may have been kept between
  // the count and the reload, so at most this many).
  const after = await searchesSoFar(page);
  expect(after).toBeGreaterThan(0);
  expect(after).toBeLessThanOrEqual(POSITIONS - before);
  expect(await kept(page)).toBe(POSITIONS);
});
