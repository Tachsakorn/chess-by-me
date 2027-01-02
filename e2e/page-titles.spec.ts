import { expect, test, type Page } from '@playwright/test';
import { screens } from './a11yScreens';
import { seed } from './support';

/**
 * Accessibility round 1: every screen names itself in the browser's tab, and going to another
 * screen moves focus to its main heading, so a screen reader reads where it is and Tab starts at
 * the top of the new screen instead of nowhere.
 */
test.describe.configure({ mode: 'parallel' });

const TITLES: Record<string, string> = {
  Home: 'Home · Chess by me',
  Games: 'Games · Chess by me',
  'Review, Move': 'EricRosen – ni5hu · Game Review · Chess by me',
  Analysis: 'Analysis · Chess by me',
  'Mirror setup': 'Mirror · Chess by me',
  'Mirror play': 'Mirror game · Chess by me',
  'Board (Search)': 'Board · Chess by me',
  Study: 'Study · Chess by me',
  'Study puzzle': 'Opening puzzle · Study · Chess by me',
  'Public puzzle': 'Opening puzzle · Study · Chess by me',
  'Public puzzle, not loaded': 'Endgame puzzle · Study · Chess by me',
  Settings: 'Settings · Chess by me',
  Licenses: 'Open-source licenses · Chess by me',
  Privacy: 'Privacy · Chess by me',
  'Home Screen guide': 'Add to Home Screen · Chess by me',
  Connect: 'Connect your account · Chess by me',
  // The landing page keeps the site's own title, as index.html has it.
  Welcome: 'Chess by me: free, unlimited chess game review',
};

for (const [name, title] of Object.entries(TITLES)) {
  test(`page titles - ${name}`, async ({ page }) => {
    await screens.find((screen) => screen.name === name)!.open(page);
    await expect(page).toHaveTitle(title);
  });
}

test('page titles - Find a player, and back to Board', async ({ page }) => {
  await seed(page, '/search');
  await page.getByRole('button', { name: /Find a player/ }).click();
  await expect(page).toHaveTitle('Find a player · Chess by me');
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page).toHaveTitle('Board · Chess by me');
});

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const ring = (page: Page) => page.locator('h1').evaluate((el) => getComputedStyle(el).outlineStyle);

test('route focus - each screen opened from the menu, then Back, puts focus on its heading', async ({
  page,
}) => {
  await seed(page, '/');
  // The first screen: focus stays where the browser puts it, at the top of the page.
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  const menu = page.getByRole('navigation', { name: 'Main menu' });
  for (const name of ['Games', 'Study', 'Mirror', 'Board', 'Home']) {
    await menu.getByRole('link', { name, exact: true }).click();
    await expect(heading(page, name)).toBeFocused();
    // Opened with a click or a tap: no ring drawn round the title.
    expect(await ring(page)).toBe('none');
  }
  await page.goBack();
  await expect(heading(page, 'Board')).toBeFocused();
});

test('route focus - a screen that loads first: the heading gets focus when it comes', async ({
  page,
}) => {
  await seed(page, '/games');
  await page.getByRole('link', { name: /^Loss, vs EricRosen[ ,]/ }).click();
  await expect(heading(page, 'Game Review')).toBeFocused();
  // The review's keys still work from there.
  await page.keyboard.press('Home');
  await expect(page.locator('ol [aria-current="true"]')).toHaveCount(0);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('ol [aria-current="true"]')).toHaveCount(1);
});

test('route focus - with the keyboard on a big screen: the rail lets go, the ring shows', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 820 });
  await seed(page, '/');
  await page.getByRole('link', { name: 'Games', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Games')).toBeFocused();
  expect(await ring(page)).not.toBe('none');
});

test('route focus - a screen that opens on its own field keeps it', async ({ page }) => {
  await page.goto('/welcome');
  await page.getByRole('link', { name: /PGN/ }).click();
  await expect(page).toHaveURL(/\/search$/);
  await expect(page.getByRole('textbox').first()).toBeFocused();
  await page.waitForTimeout(500);
  await expect(page.getByRole('textbox').first()).toBeFocused();
});

test('route focus - moves on the analysis board change the address, not the focus', async ({
  page,
}) => {
  await seed(page, '/analysis?moves=e2e4,e7e5');
  const back = page.getByRole('button', { name: 'Analysis settings' });
  await back.focus();
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(300);
  await expect(back).toBeFocused();
});
