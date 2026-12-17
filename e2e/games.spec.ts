import { expect, test } from '@playwright/test';
import { seed } from './support';

/**
 * Games (Walnut + Forest, 2026-12-01, drawing FINAL 2): the summary of the newest games, the
 * time-class pills and the accuracy chip of a reviewed game. The seed has three games of ni5hu:
 * a blitz win, a bullet loss and a rapid loss (reviewed, LAGvRNey).
 */
test('games - the summary counts the newest games, the pills filter by time class', async ({
  page,
}) => {
  await seed(page, '/games');
  const summary = page.getByRole('region', { name: 'Last 3 games' });
  await expect(summary).toContainText('1 won');
  await expect(summary).toContainText('0 drawn');
  await expect(summary).toContainText('2 lost');

  const rows = page.locator('#games-list').getByRole('link');
  await expect(rows).toHaveCount(3);

  await page.getByRole('tab', { name: 'Blitz' }).click();
  await expect(page.getByRole('tab', { name: 'Blitz' })).toHaveAttribute('aria-selected', 'true');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('HlalVLSI');

  await page.getByRole('tab', { name: 'Rapid' }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('EricRosen');
  // Reviewed: its accuracy chip; the others have Analyze instead.
  await expect(rows.first()).toContainText('% accuracy');

  await page.getByRole('tab', { name: 'Bullet' }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).not.toContainText('% accuracy');
  await expect(page.getByRole('button', { name: /^Analyze/ })).toHaveCount(1);

  await page.getByRole('tab', { name: 'All' }).click();
  await expect(rows).toHaveCount(3);
  await rows.last().click();
  await expect(page).toHaveURL(/\/review\//);
});

test('games - no summary card without games', async ({ page }) => {
  await page.goto('/dev/seed/?empty=1&go=%2Fgames');
  await page.waitForURL(/\/games$/);
  await expect(page.getByText('No games from Lichess yet')).toBeVisible();
  await expect(page.getByRole('region', { name: /^Last \d+ games$/ })).toHaveCount(0);
});
