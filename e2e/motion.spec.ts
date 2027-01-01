import { expect, test, type Page } from '@playwright/test';
import { motions, recordMotion, seed } from './support';

/**
 * Every change moves (2026-12-06): a sheet rises when it opens and sinks when it closes, a tab's
 * content eases in, a message that appears in place fades up. With reduced motion nothing slides,
 * but a sheet still fades. Read from what the page wrote down (recordMotion), never by catching a
 * short animation while it runs.
 */
/** What the sheets did, in order: "start sheet-rise", "end sheet-rise", ..., "close". */
const sheetMoves = async (page: Page) =>
  (await motions(page))
    .filter((one) => one.tag === 'dialog')
    .map((one) => `${one.what} ${one.name}`.trim());
/** How many times the content of the panel `id` was eased in. */
const swaps = async (page: Page, id: string) =>
  (await motions(page)).filter((one) => one.what === 'script' && one.id === id).length;

const shortcuts = (page: Page) => page.getByRole('dialog', { name: 'Keyboard shortcuts' });

test.beforeEach(({ page }) => recordMotion(page));

test('motion - a sheet rises when it opens and sinks before it closes', async ({ page }) => {
  await seed(page, '/review/lichess%3ALAGvRNey');
  await page.keyboard.press('?');
  const sheet = shortcuts(page);
  await expect(sheet).toBeVisible();
  const rose = ['start sheet-rise', 'end sheet-rise'];
  await expect.poll(() => sheetMoves(page)).toEqual(rose);

  // Escape: the sheet sinks to the end, and only then closes.
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  const sank = [...rose, 'start sheet-sink', 'end sheet-sink', 'close'];
  await expect.poll(() => sheetMoves(page)).toEqual(sank);
  // (closed, it is out of the accessibility tree)
  const element = page.locator('dialog').filter({ hasText: 'Keyboard shortcuts' });
  await expect(element).not.toHaveAttribute('data-closing');

  // Opened again it rises again (nothing left over from closing).
  await page.keyboard.press('?');
  await expect(sheet).toBeVisible();
  await expect.poll(() => sheetMoves(page)).toEqual([...sank, ...rose]);
});

test('motion - a tab eases its content in', async ({ page }) => {
  await seed(page, '/review/lichess%3ALAGvRNey');
  // Not on first show: the screen's own arrival covers that.
  expect(await swaps(page, 'review-panel')).toBe(0);
  await page.getByRole('tab', { name: 'Summary' }).click();
  await expect.poll(() => swaps(page, 'review-panel')).toBe(1);

  await page.goto('/analysis?moves=e2e4,e7e5');
  await page.getByRole('tab', { name: 'Moves' }).click();
  await expect.poll(() => swaps(page, 'analysis-panel')).toBe(1);
});

test('motion - with reduced motion a sheet fades instead of sliding', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seed(page, '/review/lichess%3ALAGvRNey');
  await page.keyboard.press('?');
  const sheet = shortcuts(page);
  await expect(sheet).toBeVisible();
  await expect.poll(() => sheetMoves(page)).toEqual(['start fade-in', 'end fade-in']);
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  expect((await sheetMoves(page)).filter((move) => move.includes('sheet-'))).toEqual([]);
});

test('motion - a board arrives: it fades in and its pieces settle, already in place', async ({
  page,
}) => {
  await page.goto('/analysis?moves=e2e4,e7e5,g1f3,b8c6');
  const arrived = async () =>
    (await motions(page)).filter(
      (one) => one.what === 'start' && one.tag === 'piece' && one.name.includes('piece-arrive'),
    );
  await expect.poll(async () => (await arrived()).length).toBe(32);
  const pieces = await arrived();
  // The position itself from the start: nothing slides over from the opening position.
  expect(pieces.some((piece) => piece.sliding)).toBe(false);
  expect(pieces.every((piece) => piece.arriving)).toBe(true);
  // Only on arrival: later pieces (a capture taken back, a promotion) just appear.
  await expect(page.locator('[data-arriving]')).toHaveCount(0);
  expect(await arrived()).toHaveLength(32);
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
  await expect(page.getByRole('heading', { name: 'Chess by me' })).toBeVisible();
  for (const part of ['connect-board', 'title-letter', 'connect-in']) {
    await expect
      .poll(async () => (await motions(page)).some((one) => one.name.includes(part)), part)
      .toBe(true);
  }
  await page.getByRole('radio', { name: 'Chess.com' }).click();
  await expect(page.getByText('Chess.com username', { exact: true })).toBeVisible();
  const eased = async () =>
    (await motions(page)).filter(
      (one) => one.what === 'script' && one.text === 'Chess.com username',
    );
  await expect.poll(async () => (await eased()).length).toBe(1);
});

test('motion - Privacy and Licenses ease in, short', async ({ page }) => {
  for (const path of ['/settings/privacy', '/settings/licenses']) {
    await page.goto(path);
    await page.locator('h1').waitFor();
    const lists = async () =>
      (await motions(page)).filter((one) => one.what === 'start' && one.name === 'list-in');
    await expect.poll(async () => (await lists()).length, path).toBeGreaterThanOrEqual(3);
    const ends = (await lists()).map((one) => one.ends);
    // All there within half a second.
    expect(Math.max(...ends), path).toBeLessThanOrEqual(500);
  }
});
