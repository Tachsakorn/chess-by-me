import { expect, test } from '@playwright/test';
import { seed } from './support';

/**
 * Home, direction C (2026-12-05): the large title, the account button, and the Continue group
 * with the game's graph, its turning points and the one prominent button. Every control here
 * goes somewhere real.
 */
test('home - the account button opens Settings', async ({ page }) => {
  await seed(page, '/');
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page).toHaveURL(/\/settings$/);
});

test('home - Continue shows how the game ended, the graph and where the review stopped', async ({
  page,
}) => {
  await seed(page, '/');
  const group = page.getByRole('region', { name: 'Continue' });
  await expect(group.getByText('EricRosen – ni5hu, Rapid, Nov 4')).toBeVisible();
  // The fixture account (ni5hu) played Black: the headline speaks to them.
  await expect(group.getByText('You lost by checkmate')).toBeVisible();
  await expect(group.getByText('Paused at 8... d5?!')).toBeVisible();
  await expect(
    group.getByRole('img', { name: 'Evaluation across the game. Higher means White is better.' }),
  ).toBeVisible();
  // Each player's accuracy in a named cell, White first, the user as "You".
  const cells = group.locator('dl > div');
  await expect(cells).toHaveCount(2);
  await expect(cells.nth(0)).toHaveText(/EricRosen\s*94\.1/);
  await expect(cells.nth(1)).toHaveText(/You\s*88\.5/);

  // The one prominent button opens the review at the move it stopped at.
  await group.getByRole('link', { name: 'Continue review' }).click();
  await expect(page).toHaveURL(/\/review\//);
  await expect(page.getByText('d5 is inaccurate')).toBeVisible();
});

test('home - wide screens put Continue beside the ratings and recent games', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 820 });
  await seed(page, '/');
  const cont = await page.getByRole('region', { name: 'Continue' }).boundingBox();
  const ratings = await page.getByRole('region', { name: 'Your Lichess ratings' }).boundingBox();
  expect(cont && ratings).toBeTruthy();
  // Side by side: the ratings start to the right of Continue, level with its top.
  expect(ratings!.x).toBeGreaterThan(cont!.x + cont!.width - 1);
  expect(Math.abs(ratings!.y - cont!.y)).toBeLessThan(80);
});

test('home - with motion allowed, the accuracies count up to their value', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await seed(page, '/');
  const you = page.getByRole('region', { name: 'Continue' }).locator('dl > div').nth(1);
  // Caught on the way (CountFigure runs 0.9 s from 0), then settled on the figure.
  await expect
    .poll(async () => Number((await you.locator('dd').textContent()) ?? 'NaN'))
    .toBeLessThan(88.5);
  await expect(you).toHaveText(/You\s*88\.5/);
});

test('home - with reduced motion, the figures show at once and nothing moves', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seed(page, '/');
  const group = page.getByRole('region', { name: 'Continue' });
  await expect(group.locator('dl > div').nth(1)).toHaveText(/You\s*88\.5/, { timeout: 500 });
  const box = group.locator('dl').locator('xpath=ancestor::div[1]/..');
  expect(await box.evaluate((el) => getComputedStyle(el).transform)).toBe('none');
});

test('home - a tab switch crosses the screens over and glides the chosen pill', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await seed(page, '/');
  // Records the animations of each View Transition the app starts.
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { seen: string[] }).seen = seen;
    const start = document.startViewTransition?.bind(document);
    if (!start) return;
    document.startViewTransition = ((update: () => void) => {
      const transition = start(update);
      void transition.ready.then(() => {
        for (const animation of document.getAnimations()) {
          const pseudo = (animation.effect as KeyframeEffect | null)?.pseudoElement;
          if (pseudo) seen.push(pseudo);
        }
      });
      return transition;
    }) as typeof document.startViewTransition;
  });
  await page
    .getByRole('navigation', { name: 'Main menu' })
    .getByRole('link', { name: 'Games' })
    .click();
  await expect(page).toHaveURL(/\/games$/);
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { seen: string[] }).seen))
    .toEqual(
      expect.arrayContaining(['::view-transition-new(root)', '::view-transition-group(tab-pill)']),
    );
});

test('home - a turning point opens the review at that move', async ({ page }) => {
  await seed(page, '/');
  const moments = page.getByRole('list', { name: 'Moments to look at' });
  await expect(moments.getByRole('link')).toHaveCount(3);
  await moments.getByRole('link', { name: 'Open the review at 42... c3??' }).click();
  await expect(page).toHaveURL(/\/review\//);
  await expect(page.getByText('c3 is a blunder')).toBeVisible();
});

test('home - the Play your Mirror card is gone; the tab bar is glass, or solid on request', async ({
  page,
}) => {
  await seed(page, '/');
  await expect(page.getByRole('link', { name: /Play your Mirror/ })).toHaveCount(0);
  const bar = page.getByRole('navigation', { name: 'Main menu' });
  const look = await bar.evaluate((el) => ({
    less: matchMedia('(prefers-reduced-transparency: reduce)').matches,
    filter: getComputedStyle(el).backdropFilter,
    ground: getComputedStyle(el).backgroundColor,
  }));
  // A device that asks for less transparency (Windows with Transparency effects off, iOS Reduce
  // Transparency) gets solid white; any other gets the frosted glass.
  if (look.less) {
    expect(look.filter).toBe('none');
    expect(look.ground).toBe('rgb(255, 255, 255)');
  } else {
    expect(look.filter).toContain('blur');
  }
});

test('home - with transparency allowed, the tab bar is frosted glass', async ({ page }) => {
  await seed(page, '/');
  const bar = page.getByRole('navigation', { name: 'Main menu' });
  const less = await bar.evaluate(
    () => matchMedia('(prefers-reduced-transparency: reduce)').matches,
  );
  test.skip(less, 'this browser always asks for less transparency (an OS setting)');
  expect(await bar.evaluate((el) => getComputedStyle(el).backdropFilter)).toContain('blur');
});

test('home - links inside the screen cross the screens over too, and lists ease in', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await seed(page, '/');
  // The recent games and the graph animate as Home opens.
  const running = await page.evaluate(() =>
    document.getAnimations().map((a) => (a as CSSAnimation).animationName ?? ''),
  );
  expect(running).toEqual(expect.arrayContaining(['list-in']));
  expect(running.some((name) => name.includes('graph-draw'))).toBe(true);

  // Continue review (a link inside Home, not the tab bar) starts a View Transition.
  await page.evaluate(() => {
    const w = window as unknown as { started: number };
    w.started = 0;
    const start = document.startViewTransition?.bind(document);
    if (!start) return;
    document.startViewTransition = ((update: () => void) => {
      w.started += 1;
      return start(update);
    }) as typeof document.startViewTransition;
  });
  await page.getByRole('link', { name: 'Continue review' }).click();
  await expect(page).toHaveURL(/\/review\//);
  expect(await page.evaluate(() => (window as unknown as { started: number }).started)).toBe(1);
});

test('home - an account with no games shows the empty group of Games and what to do', async ({
  page,
}) => {
  // Lichess out of reach: the update fails at once, so Home knows there is nothing to show.
  await page.route('https://lichess.org/**', (route) => route.abort());
  await page.goto('/dev/seed/?empty=1&go=/');
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Recent games' })).toBeVisible();
  await expect(page.getByText('No games from Lichess yet')).toBeVisible();
  await expect(
    page.getByText('Your latest games come in every time you open the app.'),
  ).toBeVisible();
  // The tab bar is the only way to Mirror (owner, 2026-12-06): no Mirror card on Home.
  await expect(page.getByRole('button', { name: /Play Mirror/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Continue review' })).toHaveCount(0);
});
