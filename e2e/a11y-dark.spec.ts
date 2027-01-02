import { expect, test } from '@playwright/test';
import { screens, violations } from './a11yScreens';

// Dark mode, chosen in Settings (2026-12-05): the redesigned screens read in dark, the review too
// since its evaluation figure and Blunder word took dark-safe colours (owner's go-ahead).
test.describe('a11y dark', () => {
  // Dark is chosen in Settings › Appearance; Match device on a device set to dark.
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('cbm.theme', 'device'));
  });
  test.use({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', colorScheme: 'dark' });
  for (const screen of screens.filter((s) =>
    /^(Home|Games|Board|Settings|Mirror setup|Review|Welcome|Public puzzle)/.test(s.name),
  )) {
    test(`a11y - ${screen.name} in dark has no WCAG A/AA violations`, async ({ page }) => {
      await screen.open(page);
      expect(await violations(page)).toEqual([]);
    });
  }
});
