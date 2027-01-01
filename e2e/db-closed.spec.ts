import { expect, test, type Page } from '@playwright/test';
import { seed } from './support';

/**
 * The browser closes the app's database while the app stays open (1.1.1, Fable review 1.1
 * B4-05): here by clearing the site's IndexedDB from the browser (CDP), which closes every open
 * connection, as a browser does when it clears site data or evicts it. The app must open the
 * database again on its next use; a screen that still fails shows the normal error state, never
 * a blank page or buttons that stay grey.
 */
async function closeDatabase(page: Page): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Storage.clearDataForOrigin', {
    origin: new URL(page.url()).origin,
    storageTypes: 'indexeddb',
  });
  await page.waitForTimeout(500);
}

/**
 * Seeds, opens `go` and waits until the app has read its storage: what it read is on the screen.
 * The title seed() waits for is drawn before that read ends, and a database cleared in between is
 * read empty: the app then has no account, and the Connect page no Disconnect button, so the click
 * on it waited for the test's whole 3 minutes (about 1 run in 24 on a busy machine).
 */
async function seedAndLoad(page: Page, go: '/games' | '/settings'): Promise<void> {
  await seed(page, go);
  const read =
    go === '/settings'
      ? page.getByRole('link', { name: /Lichess.*ni5hu/ })
      : page.locator('a[href^="/review/"]').first();
  await expect(read).toBeVisible({ timeout: 30_000 });
}

const inApp = (page: Page, to: string) =>
  page.evaluate((path) => {
    history.pushState(null, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, to);

test('db closed - opening a review afterwards never leaves a blank page', async ({ page }) => {
  await seedAndLoad(page, '/games');
  await closeDatabase(page);
  // Clearing the site's database deletes the game too: the app goes Home, as for any address of
  // a game that is not kept. On 1.1.0 this page stayed blank.
  await inApp(page, `/review/${encodeURIComponent('lichess:LAGvRNey')}`);
  await expect(page.locator('#review-panel').or(page.locator('h1')).first()).toBeVisible({
    timeout: 10_000,
  });
  await expect(page.getByText("This page couldn't be shown")).toHaveCount(0);
});

test('db closed - Disconnect finishes instead of freezing', async ({ page }) => {
  await seedAndLoad(page, '/settings');
  await closeDatabase(page);
  await page.getByRole('link', { name: /Lichess/ }).click();
  await page.getByRole('button', { name: 'Disconnect' }).click();
  await page.getByRole('button', { name: 'Disconnect and delete' }).click();
  await page.waitForURL(/\/connect$/, { timeout: 10_000 });
  // Started again, the app has no account: the deletion really happened.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Chess by me' })).toBeVisible();
});

test('db closed - a game pasted afterwards is analysed and saved', async ({ page }) => {
  await seedAndLoad(page, '/games');
  await closeDatabase(page);
  await inApp(page, '/search');
  await page
    .getByRole('form', { name: 'Review any game' })
    .getByRole('textbox')
    .fill('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 *');
  await page
    .getByRole('form', { name: 'Review any game' })
    .getByRole('button', { name: 'Review' })
    .click();
  await expect(page.locator('#review-panel')).toContainText(/Drag a piece|didn.t finish/, {
    timeout: 120_000,
  });
  await expect(page.locator('#review-panel')).toContainText('Drag a piece');
  await expect(page.getByText("Couldn't save on this device")).toHaveCount(0);
  const saved = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const open = indexedDB.open('chessbyme');
        open.onsuccess = () => {
          const count = open.result.transaction('analyses').objectStore('analyses').count();
          count.onsuccess = () => resolve(count.result);
        };
      }),
  );
  expect(saved).toBe(1);
});

test('db closed while the app reads it at the start - never says that the browser blocks saving', async ({
  page,
}) => {
  // Keeps the storage busy from before the app starts, so its first read is still waiting when
  // the database is closed: what a slow machine does now and then, here every time.
  await page.addInitScript(() => {
    if (location.pathname.startsWith('/dev/')) return;
    const open = indexedDB.open('chessbyme');
    open.onsuccess = () => {
      const kv = open.result.transaction('kv', 'readwrite').objectStore('kv');
      const hold = () => {
        kv.get('none').onsuccess = hold;
      };
      hold();
    };
  });
  await seed(page, '/settings');
  await expect(page.getByRole('link', { name: /Lichess.*ni5hu/ })).toHaveCount(0);
  await closeDatabase(page);
  // Opened again, the database is empty: the app starts over, as on a first visit.
  await inApp(page, '/');
  await expect(
    page.getByRole('heading', { level: 1, name: 'See where every game was won and lost.' }),
  ).toBeVisible({ timeout: 10_000 });
});

/** After the close, the browser refuses to open the database again (storage blocked or broken). */
async function refuseDatabase(page: Page): Promise<void> {
  await page.evaluate(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('refused for the test', 'UnknownError');
    };
  });
}

test('db closed and refused - the review and Disconnect show the error state', async ({ page }) => {
  await seedAndLoad(page, '/games');
  await refuseDatabase(page);
  await closeDatabase(page);
  await inApp(page, `/review/${encodeURIComponent('lichess:LAGvRNey')}`);
  await expect(page.getByText("This page couldn't be shown")).toBeVisible({ timeout: 10_000 });

  await seedAndLoad(page, '/settings');
  await refuseDatabase(page);
  await closeDatabase(page);
  await page.getByRole('link', { name: /Lichess/ }).click();
  await page.getByRole('button', { name: 'Disconnect' }).click();
  await page.getByRole('button', { name: 'Disconnect and delete' }).click();
  await expect(page.getByText("This page couldn't be shown")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole('link', { name: 'Back to Home' })).toBeVisible();
});
