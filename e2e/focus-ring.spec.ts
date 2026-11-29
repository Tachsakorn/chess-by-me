import { expect, test, webkit, type Browser, type Page } from '@playwright/test';
import { seed } from './support';

/**
 * The focus ring of a sheet's first button (owner, 2026-11-27, iPhone screenshot): a sheet opened
 * with a finger or a mouse shows no ring on Cancel, which it focuses for safety; a sheet opened
 * from the keyboard still shows it. Safari draws the ring after a tap where Chromium does not, so
 * the check runs in WebKit too when it is installed (it is not in the cloud sessions).
 */
const cancel = (page: Page) =>
  page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' });
const outline = (page: Page) =>
  cancel(page).evaluate((button) => getComputedStyle(button).outlineStyle);

async function check(page: Page, touch: boolean): Promise<void> {
  await seed(page, '/settings');
  await page.getByRole('link', { name: /Lichess/ }).click();
  const disconnect = page.getByRole('button', { name: 'Disconnect' });

  if (touch) await disconnect.tap();
  else await disconnect.click();
  await expect(cancel(page)).toBeFocused();
  expect(await outline(page)).toBe('none');
  if (touch) await cancel(page).tap();
  else await cancel(page).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);

  await disconnect.focus();
  await page.keyboard.press('Enter');
  await expect(cancel(page)).toBeFocused();
  expect(await outline(page)).not.toBe('none');
}

test('focus ring - none on Cancel after a click, shown after the keyboard', async ({ page }) => {
  await check(page, false);
});

test('focus ring - none on Cancel after a tap in WebKit (Safari)', async () => {
  let browser: Browser;
  try {
    // The config's Edge channel is for Chromium only.
    browser = await webkit.launch({ channel: undefined });
  } catch {
    test.skip(true, 'WebKit is not installed here');
    return;
  }
  try {
    const context = await browser.newContext({
      baseURL: 'http://localhost:5317',
      viewport: { width: 390, height: 844 },
      hasTouch: true,
    });
    await check(await context.newPage(), true);
  } finally {
    await browser.close();
  }
});
