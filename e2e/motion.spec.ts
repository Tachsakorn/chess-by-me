import { expect, test, type Locator, type Page } from '@playwright/test';
import { seed } from './support';

/**
 * Every change moves (2026-12-06): a sheet rises when it opens and sinks when it closes, a tab's
 * content eases in, a message that appears in place fades up. With reduced motion nothing slides,
 * but a sheet still fades.
 */
const running = (target: Locator) =>
  target.evaluate((el) =>
    el.getAnimations().map((animation) => (animation as CSSAnimation).animationName ?? 'script'),
  );

const shortcuts = (page: Page) => page.getByRole('dialog', { name: 'Keyboard shortcuts' });

test('motion - a sheet rises when it opens and sinks before it closes', async ({ page }) => {
  await seed(page, '/review/lichess%3ALAGvRNey');
  await page.keyboard.press('?');
  const sheet = shortcuts(page);
  await expect(sheet).toBeVisible();
  expect(await running(sheet)).toContain('sheet-rise');
  await expect.poll(() => running(sheet)).toEqual([]);

  // Escape: the sheet is still there, sinking, and only then closes.
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveAttribute('data-closing', '');
  expect(await running(sheet)).toContain('sheet-sink');
  await expect(sheet).toBeHidden();
  // (closed, it is out of the accessibility tree)
  const element = page.locator('dialog').filter({ hasText: 'Keyboard shortcuts' });
  await expect(element).not.toHaveAttribute('data-closing');

  // Opened again it rises again (nothing left over from closing).
  await page.keyboard.press('?');
  await expect(sheet).toBeVisible();
  expect(await running(sheet)).toContain('sheet-rise');
});

test('motion - a tab eases its content in', async ({ page }) => {
  await seed(page, '/review/lichess%3ALAGvRNey');
  const panel = page.locator('#review-panel');
  await expect.poll(() => running(panel)).toEqual([]);
  await page.getByRole('tab', { name: 'Summary' }).click();
  expect(await running(panel)).toContain('script');

  await page.goto('/analysis?moves=e2e4,e7e5');
  const board = page.locator('#analysis-panel');
  await page.getByRole('tab', { name: 'Moves' }).click();
  expect(await running(board)).toContain('script');
});

test('motion - with reduced motion a sheet fades instead of sliding', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seed(page, '/review/lichess%3ALAGvRNey');
  await page.keyboard.press('?');
  const sheet = shortcuts(page);
  await expect(sheet).toBeVisible();
  const names = await running(sheet);
  expect(names).toContain('fade-in');
  expect(names).not.toContain('sheet-rise');
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
});

test('motion - a board arrives: it fades in and its pieces settle, already in place', async ({
  page,
}) => {
  await page.goto('/analysis?moves=e2e4,e7e5,g1f3,b8c6');
  const wrap = page.locator('[data-arriving]');
  await expect(wrap).toHaveCount(1);
  const pieces = await page.locator('cg-board piece').evaluateAll((all) =>
    all.map((piece) => ({
      moving: piece.classList.contains('anim'),
      arriving: piece
        .getAnimations()
        .some((a) => ((a as CSSAnimation).animationName ?? '').includes('piece-arrive')),
    })),
  );
  // The position itself from the start: nothing slides over from the opening position.
  expect(pieces).toHaveLength(32);
  expect(pieces.some((piece) => piece.moving)).toBe(false);
  expect(pieces.every((piece) => piece.arriving)).toBe(true);
  // Only on arrival: later pieces (a capture taken back, a promotion) just appear.
  await expect(wrap).toHaveCount(0);
});

test('motion - every choice row opens the shared list', async ({ page }) => {
  await seed(page, '/settings');
  await expect(page.getByRole('combobox')).toHaveCount(2);
  await page.goto('/analysis');
  await page.getByRole('button', { name: 'Analysis settings' }).click();
  await expect(page.getByRole('dialog').getByRole('combobox')).toHaveCount(1);
});

test('motion - the Connect screen arrives top to bottom; switching site eases the label', async ({
  page,
}) => {
  await page.goto('/connect');
  await expect(page.getByRole('heading', { name: 'Connect your chess account' })).toBeVisible();
  const names = await page.evaluate(() =>
    document.getAnimations().map((a) => (a as CSSAnimation).animationName ?? ''),
  );
  for (const part of ['connect-board', 'title-letter', 'connect-in']) {
    expect(
      names.some((name) => name.includes(part)),
      part,
    ).toBe(true);
  }
  await page.evaluate(() => document.getAnimations().forEach((a) => a.finish()));
  await page.getByRole('radio', { name: 'Chess.com' }).click();
  const label = page.getByText('Chess.com username', { exact: true });
  expect(await label.evaluate((el) => el.getAnimations().length)).toBe(1);
});

test('motion - Privacy and Licenses ease in, short', async ({ page }) => {
  for (const path of ['/settings/privacy', '/settings/licenses']) {
    await page.goto(path);
    await page.locator('h1').waitFor();
    const ends = await page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => (a as CSSAnimation).animationName === 'list-in')
        .map((a) => {
          const timing = a.effect!.getComputedTiming();
          return Number(timing.delay) + Number(timing.duration);
        }),
    );
    expect(ends.length, path).toBeGreaterThanOrEqual(3);
    // All there within half a second.
    expect(Math.max(...ends), path).toBeLessThanOrEqual(500);
  }
});
