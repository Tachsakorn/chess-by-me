import { expect, test, type Locator } from '@playwright/test';
import { seed } from './support';

/**
 * One button system (2026-12-06, base.css .btn-primary / .btn-secondary): every main button the
 * same height, a disabled button a flat grey with grey words (never a faded blue, which reads as
 * half-on), and a busy one keeps its blue and shows a spinner before its words.
 */
const style = (button: Locator) =>
  button.evaluate((el) => {
    const own = getComputedStyle(el);
    const before = getComputedStyle(el, '::before');
    return {
      background: own.backgroundColor,
      opacity: own.opacity,
      // rounded: Home's card may still be easing in by a hair
      height: Math.round(el.getBoundingClientRect().height),
      spinner: before.content !== 'none' && before.content !== 'normal',
    };
  });

test('buttons - disabled is flat grey, busy keeps the blue with a spinner', async ({ page }) => {
  // Lichess never answers here, so the check of the name stays busy.
  await page.route('https://lichess.org/**', () => {});
  await page.goto('/connect');
  const button = page.getByRole('button', { name: 'Continue' });
  await expect(button).toBeDisabled();
  const off = await style(button);
  expect(off.background).toBe('rgb(236, 236, 240)');
  expect(off.opacity).toBe('1');
  expect(off.spinner).toBe(false);

  await page.getByRole('textbox').fill('someone');
  await expect(button).toBeEnabled();
  // (after the 120ms colour change from grey)
  await expect.poll(async () => (await style(button)).background).toBe('rgb(87, 112, 154)');
  await button.click();
  const busy = page.locator('button[aria-busy="true"]');
  await expect(busy).toHaveText('Checking…');
  const working = await style(busy);
  expect(working.background).toBe('rgb(87, 112, 154)');
  expect(working.spinner).toBe(true);
});

test('buttons - the move bar Next is flat grey when there is no next move', async ({ page }) => {
  // Board, Review and Mirror share this bar: the analysis board starts with nothing to step to.
  await seed(page, '/analysis');
  const next = page.getByRole('button', { name: 'Next move' });
  await expect(next).toBeDisabled();
  const off = await style(next);
  expect(off.background).toBe('rgb(236, 236, 240)');
  expect(off.opacity).toBe('1');

  // With a move to step to it is the blue main button again.
  await seed(page, '/analysis?moves=e2e4,e7e5');
  await page.getByRole('button', { name: 'Previous move' }).click();
  await expect(next).toBeEnabled();
  await expect.poll(async () => (await style(next)).background).toBe('rgb(87, 112, 154)');
});

test('buttons - every main button is 50 high', async ({ page }) => {
  await seed(page, '/');
  const heights: number[] = [];
  heights.push((await style(page.getByRole('link', { name: 'Continue review' }))).height);
  await page.getByRole('link', { name: 'Board' }).click();
  heights.push((await style(page.getByRole('button', { name: 'Review game' }))).height);
  await page.getByRole('link', { name: 'Mirror' }).click();
  heights.push((await style(page.getByRole('button', { name: /^Play/ }))).height);
  expect(heights).toEqual([50, 50, 50]);
});
