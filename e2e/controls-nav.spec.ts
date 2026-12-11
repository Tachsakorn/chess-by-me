import { expect, test, type Page } from '@playwright/test';
import { seed } from './support';

/**
 * The menu (controls round, 2026-12-09): each of the five places opens its screen and is marked
 * as the one chosen, on the tab bar of a phone and on the side rail of a big screen.
 */
const menu = (page: Page) => page.locator('nav[aria-label="Main menu"]').filter({ visible: true });

const PLACES = [
  { name: 'Games', path: '/games', title: 'My Games' },
  { name: 'Study', path: '/study', title: 'Study' },
  { name: 'Mirror', path: '/mirror', title: 'Mirror' },
  { name: 'Board', path: '/search', title: 'Board' },
  { name: 'Home', path: '/', title: 'Home' },
] as const;

async function everyPlace(page: Page): Promise<void> {
  await page.route('https://lichess.org/**', (route) => route.abort());
  await seed(page, '/');
  for (const place of PLACES) {
    const link = menu(page).getByRole('link', { name: place.name, exact: true });
    await link.click();
    await expect.poll(() => new URL(page.url()).pathname, place.name).toBe(place.path);
    await expect(page.getByRole('heading', { level: 1, name: place.title })).toBeVisible();
    await expect(link, place.name).toHaveAttribute('aria-current', 'page');
    // One place chosen at a time.
    await expect(menu(page).locator('[aria-current="page"]')).toHaveCount(1);
  }
}

test('menu controls - phone: every tab of the tab bar opens its screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await everyPlace(page);
});

test('menu controls - 1280x820: every item of the side rail opens its screen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 820 });
  await everyPlace(page);
  // The rail, not the capsule: it stands on the left edge.
  expect((await menu(page).boundingBox())!.x).toBe(0);
});
