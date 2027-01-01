import { expect, test, type Page } from '@playwright/test';
import { seed } from './support';

/**
 * The message screens and notes: their buttons had only been looked at, never pressed (controls
 * round, 2026-12-09). The error screen's Back to Home, Try again of the screen for a browser that
 * refuses storage, Close of the "couldn't save" note, Reload of the "new version" note, the
 * review's "A new version is ready. Tap to reload", and Go to Search after a game address that
 * could not be loaded.
 */
async function offline(page: Page): Promise<void> {
  await page.route('https://lichess.org/**', (route) => route.abort());
  await page.route('https://api.chess.com/**', (route) => route.abort());
}

/** A mark on this page load: gone once the page has been loaded again. */
const mark = (page: Page) =>
  page.evaluate(() => {
    (window as unknown as { sameLoad?: boolean }).sameLoad = true;
  });
const marked = (page: Page) =>
  page.evaluate(() => (window as unknown as { sameLoad?: boolean }).sameLoad === true);

/** Says, in the running app, that a newer version waits (as src/ui/app/appUpdate.ts does). */
const newVersion = (page: Page, reason: 'new-worker' | 'load-failed') =>
  page.evaluate(async (why) => {
    const MODULE = '/src/ui/app/appUpdate.ts';
    const { useAppUpdate } = (await import(MODULE)) as {
      useAppUpdate: { setState(state: { ready: boolean; reason: string }): void };
    };
    useAppUpdate.setState({ ready: true, reason: why });
  }, reason);

test('message controls - the error screen: Back to Home opens Home', async ({ page }) => {
  await offline(page);
  await seed(page, '/');
  // A saved game the code cannot read (safety.spec.ts): its review is the error screen.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open('chessbyme');
        open.onsuccess = () => {
          const tx = open.result.transaction('games', 'readwrite');
          tx.objectStore('games').put({
            id: 'pgn:broken',
            owner: null,
            playedAt: null,
            game: { id: 'pgn:broken', moves: null },
          });
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
        };
      }),
  );
  await page.goto('/review/pgn%3Abroken');
  await expect(page.getByRole('heading', { name: "This page couldn't be shown" })).toBeVisible();
  await page.getByRole('link', { name: 'Back to Home' }).click();
  await expect.poll(() => new URL(page.url()).pathname).toBe('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
  await expect(page.getByRole('heading', { name: "This page couldn't be shown" })).toHaveCount(0);
});

test('message controls - storage refused: Try again opens the app once storage is allowed', async ({
  page,
}) => {
  await offline(page);
  // Refused until `allowStorage` is set on the page, as after the person changes the setting.
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (this: IDBFactory, ...args: [string, number?]) {
      if (!(window as unknown as { allowStorage?: boolean }).allowStorage) {
        throw new DOMException('The operation is insecure.', 'SecurityError');
      }
      return open.apply(this, args);
    };
  });
  await page.goto('/');
  const title = page.getByRole('heading', { name: "This browser isn't letting Chess by me save" });
  await expect(title).toBeVisible();
  const again = page.getByRole('button', { name: 'Try again' });

  // Still refused: the screen stays.
  await again.click();
  await expect(title).toBeVisible();

  await page.evaluate(() => {
    (window as unknown as { allowStorage?: boolean }).allowStorage = true;
  });
  await again.click();
  await expect(title).toHaveCount(0);
  // Nothing is saved in this browser yet: the app starts at the landing page (2026-12-19).
  await expect(page).toHaveURL(/\/welcome$/);
  await expect(
    page.getByRole('heading', { level: 1, name: 'See where every game was won and lost.' }),
  ).toBeVisible();
});

test('message controls - the "couldn’t save" note: Close puts it away', async ({ page }) => {
  await offline(page);
  await seed(page, '/');
  await page.evaluate(async () => {
    const MODULE = '/src/ui/app/appStore.ts';
    const { useApp } = (await import(MODULE)) as {
      useApp: { setState(state: { storage: string }): void };
    };
    useApp.setState({ storage: 'saveFailed' });
  });
  const note = page.getByRole('alert').filter({ hasText: "Couldn't save on this device." });
  await expect(note).toBeVisible();
  await note.getByRole('button', { name: 'Close' }).click();
  await expect(note).toHaveCount(0);
  // The screen under it is untouched.
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
});

test('message controls - the "new version" note: Reload loads the page again', async ({ page }) => {
  await offline(page);
  await seed(page, '/');
  await mark(page);
  await newVersion(page, 'new-worker');
  const note = page.getByRole('status').filter({ hasText: 'A new version is ready.' });
  await expect(note).toBeVisible();
  await note.getByRole('button', { name: 'Reload' }).click();
  await expect.poll(() => marked(page).catch(() => true)).toBe(false);
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
  await expect(note).toHaveCount(0);
});

test('message controls - review: "A new version is ready. Tap to reload" loads the page again', async ({
  page,
}) => {
  await offline(page);
  await seed(page, '/games');
  // The analysis cannot finish (analysis.spec.ts): the review offers to try again...
  await page.route('**/openings*', (route) => route.abort());
  await page.goto('/review/lichess%3Af6WkG3uO');
  await expect(
    page.getByRole('button', { name: "Analysis didn't finish. Tap to try again." }),
  ).toBeVisible({ timeout: 30_000 });
  // ...and with a newer version waiting, a retry would fail the same way: it offers the reload.
  await mark(page);
  await newVersion(page, 'load-failed');
  const reload = page.getByRole('button', { name: 'A new version is ready. Tap to reload' });
  await expect(reload).toBeVisible();
  await expect(
    page.getByRole('button', { name: "Analysis didn't finish. Tap to try again." }),
  ).toHaveCount(0);
  await reload.click();
  await expect.poll(() => marked(page).catch(() => true)).toBe(false);
  await expect(page).toHaveURL(/\/review\/lichess(:|%3A)f6WkG3uO$/);
});

test('message controls - a game address that cannot be loaded: Go to Search opens Board', async ({
  page,
}) => {
  await offline(page);
  await seed(page, '/');
  // Not one of the saved games, and Lichess is out of reach.
  await page.goto('/lichess/Abcdefgh');
  await expect(page.getByRole('heading', { name: "This game couldn't be loaded" })).toBeVisible();
  await page.getByRole('button', { name: 'Go to Board' }).click();
  await expect(page).toHaveURL(/\/search$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Board' })).toBeVisible();
});
