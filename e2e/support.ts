import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * The step bar of the review (and of the Analysis board). It is drawn with the review itself, so
 * waiting for it, not for a title, is the sign the review is there: a title can still be the one
 * of the screen before for a moment, and keys pressed then are lost (2026-12-08).
 */
export const stepBar = (page: Page): Locator =>
  page.getByRole('navigation', { name: 'Step through the game' });

/**
 * Fills the app's storage with the fixtures as the Lichess account of the fixture games
 * (dev/seed), with the analyses of `analyzed` saved, then opens `go`. `paused` is the move the
 * user left LAGvRNey at (16 unless given).
 */
export async function seed(
  page: Page,
  go: string,
  analyzed = 'LAGvRNey',
  paused?: number,
): Promise<void> {
  const left = paused === undefined ? '' : `&paused=${paused}`;
  await page.goto(`/dev/seed/?analyzed=${analyzed}${left}&go=${encodeURIComponent(go)}`);
  await page.waitForURL((url) => !url.pathname.startsWith('/dev/'));
  if (go.startsWith('/review/')) await stepBar(page).waitFor();
  else await page.locator('h1').first().waitFor();
}

/**
 * Collects the requests the page sends to any site other than the app's own (the config's
 * baseURL, so the suite also runs on another port).
 */
export function outsideRequests(page: Page): string[] {
  const own = test.info().project.use.baseURL ?? 'http://localhost:5317';
  const seen: string[] = [];
  page.on('request', (request) => {
    if (!request.url().startsWith(own)) seen.push(request.url());
  });
  return seen;
}

/** How many analyses of `gameId` are saved on the device. */
export function savedAnalyses(page: Page, gameId: string): Promise<number> {
  return page.evaluate(
    (id) =>
      new Promise<number>((resolve) => {
        const open = indexedDB.open('chessbyme');
        open.onsuccess = () => {
          const count = open.result.transaction('analyses').objectStore('analyses').count(id);
          count.onsuccess = () => resolve(count.result);
        };
      }),
    gameId,
  );
}

/**
 * Picks `option` in a row's choice list (ChoiceList.tsx, the app's own list since 2026-12-06):
 * opens it from its row, then taps the choice.
 */
export async function choose(list: Locator, option: string): Promise<void> {
  await list.click();
  await list.page().getByRole('option', { name: option, exact: true }).click();
  await expect(list.page().getByRole('listbox')).toHaveCount(0);
}
