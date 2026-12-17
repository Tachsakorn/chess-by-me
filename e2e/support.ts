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
 *
 * `background`: the background analysis switch the seed stores (R4). On by default since Task 7,
 * so the suite stores it off, unless it is run with CBM_BACKGROUND=on (the whole suite once as a
 * reader gets it); 'unset' stores nothing, for the tests of the default.
 */
export async function seed(
  page: Page,
  go: string,
  analyzed = 'LAGvRNey',
  paused?: number,
  background: 'on' | 'off' | 'unset' = process.env.CBM_BACKGROUND === 'on' ? 'on' : 'off',
): Promise<void> {
  const left = paused === undefined ? '' : `&paused=${paused}`;
  const bg = background === 'unset' ? '' : `&bg=${background}`;
  await page.goto(`/dev/seed/?analyzed=${analyzed}${left}${bg}&go=${encodeURIComponent(go)}`);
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

/**
 * A stand-in battery and Data Saver for this page (R4 Task 8): `navigator.getBattery()` and
 * `navigator.connection` answer with these values; `setPower` changes them and fires the
 * browser's events. Call before the page opens.
 */
export async function standInPower(
  page: Page,
  power: { level: number; charging: boolean; saveData?: boolean },
): Promise<void> {
  await page.addInitScript((start) => {
    const battery = Object.assign(new EventTarget(), {
      level: start.level,
      charging: start.charging,
    });
    const connection = Object.assign(new EventTarget(), { saveData: start.saveData ?? false });
    (window as unknown as { __power: unknown }).__power = {
      set(change: { level?: number; charging?: boolean; saveData?: boolean }) {
        if (change.level !== undefined) {
          battery.level = change.level;
          battery.dispatchEvent(new Event('levelchange'));
        }
        if (change.charging !== undefined) {
          battery.charging = change.charging;
          battery.dispatchEvent(new Event('chargingchange'));
        }
        if (change.saveData !== undefined) {
          connection.saveData = change.saveData;
          connection.dispatchEvent(new Event('change'));
        }
      },
    };
    Object.defineProperty(Navigator.prototype, 'getBattery', {
      value: () => Promise.resolve(battery),
      configurable: true,
    });
    Object.defineProperty(Navigator.prototype, 'connection', {
      get: () => connection,
      configurable: true,
    });
  }, power);
}

/** Changes the stand-in battery or Data Saver of `standInPower`. */
export function setPower(
  page: Page,
  change: { level?: number; charging?: boolean; saveData?: boolean },
): Promise<void> {
  return page.evaluate((value) => {
    (window as unknown as { __power: { set(v: unknown): void } }).__power.set(value);
  }, change);
}
