import { expect, test, type Locator, type Page } from '@playwright/test';
import { seed, usePhoneFont } from './support';

/**
 * The UX review of 2026-12-11, round 2 (plan: docs/superpowers/plans/2027-01-01-ux-round-2.md,
 * the owner's eight picks of 2027-01-01). One block per item, named by its number in the review.
 */

const REVIEW = `/review/${encodeURIComponent('lichess:LAGvRNey')}`;

/** How light a colour is, 0 (black) to 255 (white). */
const light = (rgb: string): number => {
  const [r = 0, g = 0, b = 0] = (rgb.match(/[\d.]+/g) ?? []).map(Number);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

// Item 33: in dark, Black's dot was the light one, and the black pieces taken could not be seen.
for (const theme of ['light', 'dark'] as const) {
  test(`ux round 2 - item 33, ${theme}: White's dot is the light one, and taken black pieces show`, async ({
    page,
  }) => {
    await page.addInitScript((value) => localStorage.setItem('cbm.theme', value), theme);
    await seed(page, REVIEW, 'LAGvRNey', 60);
    const look = (side: 'white' | 'black') =>
      page.locator(`[data-strip="${side}"]`).evaluate((strip) => ({
        dot: getComputedStyle(strip.querySelector('span > span')!).backgroundColor,
        pieces: [...strip.querySelectorAll('img')].map((img) => getComputedStyle(img).filter),
      }));
    const white = await look('white');
    const black = await look('black');
    expect(light(white.dot)).toBeGreaterThan(200);
    expect(light(black.dot)).toBeLessThan(60);
    // White's strip holds the black pieces it took; the white ones on Black's need no outline.
    expect(white.pieces.length).toBeGreaterThan(0);
    expect(black.pieces.length).toBeGreaterThan(0);
    for (const filter of white.pieces) {
      if (theme === 'dark') expect(filter).toContain('drop-shadow');
      else expect(filter).toBe('none');
    }
    for (const filter of black.pieces) expect(filter).toBe('none');
  });
}

const CORS = { 'Access-Control-Allow-Origin': '*' };

/** Both sites answered here: no player and no game is ever found, or `status` for every request.
 *  They answer once `ready` is done. */
async function sitesAnswer(
  page: Page,
  status = 404,
  ready: Promise<void> = Promise.resolve(),
): Promise<void> {
  await page.route(/^https:\/\/(lichess\.org|api\.chess\.com)\//, async (route) => {
    await ready;
    return status === 404 && route.request().url().includes('/api/player/autocomplete')
      ? route.fulfill({ json: { result: [] }, headers: CORS })
      : route.fulfill({ status, headers: CORS });
  });
}

/** The app's one look for a failure: small, in the error colour, read out at once. */
async function expectErrorColour(page: Page, words: string): Promise<Locator> {
  const alert = page.getByRole('alert').filter({ hasText: words });
  await expect(alert).toHaveText(words);
  const colours = await alert.evaluate((el) => {
    const probe = document.createElement('i');
    probe.style.color = 'var(--q-blunder-text)';
    el.append(probe);
    const wanted = getComputedStyle(probe).color;
    probe.remove();
    return { wanted, is: getComputedStyle(el).color, size: getComputedStyle(el).fontSize };
  });
  expect(colours.is).toBe(colours.wanted);
  expect(colours.size).toBe('13px');
  return alert;
}

/** The same, right under its field. */
async function expectErrorUnder(page: Page, field: string, words: string): Promise<void> {
  const alert = await expectErrorColour(page, words);
  const box = (await page.locator(field).boundingBox())!;
  const line = (await alert.boundingBox())!;
  const gap = line.y - (box.y + box.height);
  expect(gap).toBeGreaterThanOrEqual(0);
  expect(gap).toBeLessThanOrEqual(24);
  expect(line.x).toBeGreaterThanOrEqual(0);
  expect(line.x + line.width).toBeLessThanOrEqual(page.viewportSize()!.width);
}

// Item 42: a link that fails looks like a PGN that fails.
for (const [link, words, status] of [
  ['https://example.com/game', "That isn't a Lichess or Chess.com game link.", 404],
  ['https://lichess.org/abcdefgh', "This game couldn't be loaded.", 404],
  ['https://lichess.org/abcdefgh', 'Lichess or Chess.com is busy. Try again in a moment.', 429],
] as const) {
  test(`ux round 2 - item 42: on Board, "${words}" is an error under the field`, async ({
    page,
  }) => {
    await sitesAnswer(page, status);
    await page.goto('/dev/seed/?none=1&bg=off&go=%2Fsearch');
    await page.waitForURL(/\/search$/);
    const field = page.getByRole('textbox', { name: 'Game link or PGN' });
    await field.fill(link);
    await page.getByRole('button', { name: 'Review game' }).click();
    await expectErrorUnder(page, '#review-field', words);
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(field).toHaveAccessibleDescription(words);
    // Typing again takes it away.
    await field.fill('1. e4');
    await expect(page.getByText(words)).toHaveCount(0);
    await expect(field).toHaveAttribute('aria-invalid', 'false');
  });
}

// Item 43: the same error line, right under the player search field.
for (const [width, height] of [
  [390, 844],
  [320, 568],
] as const) {
  test(`ux round 2 - item 43, ${width}x${height}: no such player is an error under the field`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    let answer = () => {};
    await sitesAnswer(page, 404, new Promise((done) => (answer = done)));
    await page.goto('/dev/seed/?none=1&bg=off&go=%2Fsearch');
    await page.waitForURL(/\/search$/);
    await page.getByRole('button', { name: /Find a player/ }).click();
    const field = page.getByRole('searchbox');
    await field.fill('nobodyzzz');
    // The wait is not an error: it stays grey.
    await expect(page.getByText('Searching…')).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    answer();
    const words = 'No player named “nobodyzzz” on Lichess or Chess.com.';
    await expectErrorUnder(page, 'form[role="search"]', words);
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(field).toHaveAccessibleDescription(words);
    // The next letter takes it away at once, before the next search.
    await field.press('a');
    await expect(page.getByRole('alert')).toHaveCount(0, { timeout: 500 });
  });
}

test('ux round 2 - item 43: one letter is not searched, so it is never an error', async ({
  page,
}) => {
  await sitesAnswer(page);
  await page.goto('/dev/seed/?none=1&bg=off&go=%2Fsearch');
  await page.waitForURL(/\/search$/);
  await page.getByRole('button', { name: /Find a player/ }).click();
  await page.getByRole('searchbox').fill('h');
  await page.waitForTimeout(1200);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('ux round 2 - items 42 and 43: a search or a link left behind shows no error on the other page', async ({
  page,
}) => {
  let answer = () => {};
  await sitesAnswer(page, 404, new Promise((done) => (answer = done)));
  await page.goto('/dev/seed/?none=1&bg=off&go=%2Fsearch');
  await page.waitForURL(/\/search$/);
  const board = page.getByRole('textbox', { name: 'Game link or PGN' });
  const player = page.getByRole('searchbox');

  // A link still loading when Find a player opens.
  await board.fill('https://lichess.org/abcdefgh');
  await page.getByRole('button', { name: 'Review game' }).click();
  await expect(page.getByText('Searching…')).toBeVisible();
  await page.getByRole('button', { name: /Find a player/ }).click();
  answer();
  await page.waitForTimeout(500);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(player).toHaveAttribute('aria-invalid', 'false');

  // A name typed just before Back: its search never starts.
  await player.fill('nobodyzzz');
  await page.getByRole('button', { name: 'Back' }).click();
  await page.waitForTimeout(1500);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(board).toHaveAttribute('aria-invalid', 'false');
});

test('ux round 2 - item 42: a Chess.com name that fails is an error, the question is not', async ({
  page,
}) => {
  await sitesAnswer(page);
  await page.goto('/dev/seed/?none=1&bg=off&go=%2Fsearch');
  await page.waitForURL(/\/search$/);
  await page
    .getByRole('textbox', { name: 'Game link or PGN' })
    .fill('https://www.chess.com/game/live/123456789');
  await page.getByRole('button', { name: 'Review game' }).click();
  const name = page.getByRole('textbox', { name: 'Chess.com username' });
  await expect(name).toHaveAccessibleDescription(/Type the username of either player\./);
  await expect(name).toHaveAttribute('aria-invalid', 'false');
  await expect(page.getByRole('alert')).toHaveCount(0);

  await name.fill('nobodyzzz');
  await page.getByRole('button', { name: 'Find game' }).click();
  await expectErrorColour(page, 'No Chess.com player named “nobodyzzz”.');
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(name).toHaveAccessibleDescription('No Chess.com player named “nobodyzzz”.');
});

test('ux round 2 - item 43: a PGN error on Board does not follow to Find a player', async ({
  page,
}) => {
  await page.goto('/dev/seed/?none=1&bg=off&go=%2Fsearch');
  await page.waitForURL(/\/search$/);
  await page.getByRole('textbox', { name: 'Game link or PGN' }).fill('not a game');
  await page.getByRole('button', { name: 'Review game' }).click();
  await expect(page.getByRole('alert')).toHaveText("This PGN couldn't be read.");
  await page.getByRole('button', { name: /Find a player/ }).click();
  await expect(page.getByRole('searchbox')).toHaveAttribute('aria-invalid', 'false');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

// Item 45: the large title stays where it is from tab to tab.
for (const [width, height] of [
  [390, 844],
  [375, 667],
  [320, 568],
  [820, 1180],
  [1280, 820],
] as const) {
  test(`ux round 2 - item 45, ${width}x${height}: the five tab titles start at one height`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height });
    /** Where the title starts, once it is drawn and its font is in. */
    const top = async (name: string): Promise<number> => {
      const title = page.getByRole('heading', { level: 1, name, exact: true });
      await expect(title).toBeVisible();
      return title.evaluate(async (el) => {
        await document.fonts.ready;
        return el.getBoundingClientRect().top;
      });
    };
    const tops: Record<string, number> = {};
    for (const [name, path] of [
      ['Home', '/'],
      ['Games', '/games'],
      ['Study', '/study'],
      ['Mirror', '/mirror'],
      ['Board', '/search'],
    ] as const) {
      await seed(page, path);
      tops[name] = await top(name);
    }
    // Without an account Board has the way to Settings beside its title.
    await page.goto('/dev/seed/?none=1&bg=off&go=%2Fsearch');
    await page.waitForURL(/\/search$/);
    await expect(page.getByRole('link', { name: 'Settings' })).toBeVisible();
    tops['Board, no account'] = await top('Board');
    expect(tops).toEqual({
      Home: 20,
      Games: 20,
      Study: 20,
      Mirror: 20,
      Board: 20,
      'Board, no account': 20,
    });
  });
}

// Item 25: from a tablet up, Continue is under the username field, not at the foot of the screen.
for (const from of ['first launch', 'Settings'] as const) {
  for (const [width, height] of [
    [820, 1180],
    [1180, 820],
    [1280, 820],
    [390, 844],
  ] as const) {
    const phone = width < 600;
    test(`ux round 2 - item 25, ${width}x${height}, ${from}: Continue is ${phone ? 'by the thumb' : 'next to the field'}`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height });
      if (from === 'first launch') {
        await page.goto('/dev/seed/?none=1&bg=off&go=%2Fconnect');
        await page.waitForURL(/\/connect$/);
      } else {
        await seed(page, '/settings');
        await page.getByRole('link', { name: /Chess\.com/ }).click();
        await page.waitForURL(/\/connect/);
      }
      const field = (await page.getByRole('textbox').boundingBox())!;
      const button = (await page.getByRole('button', { name: 'Continue' }).boundingBox())!;
      const gap = button.y - (field.y + field.height);
      if (phone) expect(gap).toBeGreaterThan(80);
      else expect(gap).toBeCloseTo(24, 0);
    });
  }
}

// Item 26: Home's accuracies on one line, as on Summary.
for (const [width, height] of [
  [390, 844],
  [320, 568],
  [1280, 820],
] as const) {
  test(`ux round 2 - item 26, ${width}x${height}: Home has accuracy on one line, a long name cut, never a figure`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height });
    await seed(page, '/');
    await usePhoneFont(page);
    const group = page.getByRole('region', { name: 'Continue' });
    const cells = group.locator('dl > div');
    await expect(cells.nth(1)).toHaveText(/You\s*88\.5/);
    const measure = () =>
      group.locator('dl').evaluate((list) => {
        const line = list.parentElement!;
        const box = (el: Element) => el.getBoundingClientRect();
        const whole = (el: Element) => el.scrollWidth <= el.clientWidth;
        const names = [...list.querySelectorAll('dt > span:last-child')];
        return {
          height: box(line).height,
          ends: Math.max(...[...list.children].map((cell) => box(cell).right)) <= box(line).right,
          figures: [...list.querySelectorAll('dd')].every(whole),
          names: names.map(whole),
          ellipsis: names.map((name) => getComputedStyle(name).textOverflow),
        };
      });
    const usual = await measure();
    expect(usual.height).toBeLessThanOrEqual(26);
    // On the narrowest phone the other player's name is cut already, as it was in its box.
    expect(usual).toMatchObject({ ends: true, figures: true, names: [width > 320, true] });

    // The longest name Lichess allows is 20 letters, Chess.com's 25.
    await cells
      .nth(0)
      .locator('dt > span')
      .last()
      .evaluate((name) => (name.textContent = 'WWWWWWWWWWWWWWWWWWWWWWWWW'));
    const long = await measure();
    expect(long.height).toBe(usual.height);
    expect(long).toMatchObject({ ends: true, figures: true });
    expect(long.ellipsis[0]).toBe('ellipsis');
    // "You" is never the one that gives way.
    expect(long.names[1]).toBe(true);
  });
}
