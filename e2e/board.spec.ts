import { expect, test } from '@playwright/test';
import { seed } from './support';

/**
 * Board (Walnut + Forest, 2026-12-01, drawing 8C): every control on the page does something.
 * Review any game: a PGN opens the review. Analysis board: opens the analysis board. Find a
 * player: the player search, then back to Board. No Mirror row (the tab bar has Mirror).
 */
const CORS = { 'Access-Control-Allow-Origin': '*' };

test('board - a PGN in Review any game opens its review', async ({ page }) => {
  await seed(page, '/search');
  const form = page.getByRole('form', { name: 'Review any game' });
  const button = form.getByRole('button', { name: 'Review game' });
  await expect(button).toBeDisabled();
  await form
    .getByRole('textbox', { name: 'Game link or PGN' })
    .fill('[White "Board White"]\n[Black "Board Black"]\n\n1. e4 e5 2. Nf3 Nc6 *');
  await button.click();
  await page.waitForURL(/\/review\//);
  await expect(page.getByText('Board White')).toBeVisible();
});

test('board - Enter in the field reviews, the same as the button', async ({ page }) => {
  await seed(page, '/search');
  const field = page.getByRole('textbox', { name: 'Game link or PGN' });
  await field.fill('1. d4 d5 2. c4 *');
  await field.press('Enter');
  await page.waitForURL(/\/review\//);
});

test('board - Analysis board opens the analysis board; no Mirror row on Board', async ({
  page,
}) => {
  await seed(page, '/search');
  await expect(page.getByRole('button', { name: /Play your Mirror/ })).toHaveCount(0);
  await page.getByRole('button', { name: /Analysis board/ }).click();
  await expect(page).toHaveURL(/\/analysis/);
});

test('board - Find a player searches players, opens one, and Back returns to Board', async ({
  page,
}) => {
  // Every Lichess request answered here: the real site may ask to wait (429) after many runs, and
  // the app then holds back its Lichess requests, the search too.
  await page.route('https://lichess.org/**', (route) => {
    const url = route.request().url();
    if (url.includes('/api/player/autocomplete'))
      return route.fulfill({
        json: { result: [{ name: 'BoardPlayer', title: 'GM' }] },
        headers: CORS,
      });
    if (url.includes('/api/games/user/'))
      return route.fulfill({ contentType: 'application/x-ndjson', body: '', headers: CORS });
    return route.fulfill({ json: { username: 'ni5hu', perfs: {} }, headers: CORS });
  });
  await page.route('https://api.chess.com/pub/player/**', (route) =>
    route.fulfill({ status: 404, headers: CORS }),
  );
  await seed(page, '/search');
  await page.getByRole('button', { name: /Find a player/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Find a player');
  const search = page.getByRole('searchbox');
  await expect(search).toBeFocused();
  await search.fill('boardplayer');
  await page.getByRole('button', { name: /BoardPlayer/ }).click();
  await expect(page.getByText(/BoardPlayer/).first()).toBeVisible();

  // Back: to the list of players, then to Board.
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('button', { name: /BoardPlayer/ })).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Board');
  await expect(page.getByRole('form', { name: 'Review any game' })).toBeVisible();
});

test('board - Recently reviewed lists the game last opened, and opens it', async ({ page }) => {
  // The seed leaves LAGvRNey open at move 16.
  await seed(page, '/search');
  const recent = page.getByRole('heading', { name: 'Recently reviewed' });
  await expect(recent).toBeVisible();
  await page.getByRole('link', { name: /EricRosen – ni5hu/ }).click();
  await expect(page).toHaveURL(/\/review\/lichess%3ALAGvRNey/);
});
