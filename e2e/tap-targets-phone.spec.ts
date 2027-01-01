import { expect, test, type Page } from '@playwright/test';
import { screens } from './a11yScreens';
import { seed } from './support';

/**
 * Accessibility round 1: on a phone every control takes a finger over at least 44x44
 * (DESIGN.md section 4). Every button, link, field, tab and switch of every screen is brought to
 * the middle and measured where a finger lands, from its centre outwards, so an invisible target
 * counts, and one that is cut off by its holder or covered by its neighbour does not.
 */
test.describe.configure({ mode: 'parallel' });

const MIN = 44;
/**
 * The one exception: the compact rows of the Moves tab (review and Analysis, on a phone and an
 * upright iPad) are 32 high, the owner's choice (2026-12-31), so more moves show at once. They are
 * still 44 wide, and a tap anywhere in the 32 is theirs.
 */
const COMPACT_ROW = 32;

function tooSmall(page: Page): Promise<string[]> {
  return page.evaluate(
    ({ min, compactRow }) => {
      const controls =
        'a[href], button, input, select, textarea, summary, ' +
        '[role=button], [role=tab], [role=radio], [role=switch], [role=combobox], [role=option], [role=slider]';
      const holder = document.querySelector('dialog[open]') ?? document;
      const small: string[] = [];
      for (const el of holder.querySelectorAll<HTMLElement>(controls)) {
        const drawn = el.getBoundingClientRect();
        if (!el.checkVisibility({ visibilityProperty: true }) || drawn.width < 2) continue;
        el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
        const box = el.getBoundingClientRect();
        const x = box.left + box.width / 2;
        const y = box.top + box.height / 2;
        const hit = (dx: number, dy: number) => {
          const top = document.elementFromPoint(x + dx, y + dy);
          const label = top?.closest('label');
          return !!top && (el.contains(top) || label?.control === el);
        };
        // Half pixels at both ends: a 44px box whose edge is at .5 is hit over 43 to 45 points.
        const reach = (dx: number, dy: number) => {
          let n = 0;
          while (n < min && hit(dx * (n + 0.5), dy * (n + 0.5))) n += 0.5;
          return n;
        };
        const width = reach(1, 0) + reach(-1, 0);
        const height = reach(0, 1) + reach(0, -1);
        const tall = el.closest('[class*="compactTable"]') ? compactRow : min;
        if (width < min - 0.5 || height < tall - 0.5) {
          const name = el.getAttribute('aria-label') ?? el.textContent ?? '';
          small.push(`${name.trim().slice(0, 40)}: ${width}x${height}`);
        }
      }
      return small;
    },
    { min: MIN, compactRow: COMPACT_ROW },
  );
}

/** Mirror against a level, one move typed: every button of the game is on. */
async function mirrorGame(page: Page): Promise<void> {
  await page.goto('/mirror');
  await page.getByRole('radio', { name: 'White' }).click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.locator('cg-board').waitFor();
  await page.keyboard.press('Tab');
  const field = page.getByRole('textbox', { name: 'Your move' });
  await expect(field).toBeEditable({ timeout: 30_000 });
  await field.fill('e4');
  await field.press('Enter');
  await expect(page.locator('[data-bot-said]')).toHaveText(/played/, { timeout: 30_000 });
}

const REVIEW = '/review/lichess%3ALAGvRNey';
const states: { name: string; open: (page: Page) => Promise<void> }[] = [
  ...screens,
  {
    name: 'Review, Moves',
    open: async (page) => {
      await seed(page, REVIEW);
      await page.getByRole('tab', { name: 'Moves' }).click();
    },
  },
  { name: 'Review, not analyzed', open: (page) => seed(page, '/review/lichess%3AHKl8S22m') },
  {
    name: 'Analysis, Moves',
    open: async (page) => {
      await seed(page, '/analysis?moves=e2e4,e7e5,g1f3,b8c6');
      await page.getByRole('tab', { name: 'Moves' }).click();
    },
  },
  {
    name: 'Analysis settings',
    open: async (page) => {
      await seed(page, '/analysis');
      await page.getByRole('button', { name: 'Analysis settings' }).click();
      await page.locator('dialog[open]').waitFor();
    },
  },
  {
    name: 'Mirror, time control',
    open: async (page) => {
      await seed(page, '/mirror');
      await page.getByRole('button', { name: /Time control/ }).click();
      await page.locator('dialog[open]').waitFor();
    },
  },
  { name: 'Mirror, move field', open: mirrorGame },
  {
    name: 'Mirror, resign?',
    open: async (page) => {
      await mirrorGame(page);
      await page.getByRole('button', { name: 'Resign' }).click();
      await page.getByRole('alertdialog').waitFor();
    },
  },
  {
    name: 'Mirror, end of the game',
    open: async (page) => {
      await mirrorGame(page);
      await page.getByRole('button', { name: 'Resign' }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Resign' }).click();
      await page.getByRole('button', { name: 'Play again' }).waitFor();
      await expect(page.locator('dialog[open]')).toHaveCount(0);
    },
  },
];

for (const [width, height] of [
  [390, 844],
  [320, 568],
] as const) {
  test.describe(`${width}x${height}`, () => {
    test.use({
      viewport: { width, height },
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
    });
    for (const state of states) {
      test(`tap targets - ${state.name} at ${width}x${height}: all at least 44x44`, async ({
        page,
      }) => {
        await state.open(page);
        await page.waitForTimeout(400);
        expect(await tooSmall(page)).toEqual([]);
      });
    }
  });
}

test('tap targets - the compact Moves rows are 32 high, on a phone and an upright iPad', async ({
  page,
}) => {
  for (const [width, height] of [
    [390, 844],
    [820, 1180],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const path of [REVIEW, '/analysis?moves=e2e4,e7e5,g1f3,b8c6']) {
      await seed(page, path);
      await page.getByRole('tab', { name: 'Moves' }).click();
      const row = page.locator('[class*="compactTable"] li').first();
      expect((await row.boundingBox())!.height, `${path} at ${width}`).toBeCloseTo(COMPACT_ROW, 1);
    }
  }
});

test('tap targets - the room for the filter pills moves nothing on Games', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, '/games');
  const list = page.getByRole('tablist').first();
  const pill = (await list.getByRole('tab').first().boundingBox())!;
  // 12 over the pills as drawn, and 4 under them, inside the pinned bar (GamesScreen.module.css).
  const bar = (await list.locator('..').boundingBox())!;
  expect(pill.y - bar.y).toBe(12);
  expect(bar.y + bar.height - (pill.y + pill.height)).toBe(4);
});
