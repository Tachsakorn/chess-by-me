import { expect, test, type Page } from '@playwright/test';
import { seed } from './support';

/**
 * A big screen (U7, the v5 desktop drawing, 1280x820): the side rail on the left on every screen,
 * the board in the middle, a white column on the right; the keyboard shortcuts (arrows, j/k, n/p,
 * up/down, Home/End) and their list on ?; below 1024px wide the tab bar stays the menu.
 */
const REVIEW = `/review/${encodeURIComponent('lichess:LAGvRNey')}`;
const rail = (page: Page) => page.locator('nav[aria-label="Main menu"]').filter({ visible: true });
const title = (page: Page) => page.getByRole('tabpanel').locator('.t-move-title');

test.describe('1280x820', () => {
  test.use({ viewport: { width: 1280, height: 820 } });

  test('desktop - Home: the side rail is the one menu, Home chosen', async ({ page }) => {
    await seed(page, '/');
    await expect(rail(page)).toHaveCount(1);
    const box = (await rail(page).boundingBox())!;
    expect(box).toMatchObject({ x: 0, y: 0, width: 88, height: 820 });
    await expect(rail(page).getByRole('link', { name: 'Home' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    // Nothing of the page sits under the rail.
    const main = (await page.locator('main').boundingBox())!;
    expect(main.x).toBeGreaterThanOrEqual(88);

    await rail(page).getByRole('link', { name: 'Games' }).click();
    await expect(page).toHaveURL(/\/games$/);
    await expect(rail(page).getByRole('link', { name: 'Games' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  // Owner, 2026-12-08: the app's icon in place of the "c.me" wordmark, a link to Home named for
  // the app, reached by mouse and by keyboard.
  test('desktop - the rail opens with the app icon, a link to Home', async ({ page }) => {
    await seed(page, '/games');
    const icon = rail(page).getByRole('link', { name: 'Chess by me' });
    await expect(icon).toBeVisible();
    const box = (await icon.boundingBox())!;
    expect(box).toMatchObject({ width: 56, height: 56 });
    const picture = icon.locator('img');
    await expect(picture).toHaveAttribute('src', '/icons/icon.svg');
    await expect(picture).toHaveAttribute('alt', '');
    await expect
      .poll(() => picture.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
      .toBeGreaterThan(0);
    await expect(rail(page).getByText('c.me')).toHaveCount(0);
    // It stands above the places, Home first among them, in line with them.
    const home = (await rail(page).getByRole('link', { name: 'Home' }).boundingBox())!;
    expect(box.x).toBe(home.x);
    expect(box.y + 56).toBeLessThanOrEqual(home.y);

    // The mouse.
    await icon.click();
    await expect.poll(() => new URL(page.url()).pathname).toBe('/');
    await expect(rail(page).getByRole('link', { name: 'Home' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    // The keyboard: one step back from Home is the icon, with its ring; Enter opens Home.
    await rail(page).getByRole('link', { name: 'Games' }).click();
    await expect(page).toHaveURL(/\/games$/);
    // The address changes first; the screen that follows takes focus to its heading.
    await expect(page.getByRole('heading', { level: 1, name: 'Games' })).toBeFocused();
    await rail(page).getByRole('link', { name: 'Home' }).focus();
    await page.keyboard.press('Shift+Tab');
    await expect(icon).toBeFocused();
    expect(
      await icon.evaluate((link) => ({
        ring: link.matches(':focus-visible'),
        outline: getComputedStyle(link).outlineStyle,
      })),
    ).toEqual({ ring: true, outline: 'solid' });
    await page.keyboard.press('Enter');
    await expect.poll(() => new URL(page.url()).pathname).toBe('/');
  });

  test('desktop - review: rail | board 688 | white column, the step bar inside the screen', async ({
    page,
  }) => {
    await seed(page, REVIEW, 'LAGvRNey', 16);
    // A review belongs to Games (the drawing).
    await expect(rail(page).getByRole('link', { name: 'Games' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    const board = (await page.locator('cg-container').first().boundingBox())!;
    expect(Math.round(board.width)).toBe(688);
    expect(board.x).toBeGreaterThan(88);
    const stepper = (await page
      .getByRole('navigation', { name: 'Step through the game' })
      .boundingBox())!;
    expect(stepper.x).toBeGreaterThan(board.x + board.width);
    expect(stepper.y + stepper.height).toBeLessThanOrEqual(820);
  });

  test('desktop - review: j/k, n/p, arrows, up/down step through the game; ? lists them', async ({
    page,
  }) => {
    await seed(page, REVIEW, 'LAGvRNey', 16);
    await expect(title(page)).toContainText('8... d5');
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

    await page.keyboard.press('ArrowUp');
    await expect(title(page)).toHaveCount(0); // the start: no move yet
    await page.keyboard.press('j');
    await expect(title(page)).toContainText('1. e4');
    await page.keyboard.press('n');
    await expect(title(page)).toContainText('1... e5');
    await page.keyboard.press('ArrowRight');
    await expect(title(page)).toContainText('2. Nf3');
    await page.keyboard.press('k');
    await expect(title(page)).toContainText('1... e5');
    await page.keyboard.press('p');
    await expect(title(page)).toContainText('1. e4');
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('button', { name: 'Next move' })).toBeDisabled();
    await page.keyboard.press('Home');
    await expect(page.getByRole('button', { name: 'Back one move' })).toBeDisabled();

    await page.keyboard.press('?');
    const help = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
    await expect(help).toBeVisible();
    await expect(help.getByText('Next move')).toBeVisible();
    await expect(help.getByLabel('Right arrow')).toBeVisible();
    // While the list is open the keys are its own: j does not step the board behind it.
    await page.keyboard.press('j');
    await expect(page.getByRole('button', { name: 'Back one move' })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(help).toBeHidden();
    await page.keyboard.press('j');
    await expect(title(page)).toContainText('1. e4');
  });

  test('desktop - analysis board: the same keys, ? lists them', async ({ page }) => {
    await page.goto('/analysis?moves=e2e4,e7e5,g1f3');
    await expect(page.getByRole('heading', { name: 'Analysis' })).toBeVisible();
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press('ArrowUp');
    await expect(page.getByRole('button', { name: 'Back one move' })).toBeDisabled();
    await page.keyboard.press('j');
    await page.keyboard.press('n');
    await page.keyboard.press('k');
    await expect(page.getByRole('button', { name: 'Back one move' })).toBeEnabled();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('button', { name: 'Next move' })).toBeDisabled();
    await page.keyboard.press('?');
    await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
  });

  test('desktop - Mirror play: a rail link in a game that goes on asks first', async ({ page }) => {
    await page.goto('/mirror');
    await page.getByRole('radio', { name: 'White' }).click();
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await expect(page).toHaveURL(/\/mirror\/play$/);
    // The board first: "Getting the engine ready" is also absent before the screen is drawn.
    await page.locator('cg-board').waitFor();
    await expect(page.getByText('Getting the engine ready')).toHaveCount(0, { timeout: 30_000 });
    // e2-e4 by two clicks on the board.
    for (const [file, rank] of [
      [4, 1],
      [4, 3],
    ] as const) {
      const box = (await page.locator('cg-board').boundingBox())!;
      await page.mouse.click(
        box.x + ((file + 0.5) * box.width) / 8,
        box.y + ((7 - rank + 0.5) * box.height) / 8,
      );
    }
    const moves = page.getByRole('list', { name: 'Moves' }).getByRole('listitem');
    await expect(moves.first()).toHaveText('1.e4');

    await rail(page).getByRole('link', { name: 'Home' }).click();
    const ask = page.getByRole('alertdialog', { name: 'Leave this game?' });
    await expect(ask).toBeVisible();
    await ask.getByRole('button', { name: 'Cancel' }).click();
    await expect(page).toHaveURL(/\/mirror\/play$/);
    await expect(ask).toBeHidden();

    await rail(page).getByRole('link', { name: 'Games' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Leave' }).click();
    await expect(page).toHaveURL(/\/games$/);
  });
});

test.describe('390x844', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('desktop - on a phone the tab bar is the menu, no rail', async ({ page }) => {
    await seed(page, '/');
    await expect(rail(page)).toHaveCount(1);
    const box = (await rail(page).boundingBox())!;
    // the capsule at the foot, not a rail on the left
    expect(box.y).toBeGreaterThan(600);
    expect(box.width).toBeGreaterThan(300);
  });
});
