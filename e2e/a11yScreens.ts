import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { seed } from './support';

/**
 * Accessibility pass (U8): axe-core checks every screen against WCAG 2.1 A and AA at a phone and
 * at a desktop size, with sheets and dialogs open where a screen has them. Colour contrast is
 * included: the quality icons keep the live app's colours (CLAUDE.md), but they carry no text
 * axe can measure, and the words beside them use the darker `-text` shades.
 *
 * The checks are split over several a11y-*.spec.ts files (test-speed round, 2026-12-08) so that no
 * one file runs much longer than a minute; this file holds the screens and the check they share.
 */
export const sizes = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'desktop', width: 1280, height: 820 },
] as const;

export const screens: { name: string; open: (page: Page) => Promise<void> }[] = [
  {
    name: 'Home',
    open: async (page) => {
      // Home starts an update from Lichess on opening; on the real network it failed (or not) at
      // any moment, and a banner that faded in late was read half faded (2026-12-07). The update
      // is made to fail, so the sync banner is always there and always checked, and the check
      // waits for the banner to be in and its fade to have finished.
      await page.route('https://lichess.org/**', (route) => route.abort());
      await seed(page, '/');
      const banner = page.getByRole('status').filter({ hasText: "Couldn't update" });
      await expect(banner).toBeVisible({ timeout: 30_000 });
      await banner.evaluate((element) =>
        Promise.all(element.getAnimations({ subtree: true }).map((a) => a.finished)),
      );
    },
  },
  { name: 'Games', open: (page) => seed(page, '/games') },
  { name: 'Review, Move', open: (page) => seed(page, '/review/lichess%3ALAGvRNey') },
  {
    name: 'Review, Summary',
    open: async (page) => {
      await seed(page, '/review/lichess%3ALAGvRNey');
      await page.getByRole('tab', { name: 'Summary' }).click();
    },
  },
  {
    name: 'Review, shortcuts',
    open: async (page) => {
      await seed(page, '/review/lichess%3ALAGvRNey');
      await page.keyboard.press('?');
      await page.getByRole('dialog', { name: 'Keyboard shortcuts' }).waitFor();
    },
  },
  {
    name: 'Analysis',
    open: async (page) => {
      await seed(page, '/analysis');
      // A phone opens on its three suggestions: they arrive when the engine has them, and ease in
      // (2026-12-06), so the check waits for them instead of reading them half faded. (A wide
      // screen opens on the Move tab.)
      if ((page.viewportSize()?.width ?? 0) < 768) {
        await expect(page.locator('#analysis-panel li')).toHaveCount(3, { timeout: 60_000 });
      }
    },
  },
  { name: 'Mirror setup', open: (page) => seed(page, '/mirror') },
  {
    name: 'Mirror play',
    open: async (page) => {
      await seed(page, '/mirror');
      await page.getByRole('radio', { name: 'White' }).click();
      // "Play Mirror" once the Mirror is built from the account's games, "Play" before.
      await page.getByRole('button', { name: /^Play( Mirror)?$/ }).click();
      await page.waitForURL(/\/mirror\/play$/);
      // The board first: "Getting the engine ready" is also absent before the screen is drawn.
      await page.locator('cg-board').waitFor();
      await expect(page.getByText('Getting the engine ready')).toHaveCount(0, { timeout: 30_000 });
    },
  },
  { name: 'Board (Search)', open: (page) => seed(page, '/search') },
  { name: 'Study', open: (page) => seed(page, '/study', 'LAGvRNey,HKl8S22m,f6WkG3uO') },
  { name: 'Study, no puzzles', open: (page) => seed(page, '/study') },
  {
    name: 'Study puzzle',
    open: (page) =>
      seed(
        page,
        `/study/${encodeURIComponent('lichess:f6WkG3uO#15')}`,
        'LAGvRNey,HKl8S22m,f6WkG3uO',
      ),
  },
  {
    // After a wrong move: three buttons, the blue one among them.
    name: 'Public puzzle',
    open: async (page) => {
      await page.goto('/study/practice/opening');
      const field = page.getByRole('textbox', { name: 'Your move' });
      await page.locator('[data-stage]').waitFor();
      // The field shows once a key is pressed, on a touch-only phone too.
      await page.keyboard.press('Shift');
      await field.fill('a6');
      await field.press('Enter');
      await page.locator('[data-stage="wrong"]').waitFor();
    },
  },
  {
    name: 'Public puzzle, not loaded',
    open: async (page) => {
      await page.route(/endgame\.json/, (route) =>
        route.request().resourceType() === 'fetch' ? route.abort() : route.continue(),
      );
      await page.goto('/study/practice/endgame');
      await page.getByRole('alert').waitFor();
    },
  },
  { name: 'Settings', open: (page) => seed(page, '/settings') },
  { name: 'Licenses', open: (page) => seed(page, '/settings/licenses') },
  { name: 'Privacy', open: (page) => seed(page, '/settings/privacy') },
  { name: 'Home Screen guide', open: (page) => seed(page, '/settings/home-screen') },
  {
    name: 'Connect',
    open: async (page) => {
      await page.goto('/connect');
      await page.locator('h1').first().waitFor();
    },
  },
  {
    // The landing page (2026-12-19): with reduced motion its board stands on 16. Qb8+.
    name: 'Welcome',
    open: async (page) => {
      await page.goto('/welcome');
      await page.locator('h1').first().waitFor();
      await page.locator('[data-ply] cg-board').waitFor();
    },
  },
];

export async function violations(page: Page): Promise<string[]> {
  // Motion off, so a sheet or a piece is read where it ends, not half way. Reduced motion still
  // keeps short fades (Home's Continue group, a change of screen), so those are let finish first:
  // read half way, faded text would count as low contrast. Twice, a moment apart: something that
  // arrives a little later (Home's sync banner fading in once the update has failed, 2026-12-06)
  // is let finish too. Endless ones (a spinner) are not waited for.
  for (let round = 0; round < 2; round += 1) {
    await page.evaluate(() =>
      Promise.all(
        document
          .getAnimations()
          .filter((animation) => animation.effect?.getTiming().iterations !== Infinity)
          .map((animation) => animation.finished.catch(() => {})),
      ),
    );
    await page.waitForTimeout(300);
  }
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  // Walnut + Forest (owner, 2026-12-01): the primary button's word is 19/800, large bold text, so
  // white on the green (3.23:1) passes and nothing is left out of the check.
  return result.violations.flatMap((v) =>
    v.nodes.map((n) => `${v.id}: ${n.target.join(' ')} — ${n.failureSummary ?? ''}`),
  );
}

/** The check of each named screen at one size, as one describe block per size (as before). */
export function screensAt(
  sizeName: (typeof sizes)[number]['name'],
  names: readonly string[],
): void {
  const size = sizes.find((s) => s.name === sizeName)!;
  test.describe(`a11y ${size.name}`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, reducedMotion: 'reduce' });
    for (const screen of screens.filter((s) => names.includes(s.name))) {
      test(`a11y - ${screen.name} at ${size.name} has no WCAG A/AA violations`, async ({
        page,
      }) => {
        await screen.open(page);
        expect(await violations(page)).toEqual([]);
      });
    }
  });
}
