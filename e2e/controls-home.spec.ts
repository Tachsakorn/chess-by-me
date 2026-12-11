import { expect, test, type Page } from '@playwright/test';
import { seed } from './support';

/**
 * Home: the controls that had no test of their own (controls round, 2026-12-09). See all, a row
 * of Recent games, the other two forms of Continue's button, and the ratings switch of someone
 * with both sites connected.
 */
const REVIEW = /\/review\/lichess(:|%3A)/;

/** Neither site answers: Home shows what is saved, and nothing here waits on the network. */
async function offline(page: Page): Promise<void> {
  await page.route('https://lichess.org/**', (route) => route.abort());
  await page.route('https://api.chess.com/**', (route) => route.abort());
}

test('home controls - See all opens My Games', async ({ page }) => {
  await offline(page);
  await seed(page, '/');
  await page.getByRole('link', { name: 'See all games' }).click();
  await expect(page).toHaveURL(/\/games$/);
  await expect(page.getByRole('heading', { level: 1, name: 'My Games' })).toBeVisible();
});

test('home controls - a row of Recent games opens that game’s review', async ({ page }) => {
  await offline(page);
  await seed(page, '/');
  const recent = page.locator('section').filter({
    has: page.getByRole('heading', { name: 'Recent games' }),
  });
  // The three fixture games, the newest first; the blitz win over HlalVLSI is one of them.
  await expect(recent.getByRole('listitem')).toHaveCount(3);
  await recent.getByRole('link', { name: /vs HlalVLSI/ }).click();
  await expect(page).toHaveURL(REVIEW);
  await expect(page.getByRole('heading', { level: 1, name: 'Game Review' })).toBeVisible();
  // That game, not the one Continue offers: HlalVLSI is one of its two players.
  await expect(page.getByText('HlalVLSI').first()).toBeVisible();
});

test('home controls - a review read to the end: Open review starts it from the first move', async ({
  page,
}) => {
  await offline(page);
  // No move left at: the newest analysed game is offered again, from the start.
  await seed(page, '/', 'LAGvRNey', 0);
  const group = page.getByRole('region', { name: 'Continue' });
  await expect(group.getByRole('link', { name: 'Continue review' })).toHaveCount(0);
  await group.getByRole('link', { name: 'Open review' }).click();
  await expect(page).toHaveURL(REVIEW);
  await expect(page.getByRole('button', { name: 'Previous move' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeEnabled();
});

test('home controls - no game analysed yet: Analyze opens the newest game’s review', async ({
  page,
}) => {
  await offline(page);
  // The engine is not needed to see where the button goes.
  await page.route('**/engines/**', (route) => route.abort());
  await seed(page, '/', 'none', 0);
  const group = page.getByRole('region', { name: 'Continue' });
  await expect(group.getByText('Not analyzed yet')).toBeVisible();
  await group.getByRole('link', { name: 'Analyze' }).click();
  await expect(page).toHaveURL(REVIEW);
  await expect(page.getByRole('heading', { level: 1, name: 'Game Review' })).toBeVisible();
});

test('home controls - both sites connected: the ratings bar and the line under it switch the site', async ({
  page,
}) => {
  await offline(page);
  await seed(page, '/');
  await page.evaluate(async () => {
    const MODULE = '/src/data/local.ts';
    const { local } = (await import(MODULE)) as {
      local: { setAccounts(accounts: unknown): Promise<void> };
    };
    await local.setAccounts({ lichess: 'ni5hu', chesscom: 'TestPlayer', primary: 'lichess' });
  });
  await page.reload();
  const lichess = page.getByRole('region', { name: 'Your Lichess ratings' });
  const chesscom = page.getByRole('region', { name: 'Your Chess.com ratings' });
  await expect(lichess).toBeVisible();
  await expect(chesscom).toHaveCount(0);

  // The button laid over the bar (the one for the keyboard and screen readers).
  await page.getByRole('button', { name: 'Your Lichess ratings. Tap to show Chess.com.' }).click();
  await expect(chesscom).toBeVisible();
  await expect(lichess).toHaveCount(0);
  await expect(page.getByText(/^Chess\.com\s*· TestPlayer/)).toBeVisible();

  // The choice is kept for the next visit.
  await page.reload();
  await expect(chesscom).toBeVisible();

  // The line under the bar switches too.
  await page.getByText(/^Chess\.com\s*· TestPlayer/).click();
  await expect(lichess).toBeVisible();
  await expect(page.getByText(/^Lichess\s*· ni5hu/)).toBeVisible();
});
