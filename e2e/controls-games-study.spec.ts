import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { seed, stepBar } from './support';
import { ALL, card, menuFree, openPuzzle } from './studySupport';

/**
 * My Games, Find a player and Study: the controls that had no test of their own (controls round,
 * 2026-12-09). The Analyze button of a game row, a game row of a player found on Board, a topic
 * row of the Study hub, and the Close button of the puzzle's shortcuts list.
 */
const CORS = { 'access-control-allow-origin': '*' };

test('games controls - Analyze on a row starts that game’s analysis, there on the list', async ({
  page,
}) => {
  await page.route('https://lichess.org/**', (route) => route.abort());
  await seed(page, '/games');
  await page.getByRole('tab', { name: 'Bullet' }).click();
  const list = page.locator('#games-list');
  await expect(list.getByRole('link')).toHaveCount(1);
  const analyze = list.getByRole('button', { name: /^Analyze / });
  await expect(analyze).toHaveText('Analyze');
  await analyze.click();
  // The same button, now the progress of the run: it cannot be pressed twice.
  const running = list.locator('button[data-running]');
  await expect(running).toBeVisible({ timeout: 60_000 });
  await expect(running).toBeDisabled();
  await expect(running).toHaveText(/^\d+%$/);
  // Still on the list: the analysis runs without opening the review.
  await expect(page).toHaveURL(/\/games$/);
});

test('board controls - Find a player: a game of the player found opens its review', async ({
  page,
}) => {
  const pgn = readFileSync(
    new URL('../fixtures/lichess-HKl8S22m/game.pgn', import.meta.url),
    'utf8',
  );
  await page.route('**/engines/**', (route) => route.abort()); // no analysis needed here
  await page.route('https://lichess.org/**', (route) => {
    const url = route.request().url();
    if (url.includes('/api/player/autocomplete'))
      return route.fulfill({ json: { result: [{ name: 'BoardPlayer' }] }, headers: CORS });
    if (url.includes('/api/games/user/BoardPlayer'))
      return route.fulfill({
        contentType: 'application/x-ndjson',
        headers: CORS,
        body: `${JSON.stringify({
          id: 'Found001',
          createdAt: Date.UTC(2026, 10, 20),
          variant: 'standard',
          rated: true,
          status: 'resign',
          pgn,
        })}\n`,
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
  await page.getByRole('searchbox').fill('boardplayer');
  await page.getByRole('button', { name: /BoardPlayer/ }).click();
  await expect(page.getByRole('heading', { name: 'Lichess · BoardPlayer' })).toBeVisible();

  const row = page.getByRole('main').getByRole('link', { name: /ni5hu|raphapap/ });
  await expect(row).toHaveCount(1);
  await row.click();
  await expect(page).toHaveURL(/\/review\/lichess(:|%3A)Found001$/);
  await stepBar(page).waitFor();
  await expect(page.getByText('raphapap').first()).toBeVisible();
});

test('study controls - a topic row opens that topic’s next puzzle and keeps to the topic', async ({
  page,
}) => {
  await seed(page, '/study', ALL);
  await menuFree(page)
    .getByRole('link', { name: /^Middlegame 2 puzzles left/ })
    .click();
  await expect(page).toHaveURL(/\/study\/lichess(:|%3A)f6WkG3uO%2333\?topic=middlegame$/);
  await card(page).waitFor();
  // The title counts within the topic: the first of its two.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Middlegame\s*·\s*1 of 2$/);
});

test('study controls - the Close button of the puzzle’s shortcuts list closes it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 820 });
  await openPuzzle(page);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('?');
  const help = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(help).toBeVisible();
  await help.getByRole('button', { name: 'Close' }).click();
  await expect(help).toBeHidden();
  // The puzzle is as it was: its Hint is still there to ask for.
  await expect(page.getByRole('button', { name: 'Hint' })).toBeVisible();
});
