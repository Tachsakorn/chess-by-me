import { expect, test, type Page } from '@playwright/test';
import { seed, usePhoneFont } from './support';
import { ALL, ENGINE, PUZZLE, card, mainTool, play, toolbar } from './studySupport';

/**
 * One bottom bar on every screen with a board (owner, 2026-12-31, option C): a white group of
 * tools, each an icon with its word under it, and the main action a blue button of its own at the
 * right, where the screen has one. The same size and the same place on Review, Analysis, a Study
 * puzzle and Mirror play; words on a wide screen too.
 */
const REVIEW = `/review/${encodeURIComponent('lichess:f6WkG3uO')}`;
const ANALYSIS = '/analysis?moves=e2e4,e7e5,g1f3,b8c6';
const steps = (page: Page) => page.getByRole('navigation', { name: 'Step through the game' });
const game = (page: Page) => page.getByRole('navigation', { name: 'Game actions' });

/** The bar as drawn: its row, and every button with its word and whether the word fits. */
async function measure(page: Page, name: string) {
  const bar = page.getByRole('navigation', { name });
  await expect(bar.getByRole('button').first()).toBeVisible();
  return bar.evaluate((nav) => {
    const buttons = [...nav.querySelectorAll('button')].map((el) => {
      const box = el.getBoundingClientRect();
      return {
        word: el.innerText.trim(),
        main: el.hasAttribute('data-primary'),
        icon: el.querySelector('svg') !== null,
        fits: el.scrollWidth <= el.clientWidth,
        left: box.left,
        right: box.right,
        top: box.top,
        bottom: box.bottom,
        width: box.width,
        height: box.height,
      };
    });
    const group = nav.querySelector('[data-tools]')!.getBoundingClientRect();
    const last = nav.lastElementChild!.getBoundingClientRect();
    return {
      buttons,
      row: [group.left, last.right, group.top, group.bottom].map(Math.round),
      scroll: document.scrollingElement!.scrollHeight - window.innerHeight,
    };
  });
}

async function mirrorGame(page: Page): Promise<void> {
  await page.goto('/mirror');
  await page.getByRole('radio', { name: 'White' }).click();
  await page.getByRole('button', { name: /^Play( Mirror)?$/ }).click();
  await page.waitForURL(/\/mirror\/play$/);
  // "Building your Mirror" first, then the board.
  await page.locator('cg-container').first().waitFor({ timeout: ENGINE });
}

for (const [width, height, phone] of [
  [320, 568, true],
  [375, 667, true],
  [390, 844, true],
  [820, 1180, true],
  [900, 820, false],
  [1024, 768, true],
  [1180, 820, true],
  [1280, 820, false],
] as const) {
  test.describe(`${width}x${height}`, () => {
    test.use({ viewport: { width, height }, isMobile: phone, hasTouch: phone });

    test(`bottom bar - ${width}x${height}: one bar, in one place, on all four board screens`, async ({
      page,
    }) => {
      test.setTimeout(90_000);
      const wide = width >= 900;
      await seed(page, REVIEW, ALL);
      const review = await measure(page, 'Step through the game');
      await page.goto(ANALYSIS);
      const analysis = await measure(page, 'Step through the game');
      await page.goto(PUZZLE);
      const study = await measure(page, 'Puzzle actions');
      await mirrorGame(page);
      const mirror = await measure(page, 'Game actions');

      const words = (bar: typeof review) => bar.buttons.map((b) => b.word);
      expect(words(review)).toEqual(
        wide
          ? ['Show', 'Best', 'Flip', 'Start', 'End', 'Back', 'Next']
          : ['Show', 'Best', 'Flip', 'Next'],
      );
      expect(words(analysis)).toEqual(['Flip', 'Start', 'End', 'Back', 'Next']);
      expect(words(study)).toEqual(['Hint', 'Skip']);
      expect(words(mirror)).toEqual(expect.arrayContaining(['Offer draw', 'Resign']));

      for (const [name, bar] of Object.entries({ review, analysis, study, mirror })) {
        expect(bar.row, `${name}: the same place`).toEqual(review.row);
        expect(bar.scroll, `${name}: no page scroll`).toBeLessThanOrEqual(0);
        for (const [i, b] of bar.buttons.entries()) {
          const at = `${name}, ${b.word}`;
          expect(b.width, `${at}: width`).toBeGreaterThanOrEqual(43.9);
          expect(b.height, `${at}: height`).toBeGreaterThanOrEqual(43.9);
          expect(b.fits, `${at}: its word fits`).toBe(true);
          // Icon and word on every tool; the main action is a word on blue, always last.
          expect(b.icon, `${at}: icon`).toBe(!b.main);
          if (b.main) expect(i, `${at}: last`).toBe(bar.buttons.length - 1);
          if (i > 0)
            expect(b.left, `${at}: clear`).toBeGreaterThanOrEqual(bar.buttons[i - 1]!.right);
        }
      }
      // The main action: Next where the screen steps through moves; none before a try or in a game.
      expect(review.buttons.filter((b) => b.main)).toHaveLength(1);
      expect(analysis.buttons.filter((b) => b.main)).toHaveLength(1);
      expect([...study.buttons, ...mirror.buttons].filter((b) => b.main)).toHaveLength(0);
    });
  });
}

/**
 * The words of a finished puzzle in a font wider than Windows' own (9px over the margin at 320 in
 * the cloud, 2026-12-31): their widths in Segoe UI with every letter 0.65px further apart.
 */
const WIDE_WORDS: Record<string, number> = {
  'Try again': 55.7,
  'Game Review': 80.3,
  'Next puzzle': 98,
};

// The longest words a bar has to hold: a puzzle that is over, on the narrowest phone and column.
for (const [width, height] of [
  [320, 568],
  [1024, 768],
] as const) {
  test(`bottom bar - ${width}x${height}: a finished puzzle's three buttons fit whole`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height });
    await seed(page, PUZZLE, ALL);
    await card(page).waitFor();
    await usePhoneFont(page);
    await play(page, 'g5', 'h4');
    await expect(card(page)).toHaveAttribute('data-stage', 'wrong', { timeout: ENGINE });
    const tried = await measure(page, 'Puzzle actions');
    expect(tried.buttons.map((b) => b.word)).toEqual(['Hint', 'Answer', 'Try again']);
    await expect(mainTool(page)).toHaveText('Try again');
    await page.getByRole('button', { name: 'Show answer' }).click();
    await expect(mainTool(page)).toHaveText('Next puzzle');
    const over = await measure(page, 'Puzzle actions');
    expect(over.buttons.map((b) => b.word)).toEqual(['Try again', 'Game Review', 'Next puzzle']);
    expect(over.row).toEqual(tried.row);
    for (const b of [...tried.buttons, ...over.buttons]) {
      expect(b.fits, b.word).toBe(true);
      expect(b.width, b.word).toBeGreaterThanOrEqual(43.9);
    }
    // The words made as wide as WIDE_WORDS, whatever this computer's font (letters added to a font
    // already wider than Windows' own made them wider than any phone's): the row still ends at the
    // bar's edge.
    const { past, words } = await toolbar(page).evaluate((nav, wide) => {
      const range = document.createRange();
      const widths = () =>
        [...nav.querySelectorAll('button')].map((button) => {
          range.selectNodeContents(button.querySelector('span:last-child') ?? button);
          return {
            button,
            word: button.innerText.trim(),
            width: range.getBoundingClientRect().width,
          };
        });
      // The blue button has a letter spacing of its own: measured without it.
      for (const { button } of widths()) button.style.letterSpacing = '0px';
      for (const { button, word, width } of widths()) {
        button.style.letterSpacing = `${(wide[word]! - width) / word.length}px`;
      }
      return {
        past:
          nav.lastElementChild!.getBoundingClientRect().right - nav.getBoundingClientRect().right,
        words: widths().map(({ word, width }) => ({ word, width })),
      };
    }, WIDE_WORDS);
    for (const { word, width } of words) {
      expect(Math.abs(width - WIDE_WORDS[word]!), `${word}: as wide as asked`).toBeLessThan(0.5);
    }
    expect(past).toBeLessThanOrEqual(0.5);
  });
}

test('bottom bar - the spoken names hold the words shown, and what each step does', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 820 });
  await seed(page, ANALYSIS);
  const bar = steps(page);
  const names = await bar
    .getByRole('button')
    .evaluateAll((list) => list.map((el) => el.getAttribute('aria-label')));
  expect(names).toEqual(['Flip board', 'Go to start', 'Go to end', 'Back one move', 'Next move']);
  const button = (name: string) => bar.getByRole('button', { name, exact: true });
  await button('Go to start').click();
  await expect(button('Go to start')).toBeDisabled();
  await expect(button('Back one move')).toBeDisabled();
  await button('Next move').click();
  await expect(button('Back one move')).toBeEnabled();
  await button('Go to end').click();
  await expect(button('Next move')).toBeDisabled();
  await expect(button('Go to end')).toBeDisabled();
  // Held down, Next keeps stepping; so does Back.
  await button('Back one move').hover();
  await page.mouse.down();
  await expect(button('Go to start')).toBeDisabled({ timeout: 4_000 });
  await page.mouse.up();
});

test('bottom bar - a phone on its side: every button of the review is there, none over another', async ({
  page,
}) => {
  for (const [width, height] of [
    [844, 390],
    [667, 375],
  ] as const) {
    await page.setViewportSize({ width, height });
    await seed(page, REVIEW, ALL);
    const { buttons, scroll } = await measure(page, 'Step through the game');
    expect(buttons).toHaveLength(7);
    expect(scroll).toBeLessThanOrEqual(0);
    for (const [i, b] of buttons.entries()) {
      // 844 wide: a finger's 44. The smallest phones have a 315px column for seven buttons.
      expect(b.width, `${width}: ${b.word}`).toBeGreaterThanOrEqual(width >= 844 ? 43.9 : 32);
      expect(b.height).toBeGreaterThanOrEqual(43.9);
      expect(b.fits, `${width}: ${b.word} fits`).toBe(true);
      expect(b.right).toBeLessThanOrEqual(width);
      if (i > 0) expect(b.left).toBeGreaterThanOrEqual(buttons[i - 1]!.right);
    }
  }
});

test('bottom bar - Mirror: the game actions, then Share, Play again and the blue Review', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await seed(page, '/', ALL);
  await mirrorGame(page);
  await expect(page.getByText('Getting the engine ready')).toHaveCount(0, { timeout: ENGINE });
  await play(page, 'e2', 'e4');
  // A game with a reply in it: it is saved when it ends, so it can be reviewed.
  await expect(page.getByRole('list', { name: 'Moves' }).getByRole('listitem')).toHaveCount(2, {
    timeout: ENGINE,
  });
  const before = await measure(page, 'Game actions');
  await game(page).getByRole('button', { name: 'Resign' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Resign' }).click();
  const main = game(page).locator('[data-primary]');
  await expect(main).toHaveText('Review');
  const after = await measure(page, 'Game actions');
  expect(after.buttons.map((b) => b.word)).toEqual(['Share', 'Play again', 'Review']);
  // The bar does not move when the game ends.
  expect(after.row).toEqual(before.row);
});
