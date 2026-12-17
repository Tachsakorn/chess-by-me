import { expect, test } from '@playwright/test';
import { seed } from './support';
import { ALL, menuFree, changeSavedAnalysis, type Local } from './studySupport';

/** Study: the Study hub: the next puzzle, the topics and every state (split from study.spec.ts, test-speed round 2026-12-08). */

test('study - results are kept on the device', async ({ page }) => {
  // A development page that does not open the app's storage, so nothing holds the database.
  await page.goto('/dev/badges/');
  const result = await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase('chessbyme');
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
    const MODULE_PATH = '/src/data/local.ts'; // a page address, not a file for the type checker
    const { local } = (await import(MODULE_PATH)) as Local;
    const empty = await local.getStudyResults();
    await local.setStudyResult('lichess:a#11', { result: 'failed', at: 1, tries: 2 });
    const one = await local.getStudyResults();
    await local.setStudyResult('lichess:b#3', { result: 'solved', at: 2, tries: 1, hint: true });
    await local.setStudyResult('lichess:a#11', { result: 'solved', at: 3, tries: 3 });
    const two = await local.getStudyResults();
    await local.clearAll();
    const cleared = await local.getStudyResults();
    return { empty, one, two, cleared };
  });
  expect(result.empty).toEqual({});
  expect(result.one).toEqual({ 'lichess:a#11': { result: 'failed', at: 1, tries: 2 } });
  expect(result.two).toEqual({
    'lichess:a#11': { result: 'solved', at: 3, tries: 3 },
    'lichess:b#3': { result: 'solved', at: 2, tries: 1, hint: true },
  });
  expect(result.cleared).toEqual({});
});

test('study - the menu has five items and Study opens /study', async ({ page }) => {
  await seed(page, '/');
  const bar = page.getByRole('navigation', { name: 'Main menu' });
  await expect(bar.getByRole('link')).toHaveText(['Home', 'Games', 'Study', 'Mirror', 'Board']);
  await bar.getByRole('link', { name: 'Study' }).click();
  await expect(page).toHaveURL(/\/study$/);
  await expect(bar.getByRole('link', { name: 'Study' })).toHaveAttribute('aria-current', 'page');
});

test.describe('1280x820', () => {
  test.use({ viewport: { width: 1280, height: 820 } });

  test('study - the side rail has Study, chosen on /study', async ({ page }) => {
    await seed(page, '/study');
    const rail = page.locator('nav[aria-label="Main menu"]').filter({ visible: true });
    // The app's icon opens the rail (owner, 2026-12-08), then the five places.
    await expect(rail.getByRole('link')).toHaveCount(6);
    await expect(rail.getByRole('link').first()).toHaveAccessibleName('Chess by me');
    await expect(rail.getByRole('link').filter({ hasText: /\S/ })).toHaveText([
      'Home',
      'Games',
      'Study',
      'Mirror',
      'Board',
    ]);
    await expect(rail.getByRole('link', { name: 'Study' })).toHaveAttribute('aria-current', 'page');
  });
});

test('study - /courses opens Study', async ({ page }) => {
  await seed(page, '/courses');
  await expect(page).toHaveURL(/\/study$/);
});

test('study - the hub: the next puzzle, then the topics with what is left', async ({ page }) => {
  await seed(page, '/study', ALL);
  const main = menuFree(page);
  // The first puzzle of the fixtures (select.test.ts): slow games first, 15. in f6WkG3uO.
  await expect(main.getByText('Find a better move for White')).toBeVisible();
  await expect(main.getByText('From your blitz game vs HlalVLSI')).toBeVisible();
  await expect(main.getByRole('link', { name: /^Start/ })).toHaveAttribute(
    'href',
    '/study/lichess%3Af6WkG3uO%2315',
  );
  // A topic row carries its topic in the address: Next and Skip keep to it there.
  await expect(main.getByRole('link', { name: /^Opening 3 puzzles left/ })).toHaveAttribute(
    'href',
    '/study/lichess%3Af6WkG3uO%2315?topic=opening',
  );
  await expect(main.getByRole('link', { name: /^Middlegame 2 puzzles left/ })).toHaveAttribute(
    'href',
    '/study/lichess%3Af6WkG3uO%2333?topic=middlegame',
  );
  // No puzzles in these topics: shown, not tappable.
  for (const name of ['Endgame', 'Tactics']) {
    await expect(main.getByRole('link', { name: new RegExp(name) })).toHaveCount(0);
    await expect(main.getByText(name, { exact: true })).toBeVisible();
  }
  await expect(main.getByText('None yet')).toHaveCount(2);
  await expect(main.getByText('5 puzzles from 3 analyzed games')).toBeVisible();
});

test('study - a solved puzzle is left out of the next one and the counts', async ({ page }) => {
  await seed(page, '/study', ALL);
  await page.evaluate(async () => {
    const MODULE_PATH = '/src/data/local.ts';
    const { local } = (await import(MODULE_PATH)) as Local;
    await local.setStudyResult('lichess:f6WkG3uO#15', { result: 'solved', at: 1, tries: 1 });
    await local.setStudyResult('lichess:HKl8S22m#3', { result: 'failed', at: 2, tries: 2 });
  });
  await page.reload();
  const main = menuFree(page);
  // The blitz game's 17. comes next; in Opening, HKl8S22m#3 was failed, so the untried 6. of
  // HKl8S22m (ply 11) comes before it.
  await expect(main.getByRole('link', { name: /^Start/ })).toHaveAttribute(
    'href',
    '/study/lichess%3Af6WkG3uO%2333',
  );
  await expect(main.getByRole('link', { name: /^Opening 2 puzzles left/ })).toHaveAttribute(
    'href',
    '/study/lichess%3AHKl8S22m%2311?topic=opening',
  );
});

test('study - analysed games with no clear mistakes: say so, and go to Games', async ({
  page,
}) => {
  await seed(page, '/study', 'LAGvRNey');
  await expect(page.getByText('No clear mistakes yet')).toBeVisible();
  await page.getByRole('link', { name: 'Go to Games' }).click();
  await expect(page).toHaveURL(/\/games$/);
});

test('study - no analysed games: the course starts here', async ({ page }) => {
  await seed(page, '/study', '');
  await expect(page.getByText('Analyze a game first', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Go to Games' }).click();
  await expect(page).toHaveURL(/\/games$/);
});

test('study - an account with no games: the course starts here', async ({ page }) => {
  await page.goto(`/dev/seed/?empty=1&go=${encodeURIComponent('/study')}`);
  await expect(page.getByText('Analyze a game first', { exact: true })).toBeVisible();
});

test('study - when the device cannot be read, Try again reads it again', async ({ page }) => {
  await seed(page, '/', ALL);
  // Reading the saved analyses fails until the test lets it through.
  await page.addInitScript(() => {
    const w = window as unknown as { failStudy?: boolean };
    w.failStudy = true;
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function (this: IDBObjectStore, key: IDBValidKey) {
      if (w.failStudy && this.name === 'analyses') throw new Error('test: cannot read');
      return get.call(this, key);
    };
  });
  await page.goto('/study');
  await expect(page.getByRole('alert')).toContainText("Your puzzles couldn't be read");
  await page.evaluate(() => {
    (window as unknown as { failStudy?: boolean }).failStudy = false;
  });
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('Find a better move for White')).toBeVisible();
});

test('study - a damaged saved analysis is skipped and the rest are shown', async ({ page }) => {
  await seed(page, '/', ALL);
  // HKl8S22m's analysis loses its move reviews.
  await changeSavedAnalysis(page, 'lichess:HKl8S22m', 'no-moves');
  await page.goto('/study');
  const main = menuFree(page);
  await expect(main.getByText('2 puzzles from 2 analyzed games')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(main.getByRole('link', { name: /^Start/ })).toHaveAttribute(
    'href',
    '/study/lichess%3Af6WkG3uO%2315',
  );
  // Only f6WkG3uO's two puzzles: one in Opening, one in Middlegame.
  await expect(main.getByRole('link', { name: /^Opening 1 puzzle left/ })).toBeVisible();
  await expect(main.getByRole('link', { name: /^Middlegame 1 puzzle left/ })).toBeVisible();
});

test('study - only analyses of an older version: say they need updating in Game Review', async ({
  page,
}) => {
  await seed(page, '/', 'f6WkG3uO');
  await changeSavedAnalysis(page, 'lichess:f6WkG3uO', 'older-rules');
  await page.goto('/study');
  const main = menuFree(page);
  await expect(main.getByText('Your analyses need updating', { exact: true })).toBeVisible();
  await expect(
    main.getByText(
      'They were made by an older version of the app. Open a game in Game Review to update it, and its puzzles appear here.',
    ),
  ).toBeVisible();
  await expect(main.getByText('Analyze a game first')).toHaveCount(0);
  await main.getByRole('link', { name: 'Go to Games' }).click();
  await expect(page).toHaveURL(/\/games$/);
});

test('study - no mistakes in the current analyses, older ones beside them: say how many to update', async ({
  page,
}) => {
  await seed(page, '/', 'f6WkG3uO,HKl8S22m');
  await changeSavedAnalysis(page, 'lichess:f6WkG3uO', 'no-mistakes');
  await changeSavedAnalysis(page, 'lichess:HKl8S22m', 'older-rules');
  await page.goto('/study');
  const main = menuFree(page);
  await expect(main.getByText('No clear mistakes yet', { exact: true })).toBeVisible();
  await expect(
    main.getByText(/1 analyzed game needs updating: open it in Game Review\.$/),
  ).toBeVisible();
});

test('study - analyses of an older version beside current ones: a line says how many', async ({
  page,
}) => {
  await seed(page, '/', ALL);
  await changeSavedAnalysis(page, 'lichess:HKl8S22m', 'older-rules');
  await page.goto('/study');
  const main = menuFree(page);
  await expect(main.getByText(/^2 puzzles from 2 analyzed games/)).toBeVisible();
  await expect(
    main.getByText(/1 analyzed game needs updating: open it in Game Review\.$/),
  ).toBeVisible();
  await expect(main.getByRole('link', { name: /^Start/ })).toBeVisible();
  // Without one of an older version, no such line.
  await seed(page, '/study', ALL);
  await expect(main.getByText('5 puzzles from 3 analyzed games')).toBeVisible();
  await expect(main.getByText(/need(s)? updating/)).toHaveCount(0);
});

test('study - every puzzle solved: say so, and the topics are not tappable', async ({ page }) => {
  await seed(page, '/study', ALL);
  await page.evaluate(async () => {
    const MODULE_PATH = '/src/data/local.ts';
    const { local } = (await import(MODULE_PATH)) as Local;
    for (const id of ['f6WkG3uO#15', 'f6WkG3uO#33', 'HKl8S22m#3', 'HKl8S22m#11', 'HKl8S22m#27']) {
      await local.setStudyResult(`lichess:${id}`, { result: 'solved', at: 1, tries: 1 });
    }
  });
  await page.reload();
  const main = menuFree(page);
  await expect(main.getByText('Every puzzle solved')).toBeVisible();
  // No "Next puzzle" heading when there is none left.
  await expect(main.getByRole('heading', { name: 'Next puzzle' })).toHaveCount(0);
  await expect(main.getByText('All solved')).toHaveCount(2);
  await expect(main.getByRole('link', { name: /Opening|Middlegame/ })).toHaveCount(0);
  await main.getByRole('link', { name: 'Go to Games' }).click();
  await expect(page).toHaveURL(/\/games$/);
});

test('study - the hub keeps an index of the puzzles and lists from it, without reading analyses', async ({
  page,
}) => {
  // R4 Task 5: the first open reads the analyses once and keeps their puzzles in `study:index`.
  await seed(page, '/study', ALL);
  const main = menuFree(page);
  await expect(main.getByText('5 puzzles from 3 analyzed games')).toBeVisible();
  const indexed = await page.evaluate(async () => {
    const MODULE_PATH = '/src/data/local.ts';
    const { local } = (await import(MODULE_PATH)) as Local;
    return Object.keys((await local.getStudyIndex()).entries).sort();
  });
  expect(indexed).toEqual(['lichess:HKl8S22m', 'lichess:LAGvRNey', 'lichess:f6WkG3uO']);

  // One analysis deleted (its index entry kept), and every read of an analysis now fails.
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('chessbyme');
        open.onsuccess = () => {
          const tx = open.result.transaction('analyses', 'readwrite');
          tx.objectStore('analyses').delete('lichess:f6WkG3uO');
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
  await page.addInitScript(() => {
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function (this: IDBObjectStore, key: IDBValidKey) {
      if (this.name === 'analyses') throw new Error('test: an analysis was read');
      return get.call(this, key);
    };
  });
  await page.reload();
  // The same list, from the index alone.
  await expect(main.getByText('5 puzzles from 3 analyzed games')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(main.getByRole('link', { name: /^Start/ })).toHaveAttribute(
    'href',
    '/study/lichess%3Af6WkG3uO%2315',
  );
});
