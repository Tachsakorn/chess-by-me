import { expect, test } from '@playwright/test';
import { seed } from './support';

type Local = typeof import('../src/data/local');
type Pgn = typeof import('../src/data/pgn');
/** Variables, so TypeScript leaves the paths alone: they are the dev server's, read in the page. */
const LOCAL_PATH = '/src/data/local.ts';
const PGN_PATH = '/src/data/pgn.ts';

/**
 * A side that made no move has no accuracy to show (Fable review A1-07, owner 1.1 round 2): a
 * dash on the review screen, in My Games and on Home's Continue card; the side that moved keeps
 * its number.
 */
test('accuracy - a dash for the side that made no move, on the review screen and in Games › Opened', async ({
  page,
}) => {
  await seed(page, '/search');
  const sheet = page.getByRole('form', { name: 'Review any game' });
  // White moved once and Black resigned without a move.
  await sheet
    .getByRole('textbox')
    .fill('[White "Mover"]\n[Black "Resigner"]\n[Result "1-0"]\n\n1. e4 1-0');
  await sheet.getByRole('button', { name: 'Review' }).click();
  await page.waitForURL(/\/review\//);

  // Review screen, Summary tab.
  await page.getByRole('tab', { name: 'Summary' }).click();
  // One line (UX review 2026-12-11): "Accuracy  Mover 91.2  Resigner —".
  const summary = page.locator('#review-panel');
  const white = summary.getByText('Mover', { exact: true }).locator('xpath=following-sibling::span[1]');
  const black = summary
    .getByText('Resigner', { exact: true })
    .locator('xpath=following-sibling::span[1]');
  await expect(white).toHaveText(/^\d+\.\d$/, { timeout: 60_000 });
  await expect(black).toHaveText('—');

  // Games › Opened: both accuracies of a game of other players.
  await page.goto('/games');
  await page.getByRole('tab', { name: 'Opened' }).click();
  await expect(page.getByRole('link', { name: /Mover – Resigner/ })).toBeVisible();
  await expect(page.getByText(/^W \d+\.\d · B —$/)).toBeVisible();
});

test("accuracy - a dash on Home's Continue card and in the account's games", async ({ page }) => {
  // The account ni5hu with one game only: ni5hu (Black) resigned before making a move.
  // Seeded, then a development page that does not run the app, so nothing navigates meanwhile.
  await page.goto(`/dev/seed/?empty=1&go=${encodeURIComponent('/dev/badges/')}`);
  await page.waitForURL('**/dev/badges/');
  const id = await page.evaluate(
    async (paths) => {
      const { local, ownerKey } = (await import(paths.local)) as Local;
      const { gameFromPgn } = (await import(paths.pgn)) as Pgn;
      const game = gameFromPgn(
        '[White "Mover"]\n[Black "ni5hu"]\n[Result "1-0"]\n[UTCDate "2026.11.16"]\n[UTCTime "10:00:00"]\n\n1. e4 1-0',
        { source: 'lichess', id: 'lichess:noMoves01' },
      )!;
      await local.putGames([game], ownerKey('lichess', 'ni5hu'));
      return game.id;
    },
    { local: LOCAL_PATH, pgn: PGN_PATH },
  );

  // Analysed on opening: the dash is checked once White's number is there (a dash also shows
  // while the analysis runs).
  await page.goto(`/review/${encodeURIComponent(id)}`);
  await page.getByRole('tab', { name: 'Summary' }).click();
  const accuracyOf = (name: string) =>
    page
      .locator('#review-panel')
      .getByText(name, { exact: true })
      .locator('xpath=following-sibling::span[1]');
  await expect(accuracyOf('Mover')).toHaveText(/^\d+\.\d$/, { timeout: 60_000 });
  await expect(accuracyOf('ni5hu')).toHaveText('—');

  // My Games: the user's own accuracy, which is the dash.
  await page.goto('/games');
  await expect(page.getByRole('link', { name: /Mover/ }).first()).toBeVisible();
  await expect(page.getByText('— accuracy', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Analyze/ })).toHaveCount(0);

  // Home: the Continue card, the newest analysed game: White's figure in Mover's cell, the dash
  // in the user's ("You", Black).
  await page.goto('/');
  const cells = page.getByRole('region', { name: 'Continue' }).locator('dl > div');
  await expect(cells.nth(0)).toHaveText(/^Mover\s*\d+\.\d$/);
  await expect(cells.nth(1)).toHaveText(/^You\s*—$/);
});
