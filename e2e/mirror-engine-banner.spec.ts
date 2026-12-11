import { expect, test, type Page } from '@playwright/test';

/**
 * Mirror play on a slow phone (owner, 2026-12-10, option ก): while the engine is still loading the
 * banner says "Getting the engine ready", never "Your move", and it says "Your move" only once the
 * board takes moves; the first move then works. The CPU is slowed and the engine's WebAssembly
 * file held back until the banner has been checked.
 */
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const REPLY = 30_000;

async function tap(page: Page, from: string, to: string): Promise<void> {
  for (const square of [from, to]) {
    const spot = await page.evaluate((name) => {
      const board = document.querySelector('cg-board')!;
      const box = board.getBoundingClientRect();
      const file = 'abcdefgh'.indexOf(name[0]!);
      const rank = Number(name[1]) - 1;
      return {
        x: box.left + ((file + 0.5) * box.width) / 8,
        y: box.top + ((7 - rank + 0.5) * box.height) / 8,
      };
    }, square);
    await page.mouse.click(spot.x, spot.y);
  }
}

test('mirror play - a slow engine: the banner waits, then the first move works', async ({
  page,
}) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/engines/*.wasm', async (route) => {
    await held;
    await route.fallback();
  });

  await page.goto('/mirror');
  await page.getByRole('radio', { name: 'White' }).click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page).toHaveURL(/\/mirror\/play$/);
  await page.locator('cg-board').waitFor();

  const banner = page.getByRole('status');
  await expect(banner).toHaveText('Getting the engine ready');
  await expect(page.getByText('Your move')).toHaveCount(0);
  // Said once on a phone: in the banner, not again above the actions.
  await expect(page.getByText('Getting the engine ready')).toHaveCount(1);
  // A tap now does nothing, and the banner never said it could.
  await tap(page, 'e2', 'e4');
  const moves = page.getByRole('list', { name: 'Moves' }).getByRole('listitem');
  await expect(moves).toHaveCount(0);

  release();
  await expect(banner).toHaveText('Your move', { timeout: REPLY });
  await expect(page.getByText('Getting the engine ready')).toHaveCount(0);
  await tap(page, 'e2', 'e4');
  await expect(moves).toHaveCount(2, { timeout: REPLY });
  await expect(banner).toHaveText('Your move');
});
