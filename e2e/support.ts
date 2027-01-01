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
 * For the tests that ask whether words fit a phone: gives the open page a font a phone could have.
 * Where one of the app's own named fonts (--font in tokens.css) is installed, as Segoe UI on the
 * owner's PC, nothing changes. A bare Linux has none of them and falls back to whatever it has,
 * often DejaVu Sans, about a quarter wider than any phone's font, so words that fit every phone
 * are cut there. It gets Arial instead (Liberation Sans on Linux, the same widths), which is a
 * little wider than Segoe UI, so the test is not easier for it. Call it again after a reload.
 */
export async function usePhoneFont(page: Page): Promise<void> {
  const font = await page.evaluate(() => {
    const context = document.createElement('canvas').getContext('2d')!;
    const width = (family: string) => {
      context.font = `40px ${family}`;
      return context.measureText('Open-source licenses, Game Review').width;
    };
    // Installed: the words are not as wide as in the fallback behind it, whichever that is.
    const installed = (name: string) =>
      ['monospace', 'serif'].every((back) => width(`'${name}', ${back}`) !== width(back));
    if (['-apple-system', 'SF Pro Text', 'Segoe UI', 'Roboto'].some(installed)) return 'own';
    return installed('Arial') ? 'Arial' : 'none';
  });
  expect(font, 'a phone-like font is installed (on Linux: fonts-liberation)').not.toBe('none');
  if (font !== 'own') await page.addStyleTag({ content: `:root { --font: ${font} !important }` });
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

/** One thing the page did: an animation started, ended or was started by a script, or a dialog closed. */
export interface Motion {
  what: 'start' | 'end' | 'script' | 'close';
  /** The CSS animation's name ('' for a script's and for a close). */
  name: string;
  tag: string;
  id: string;
  text: string;
  /** When a starting animation ends, in ms after its start (its delay and duration). */
  ends: number;
  /** Whether the element had chessground's `anim` class (a piece sliding between squares). */
  sliding: boolean;
  /** Whether the element was on a board marked as arriving. */
  arriving: boolean;
}

/**
 * Writes down every animation as the page runs it. Call it before the page opens, then read the
 * list with `motions`. A sheet rises in a quarter of a second: a test that asks the page what is
 * moving right now (getAnimations) finds nothing when the computer is slow to ask, although the
 * sheet did rise. The list keeps what happened, however late it is read.
 */
export async function recordMotion(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const seen: unknown[] = [];
    (window as unknown as { motionSeen: unknown[] }).motionSeen = seen;
    const note = (what: string, element: Element, name: string) => {
      const animation = element
        .getAnimations()
        .find((one) => (one as CSSAnimation).animationName === name);
      const timing = animation?.effect?.getComputedTiming();
      seen.push({
        what,
        name,
        tag: element.tagName.toLowerCase(),
        id: element.id,
        text: (element.textContent ?? '').slice(0, 60),
        ends: timing ? Number(timing.delay) + Number(timing.duration) : 0,
        sliding: element.classList.contains('anim'),
        arriving: element.closest('[data-arriving]') !== null,
      });
    };
    const listen = (event: string, what: string) =>
      document.addEventListener(
        event,
        (e) => note(what, e.target as Element, (e as AnimationEvent).animationName ?? ''),
        true,
      );
    listen('animationstart', 'start');
    listen('animationend', 'end');
    listen('close', 'close');
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (this: Element, ...given) {
      const animation = animate.apply(this, given);
      if (animation.playState === 'running') note('script', this, '');
      return animation;
    };
  });
}

/** What `recordMotion` has written down since the page opened, oldest first. */
export const motions = (page: Page): Promise<Motion[]> =>
  page.evaluate(() => (window as unknown as { motionSeen: Motion[] }).motionSeen);
