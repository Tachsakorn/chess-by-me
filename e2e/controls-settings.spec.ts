import { expect, test, type Page } from '@playwright/test';
import { SOURCE_CODE_URL } from '../src/ui/app/config';
import { seed } from './support';

/**
 * Settings, Connect, Privacy and the licences page: the controls that had no test of their own
 * (controls round, 2026-12-09). The Chess.com account row, the Licenses row, Back on each page
 * under Settings, the two link rows of the licences page, Cancel of "Clear saved data", the mail
 * link, Contact, the site choice of Connect and its "Paste a PGN instead".
 */
async function offline(page: Page): Promise<void> {
  await page.route('https://lichess.org/**', (route) => route.abort());
  await page.route('https://api.chess.com/**', (route) => route.abort());
}

/** How many games are saved on the device. */
const savedGames = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const open = indexedDB.open('chessbyme');
        open.onsuccess = () => {
          const count = open.result.transaction('games').objectStore('games').count();
          count.onsuccess = () => {
            open.result.close();
            resolve(count.result);
          };
        };
      }),
  );

test('settings controls - the Chess.com row opens Connect on Chess.com, and Back returns', async ({
  page,
}) => {
  await offline(page);
  await seed(page, '/settings');
  await page.getByRole('link', { name: /Chess\.com/ }).click();
  await expect(page).toHaveURL(/\/connect\?site=chesscom$/);
  await expect(page.getByRole('radio', { name: 'Chess.com' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(page.getByRole('textbox', { name: 'Chess.com username' })).toBeVisible();
  // Nothing connected on this site: no Disconnect here.
  await expect(page.getByRole('button', { name: 'Disconnect' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
});

test('settings controls - Licenses and Privacy open their pages, and Back returns to Settings', async ({
  page,
}) => {
  await offline(page);
  await seed(page, '/settings');
  for (const [row, path, title] of [
    ['Open-source licenses', '/settings/licenses', 'Open-source licenses'],
    ['Privacy', '/settings/privacy', 'Privacy'],
  ] as const) {
    await page.getByRole('link', { name: row }).click();
    await expect.poll(() => new URL(page.url()).pathname, row).toBe(path);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await page.getByRole('button', { name: 'Back' }).click();
    await expect.poll(() => new URL(page.url()).pathname, `${row}: Back`).toBe('/settings');
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  }
});

test('settings controls - Licenses: the notices row and the Source code row open in a new tab', async ({
  page,
  context,
}) => {
  // Neither is fetched for real: the notices file is written by the build, the code is on GitHub.
  await context.route('**/THIRD-PARTY-NOTICES.txt', (route) =>
    route.fulfill({ status: 200, contentType: 'text/plain', body: 'notices' }),
  );
  await context.route('https://github.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/plain', body: 'source' }),
  );
  await page.goto('/settings/licenses');
  // The repository's address from the app's own setting, so no name is written here (the public
  // export's scan, 2026-12-11).
  expect(SOURCE_CODE_URL).not.toBe('');
  const sourceCode = new RegExp(`^${SOURCE_CODE_URL.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}/?$`);
  for (const [name, address] of [
    ['Full license texts and notices', /\/THIRD-PARTY-NOTICES\.txt$/],
    ['Source code', sourceCode],
  ] as const) {
    const row = page.getByRole('link', { name });
    // A new tab that cannot reach back into the app.
    await expect(row).toHaveAttribute('rel', /noopener/);
    const opened = context.waitForEvent('page');
    await row.click();
    const tab = await opened;
    await tab.waitForLoadState();
    expect(tab.url(), name).toMatch(address);
    await tab.close();
  }
  // The app's own tab stayed where it was.
  await expect(page).toHaveURL(/\/settings\/licenses$/);
});

test('settings controls - Privacy: Cancel keeps everything, and the address is a mail link', async ({
  page,
}) => {
  await offline(page);
  await seed(page, '/settings/privacy');
  expect(await savedGames(page)).toBe(3);
  await page.getByRole('button', { name: 'Clear saved data' }).click();
  const ask = page.getByRole('alertdialog', { name: 'Clear everything saved?' });
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: 'Cancel' }).click();
  await expect(ask).toBeHidden();
  await expect(page).toHaveURL(/\/settings\/privacy$/);
  expect(await savedGames(page)).toBe(3);

  await expect(page.getByRole('link', { name: 'chessbyme.support@gmail.com' })).toHaveAttribute(
    'href',
    'mailto:chessbyme.support@gmail.com',
  );
});

test('settings controls - Contact us opens a mail to the app’s address, with the version', async ({
  page,
}) => {
  await offline(page);
  await seed(page, '/settings');
  // The row sets the page's address to a mailto: link; the browser reports where it was sent.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Page.enable');
  const asked: string[] = [];
  cdp.on('Page.frameRequestedNavigation', (event) => asked.push(event.url));
  await page.getByRole('button', { name: 'Contact' }).click();
  await expect.poll(() => asked).toHaveLength(1);
  const mail = new URL(asked[0]!);
  expect(mail.protocol).toBe('mailto:');
  expect(mail.pathname).toBe('chessbyme.support@gmail.com');
  expect(mail.searchParams.get('subject')).toBe('Chess by me feedback');
  const version = await page.getByText(/^\d+\.\d+\.\d+$/).textContent();
  expect(mail.searchParams.get('body')).toContain(`App version: ${version}`);
  // The app is still there.
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
});

test.describe('on an iPhone', () => {
  test.use({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
    hasTouch: true,
  });

  test('settings controls - Add to Home Screen: Back returns to Settings', async ({ page }) => {
    await page.goto('/settings');
    await page.getByRole('link', { name: 'Add to Home Screen' }).click();
    await expect(page).toHaveURL(/\/settings\/home-screen$/);
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  });
});

test('connect controls - Lichess / Chess.com changes whose username is asked, by tap and by arrow keys', async ({
  page,
}) => {
  await page.goto('/dev/seed/?none=1&go=%2Fconnect');
  await page.waitForURL(/\/connect$/);
  const lichess = page.getByRole('radio', { name: 'Lichess' });
  const chesscom = page.getByRole('radio', { name: 'Chess.com' });
  const field = page.getByRole('textbox');
  await expect(lichess).toHaveAttribute('aria-checked', 'true');
  await expect(field).toHaveAccessibleName('Lichess username');
  // No placeholder (UX review 2026-12-11): the label says what to type.
  await expect(field).not.toHaveAttribute('placeholder');

  await chesscom.click();
  await expect(chesscom).toHaveAttribute('aria-checked', 'true');
  await expect(lichess).toHaveAttribute('aria-checked', 'false');
  await expect(field).toHaveAccessibleName('Chess.com username');
  await expect(field).not.toHaveAttribute('placeholder');

  // The keyboard: the arrows move the choice, and the focus with it.
  await page.keyboard.press('ArrowLeft');
  await expect(lichess).toHaveAttribute('aria-checked', 'true');
  await expect(lichess).toBeFocused();
  await expect(field).toHaveAccessibleName('Lichess username');
  await page.keyboard.press('ArrowRight');
  await expect(chesscom).toHaveAttribute('aria-checked', 'true');
  await expect(chesscom).toBeFocused();
});

test('connect controls - the chosen site is the one asked for the name', async ({ page }) => {
  const asked: string[] = [];
  await page.route('https://api.chess.com/**', (route) => {
    asked.push(route.request().url());
    return route.fulfill({
      status: 404,
      headers: { 'access-control-allow-origin': '*' },
      contentType: 'application/json',
      body: '{"code":0,"message":"not found"}',
    });
  });
  await page.route('https://lichess.org/**', (route) => {
    asked.push(route.request().url());
    return route.abort();
  });
  await page.goto('/dev/seed/?none=1&go=%2Fconnect');
  await page.waitForURL(/\/connect$/);
  await page.getByRole('radio', { name: 'Chess.com' }).click();
  await page.getByRole('textbox').fill('NoSuchPlayer');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('alert')).toHaveText('No Chess.com player named “NoSuchPlayer”.');
  expect(asked.length).toBeGreaterThan(0);
  expect(asked.every((url) => url.startsWith('https://api.chess.com/'))).toBe(true);
});

test('connect controls - "Paste a PGN instead" opens Board with the review field ready', async ({
  page,
}) => {
  await page.goto('/dev/seed/?none=1&go=%2Fconnect');
  await page.waitForURL(/\/connect$/);
  await page.getByRole('link', { name: 'Paste a PGN instead' }).click();
  await expect(page).toHaveURL(/\/search$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Board' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Game link or PGN' })).toBeFocused();
});
