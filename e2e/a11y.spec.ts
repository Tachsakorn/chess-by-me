import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { seed } from './support';

/**
 * Accessibility pass (U8): axe-core checks every screen against WCAG 2.1 A and AA at a phone and
 * at a desktop size, with sheets and dialogs open where a screen has them. Colour contrast is
 * included: the quality icons keep the live app's colours (CLAUDE.md), but they carry no text
 * axe can measure, and the words beside them use the darker `-text` shades.
 */
const sizes = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'desktop', width: 1280, height: 820 },
] as const;

const screens: { name: string; open: (page: Page) => Promise<void> }[] = [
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
  { name: 'My Games', open: (page) => seed(page, '/games') },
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
];

async function violations(page: Page): Promise<string[]> {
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

for (const size of sizes) {
  test.describe(`a11y ${size.name}`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, reducedMotion: 'reduce' });
    for (const screen of screens) {
      test(`a11y - ${screen.name} at ${size.name} has no WCAG A/AA violations`, async ({
        page,
      }) => {
        await screen.open(page);
        expect(await violations(page)).toEqual([]);
      });
    }
  });
}

// Dark mode, chosen in Settings (2026-12-05): the redesigned screens read in dark, the review too
// since its evaluation figure and Blunder word took dark-safe colours (owner's go-ahead).
test.describe('a11y dark', () => {
  // Dark is chosen in Settings › Appearance; Match device on a device set to dark.
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('cbm.theme', 'device'));
  });
  test.use({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', colorScheme: 'dark' });
  for (const screen of screens.filter((s) =>
    /^(Home|My Games|Board|Settings|Mirror setup|Review)/.test(s.name),
  )) {
    test(`a11y - ${screen.name} in dark has no WCAG A/AA violations`, async ({ page }) => {
      await screen.open(page);
      expect(await violations(page)).toEqual([]);
    });
  }
});

test('a11y - a row reached with Tab is scrolled clear of the bottom menu (Home, phone)', async ({
  page,
}) => {
  await seed(page, '/');
  // Home settles first (2026-12-05): its rows ease in and its graph and figures arrive, which
  // moves what is below them; the check is about where focus scrolls a still page.
  await page.waitForTimeout(300);
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => {}))),
  );
  const row = page.getByRole('link', { name: /^Loss, vs EricRosen[ ,]/ });
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    if (await row.evaluate((el) => el === document.activeElement)) break;
  }
  await expect(row).toBeFocused();
  const covered = await row.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const top = document.elementFromPoint(r.left + r.width / 2, r.bottom - 2);
    return !top || !el.contains(top);
  });
  expect(covered).toBe(false);
});

test('a11y - each step on the review and the Analysis board is read out', async ({ page }) => {
  await seed(page, '/review/lichess%3ALAGvRNey');
  const said = page.locator('[data-try-result]');
  await page.keyboard.press('Home');
  await page.getByRole('button', { name: 'Next move' }).click();
  await expect(said).toHaveAttribute('aria-live', 'polite');
  await expect(said).toContainText('1. e4');

  await page.goto('/analysis');
  await page.locator('h1').first().waitFor();
  await expect(page.locator('[data-board-said]')).toHaveAttribute('aria-live', 'polite');
});

test('favicon - "c." from the wordmark: ink c, accent dot, linked from the page', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveAttribute(
    'href',
    '/favicon.svg',
  );
  const svg = await (await page.request.get('/favicon.svg')).text();
  expect(svg).toContain('viewBox="0 0 16 16"');
  expect(svg).toContain('fill="#1B2430"');
  expect(svg).toContain('fill="#2B58A8"');
  expect((await page.request.get('/icons/favicon-32.png')).ok()).toBe(true);
});
