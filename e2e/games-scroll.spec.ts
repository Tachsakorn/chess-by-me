import { expect, test, type Page } from '@playwright/test';
import { seed } from './support';

// The owner's iPad (2026-12-11): a swipe on the edge or an empty part of Games scrolled the whole
// page down into blank space, because the hidden words of every row (for screen readers) hung
// below the list box. Games now scrolls as a whole: a swipe anywhere moves the list, the title
// and the filter stay pinned at the top, and from 1024px wide "Last 20 games" stays in place on
// the left. The page ends at its last game.
const SIZES = [
  [390, 844],
  [375, 667],
  [375, 812],
  [430, 932],
  [820, 1180],
  [320, 568],
  [1180, 820],
  [1280, 820],
] as const;
const GAMES = 150;

/** The fixtures, then 150 copies of the three fixture games (this test browser only). */
async function seedMany(page: Page): Promise<void> {
  await page.route('https://lichess.org/**', (route) => route.abort());
  await seed(page, '/games');
  await page.evaluate(async (count) => {
    // The app's own storage module, as the dev server serves it (a path the type check does not
    // follow: it is read in the page, not in the test).
    const storage = '/src/data/local.ts';
    const { local, ownerKey } = (await import(/* @vite-ignore */ storage)) as {
      local: { putGames(games: unknown[], owner: string): Promise<void> };
      ownerKey(site: string, name: string): string;
    };
    const ids = ['HKl8S22m', 'f6WkG3uO', 'LAGvRNey'];
    const games = await Promise.all(
      ids.map((id) => fetch(`/fixtures/lichess-${id}/game.json`).then((r) => r.json())),
    );
    const copies = [];
    for (let i = 0; i < count; i++) {
      const game = structuredClone(games[i % 3]);
      game.id = `lichess:copy${String(i).padStart(4, '0')}`;
      game.playedAt = new Date(Date.parse('2026-12-10T10:00:00Z') - i * 7 * 36e5).toISOString();
      copies.push(game);
    }
    await local.putGames(copies, ownerKey('lichess', 'ni5hu'));
  }, GAMES);
  await page.reload();
  await page.locator('#games-list a').first().waitFor();
  // The arrival motion of the rows and the title.
  await page.waitForTimeout(800);
}

const rows = (page: Page) => page.locator('#games-list').getByRole('link');
const filter = (page: Page) => page.getByRole('tablist', { name: 'Filter games' });
const title = (page: Page) => page.getByRole('heading', { level: 1, name: 'Games' });
const summary = (page: Page) => page.getByRole('region', { name: /^Last \d+ games$/ });

async function box(locator: ReturnType<Page['locator']>) {
  const found = await locator.boundingBox();
  if (!found) throw new Error('not laid out');
  return found;
}

/** Whether the element is on top at its middle: nothing scrolled over it. */
function onTop(page: Page, selector: string): Promise<boolean> {
  return page.evaluate((sel) => {
    const element = document.querySelector(sel);
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    return hit !== null && element.contains(hit);
  }, selector);
}

for (const [width, height] of SIZES) {
  const wide = width >= 1024;

  test(`games scroll - ${width}x${height}: a swipe anywhere moves the list, title and filter stay`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await seedMany(page);
    const titleBefore = await box(title(page));
    const summaryBefore = await box(summary(page));
    const rowBefore = await box(rows(page).first());

    // An empty part of the screen: under "Last 20 games" on a wide screen, beside the title on
    // a narrow one. Neither is inside the list.
    const spot = wide
      ? { x: summaryBefore.x + summaryBefore.width / 2, y: height - 60 }
      : { x: width - 24, y: titleBefore.y + titleBefore.height / 2 };
    await page.mouse.move(spot.x, spot.y);
    for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 250);
    await expect
      .poll(async () => (await box(rows(page).first())).y)
      .toBeLessThan(rowBefore.y - 300);

    // The title has not moved, the filter is pinned under it, nothing scrolled over either.
    const titleAfter = await box(title(page));
    expect(Math.abs(titleAfter.y - titleBefore.y)).toBeLessThanOrEqual(1);
    const filterAfter = await box(filter(page));
    expect(filterAfter.y).toBeGreaterThanOrEqual(titleAfter.y + titleAfter.height);
    expect(filterAfter.y + filterAfter.height).toBeLessThan(height / 2);
    expect(await onTop(page, 'main h1')).toBe(true);
    expect(await onTop(page, '[role="tablist"]')).toBe(true);
    // From 1024px wide, Last 20 games stays where it was.
    if (wide) {
      const summaryAfter = await box(summary(page));
      expect(Math.abs(summaryAfter.y - summaryBefore.y)).toBeLessThanOrEqual(1);
    }

    // Another filter starts its list right under the pinned filter.
    await page.getByRole('tab', { name: 'Blitz' }).click();
    await expect(page.getByRole('tab', { name: 'Blitz' })).toHaveAttribute('aria-selected', 'true');
    await page.waitForTimeout(400);
    const pinned = await box(filter(page));
    const first = await box(page.locator('#games-list h2').first());
    expect(first.y).toBeGreaterThanOrEqual(pinned.y + pinned.height - 1);
    expect(first.y).toBeLessThan(pinned.y + pinned.height + 60);
  });

  test(`games scroll - ${width}x${height}: the page ends at its last game, no blank space`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await seedMany(page);
    // Down to the end; more rows come in 20 at a time as the end shows.
    for (let i = 0; i < 20; i++) {
      await page.evaluate(() => window.scrollTo(0, document.scrollingElement!.scrollHeight));
      await page.waitForTimeout(150);
      if ((await rows(page).count()) === GAMES + 3) break;
    }
    await expect(rows(page)).toHaveCount(GAMES + 3);
    await page.evaluate(() => window.scrollTo(0, document.scrollingElement!.scrollHeight));
    await page.waitForTimeout(300);
    // The last game is on the screen, above the menu bar, and not much higher than it: no blank
    // page under it.
    const last = await box(rows(page).last());
    const menuTop = await page.evaluate(() => {
      const bars = [...document.querySelectorAll('nav[aria-label="Main menu"]')]
        .map((nav) => nav.getBoundingClientRect())
        .filter((rect) => rect.width > 0 && rect.height < window.innerHeight / 2);
      return bars[0]?.top ?? window.innerHeight;
    });
    expect(last.y + last.height).toBeLessThanOrEqual(menuTop);
    expect(last.y + last.height).toBeGreaterThan(menuTop - 120);
  });
}

// The same weakness elsewhere (2026-12-11): words hidden for screen readers are placed against the
// nearest positioned box. A list that scrolls by itself must be that box, or its hidden words hang
// out of it and make the page longer than the screen.
for (const [width, height] of [
  [390, 844],
  [1180, 820],
] as const) {
  test(`games scroll - ${width}x${height}: no hidden words escape a list that scrolls`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.route('https://lichess.org/**', (route) => route.abort());
    const escaped = () =>
      page.evaluate(() => {
        const found: string[] = [];
        for (const box of document.querySelectorAll<HTMLElement>('main *')) {
          if (!/(auto|scroll)/.test(getComputedStyle(box).overflowY)) continue;
          for (const inner of box.querySelectorAll<HTMLElement>('*')) {
            if (getComputedStyle(inner).position !== 'absolute') continue;
            const holder = inner.offsetParent;
            // Not laid out (a closed sheet), or held by the list or something inside it.
            if (holder === null || box === holder || box.contains(holder)) continue;
            found.push(`${box.className} > ${inner.className || inner.tagName}`);
          }
        }
        return found;
      });
    const screens: [string, string[]][] = [
      ['/games', []],
      ['/review/lichess%3ALAGvRNey', ['Moves', 'Summary']],
      ['/search', []],
      ['/study', []],
      ['/analysis', []],
    ];
    for (const [path, tabs] of screens) {
      await seed(page, path, 'LAGvRNey,HKl8S22m,f6WkG3uO');
      if (path === '/games') await rows(page).first().waitFor();
      await page.waitForTimeout(500);
      expect(await escaped(), path).toEqual([]);
      for (const tab of tabs) {
        const control = page.getByRole('tab', { name: tab, exact: true });
        if ((await control.count()) === 0 || !(await control.first().isVisible())) continue;
        await control.first().click();
        await page.waitForTimeout(400);
        expect(await escaped(), `${path} ${tab}`).toEqual([]);
      }
    }
  });
}
