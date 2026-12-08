import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * WCAG AA contrast of the token pairs the app draws (UI v5, 2026-11-29). Text needs 4.5:1, large
 * text (24px, or 18.66px bold) and graphics 3:1. Reads the real values from tokens.css, so a token
 * change that breaks a pair fails here. A token written as var(...) is followed to its hex.
 */
const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');

function token(name: string): string {
  // A space before the name, so --primary does not match inside --on-primary.
  const match = css.match(new RegExp(`\\s--${name}:\\s*([^;]+);`));
  if (!match) throw new Error(`no value for --${name}`);
  const value = match[1]!.trim();
  const alias = value.match(/^var\(--([a-z0-9-]+)\)$/);
  if (alias) return token(alias[1]!);
  if (!/^#[0-9a-fA-F]{6}$/.test(value)) throw new Error(`--${name} is not a hex colour: ${value}`);
  return value;
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

// The three grounds a thing can sit on: white lists and sheets, the page, a grey group.
const GROUNDS = ['bg', 'ground', 'fill'] as const;

// Kept below AA by the owner (2026-11-26): board coordinates, the amber cover word, the avatar.
// Move quality (owner, 2026-11-30): every icon (board badge, the dot in the label, the list
// badges, the graph dots) keeps the colour of the live app (main, 1.4.1), whatever its contrast;
// those under 3:1 are reported to the owner, not changed, and not checked here. Only the coloured
// word is checked: it takes the -text shade where the icon colour is under 4.5:1.
describe('token contrast', () => {
  const text: [string, string][] = [
    ['text', 'the text'],
    ['text-2', 'secondary text'],
    ['text-3', 'tertiary text'],
    ['accent-deep', 'a tertiary link, every green word'],
    ['danger', 'a destructive action'],
    ['positive', 'a rating that went up'],
    ['negative', 'a rating that went down'],
    ['q-excellent-text', 'the Excellent word'],
    ['q-brilliant-text', 'the Brilliant word'],
    ['q-great-text', 'the Great word'],
    ['q-best-text', 'the Best word'],
    ['q-good-text', 'the Good word'],
    ['q-book-text', 'the Book word'],
    ['q-inaccuracy-text', 'the Inaccuracy word'],
    ['q-mistake-text', 'the Mistake word'],
    ['q-blunder', 'the Blunder word'],
    ['q-blunder-text', 'the Blunder word (its own token)'],
  ];
  for (const ground of GROUNDS) {
    it.each(text)(`%s (%s) on --${ground}: 4.5:1`, (fg) => {
      expect(contrast(token(fg), token(ground))).toBeGreaterThanOrEqual(4.5);
    });
  }

  const graphics: [string, string][] = [
    ['border-strong', 'a secondary button or segmented outline'],
    ['switch-off', 'the switch off'],
    ['switch-on', 'the switch on'],
    ['q-checking', 'the checking dot'],
  ];
  for (const ground of GROUNDS) {
    it.each(graphics)(`%s (%s) on --${ground}: 3:1`, (fg) => {
      expect(contrast(token(fg), token(ground))).toBeGreaterThanOrEqual(3);
    });
  }

  const pairs: [string, string, string, number][] = [
    // Slate blue (owner, 2026-12-06): white words on the deeper blue primary button, at any size.
    ['the word on a primary button', 'on-primary', 'primary', 4.5],
    ['the word on a pressed primary button', 'on-primary', 'primary-pressed', 4.5],
    ['the selected tab on its tint', 'accent-deep', 'accent-tint', 4.5],
    ['a selected segment or chip', 'on-selected', 'selected', 4.5],
    ['grey text on the dark card', 'dark-card-text-2', 'dark-card', 4.5],
    // v6 (owner, 2026-11-30)
    ['the word over the primary button edge', 'on-primary', 'accent-ledge', 4.5],
    ['words on the save-failed card', 'on-dark', 'dark-card', 4.5],
    // Buttons (2026-12-06): the destructive one, the secondary one, a disabled one
    ['white on a destructive button', 'on-primary', 'danger-fill', 4.5],
    ['white on a pressed destructive button', 'on-primary', 'danger-fill-pressed', 4.5],
    ['the word on a secondary button', 'text', 'button-2-bg', 4.5],
    ['the word on a pressed secondary button', 'text', 'button-2-pressed', 4.5],
    ['the word on a disabled button', 'button-disabled-text', 'button-disabled-bg', 4.5],
    // Home (2026-12-06): the sync warning and the graph's White label
    ['words on the sync warning', 'text', 'warning-bg', 4.5],
    ['the sync warning icon', 'chip-amber', 'warning-bg', 3],
    ['the Retry word on the sync warning', 'accent-deep', 'warning-bg', 4.5],
    ['the White label on the graph', 'graph-white-label', 'graph-white', 4.5],
    ['grey text on a neutral chip', 'text-2', 'chip-neutral', 4.5],
    // The swatch #839bbc is 2.84:1 on white: a fill with words on it (above) or a mark that words
    // explain, never a lone line or icon; those take --accent-deep, 3:1 at least.
    ['a blue line or icon on white', 'accent-deep', 'bg', 3],
    ['a blue line or icon on the ground', 'accent-deep', 'ground', 3],
    ['a secondary button word', 'accent-deep', 'surface', 4.5],
    ['an icon in its chip', 'accent-deep', 'chip-bg', 3],
    ['the amber chip icon', 'chip-amber', 'chip-amber-bg', 3],
    ['the back arrow on its circle', 'text', 'back-bg', 3],
    ['the Depth pill word', 'text-2', 'back-bg', 4.5],
    ['a win chip', 'result-win', 'result-win-bg', 4.5],
    ['a loss chip', 'result-loss', 'result-loss-bg', 4.5],
    ['a draw chip', 'result-draw', 'result-draw-bg', 4.5],
    ['an unchosen tab bar item', 'text-2', 'bg', 4.5],
    ['Brilliant in its pill', 'q-brilliant-text', 'q-brilliant-tint', 4.5],
    ['Great in its pill', 'q-great-text', 'q-great-tint', 4.5],
    ['Best in its pill', 'q-best-text', 'q-best-tint', 4.5],
    ['Excellent in its pill', 'q-excellent-text', 'q-excellent-tint', 4.5],
    ['Good in its pill', 'q-good-text', 'q-good-tint', 4.5],
    ['Book in its pill', 'q-book-text', 'q-book-tint', 4.5],
    ['Inaccuracy in its pill', 'q-inaccuracy-text', 'q-inaccuracy-tint', 4.5],
    ['Mistake in its pill', 'q-mistake-text', 'q-mistake-tint', 4.5],
    ['Blunder in its pill', 'q-blunder', 'q-blunder-tint', 4.5],
  ];
  it.each(pairs)('%s', (_name, fg, bg, min) => {
    expect(contrast(token(fg), token(bg))).toBeGreaterThanOrEqual(min);
  });

  // The icon colours of the live app (main, 1.4.1), kept exactly (owner, 2026-11-30): a change
  // here must be the owner's.
  const live: [string, string][] = [
    ['q-brilliant', '#0e7c86'],
    ['q-great', '#1a7f4b'],
    ['q-best', '#5a9b3b'],
    ['q-excellent', '#7fae5a'],
    ['q-good', '#5e7f4e'],
    ['q-good-bg', '#e6eedf'],
    ['q-book', '#9c7a54'],
    ['q-inaccuracy', '#d9a21b'],
    ['q-mistake', '#e8590c'],
    ['q-miss', '#e8590c'],
    ['q-blunder', '#c4321c'],
    ['badge-mark', '#ffffff'],
  ];
  it.each(live)('--%s is %s, as on main', (name, hex) => {
    expect(token(name).toLowerCase()).toBe(hex);
  });

  // The badge's white ring and its shadow are 1.4.1's (owner, 2026-12-08).
  it('the badge ring and shadow are as on 1.4.1', () => {
    expect(css).toMatch(/\s--badge-border-width:\s*1\.5px;/);
    expect(css).toMatch(/\s--shadow-badge:\s*0 1px 3px rgba\(17, 24, 39, 0\.3\);/);
  });

  // Flat cards (owner, 2026-12-01): a card's only edge is a thin 1.5px line of --ledge, decorative
  // like the hairline (a card is not told apart by its edge alone), but it must still show on the
  // white card and the cream page, and be the darker of the two lines.
  it.each(['bg', 'ground'])('the card edge (--ledge) shows on --%s: at least 1.3:1', (ground) => {
    expect(contrast(token('ledge'), token(ground))).toBeGreaterThanOrEqual(1.3);
  });
  it('the card edge is darker than the hairline', () => {
    expect(luminance(token('ledge'))).toBeLessThan(luminance(token('hairline-color')));
  });
  it('a card edge is 1.5px of --ledge', () => {
    expect(css).toMatch(/\s--card-edge:\s*var\(--border-width\) solid var\(--ledge\);/);
  });

  it('measures a known pair as WCAG does', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
  });
});

/**
 * Dark (2026-12-05): tokens-dark.css replaces some values when the device is dark. The same pairs
 * are checked with those values (a token it does not set keeps its light value). The Blunder word
 * is checked through --q-blunder-text, since the icon colour itself stays as on main.
 */
const darkCss = readFileSync(new URL('./tokens-dark.css', import.meta.url), 'utf8');

function darkToken(name: string): string {
  // A token dark mode does not set keeps its light value, but a var(...) in it is followed in dark
  // (--primary is var(--accent), and --accent is dark's).
  const match =
    darkCss.match(new RegExp(`\\s--${name}:\\s*([^;]+);`)) ??
    css.match(new RegExp(`\\s--${name}:\\s*([^;]+);`));
  if (!match) throw new Error(`no value for --${name}`);
  const value = match[1]!.trim();
  const alias = value.match(/^var\(--([a-z0-9-]+)\)$/);
  if (alias) return darkToken(alias[1]!);
  if (!/^#[0-9a-fA-F]{6}$/.test(value))
    throw new Error(`dark --${name} is not a hex colour: ${value}`);
  return value;
}

describe('token contrast, dark', () => {
  const text = [
    'text',
    'text-2',
    'text-3',
    'accent-deep',
    'danger',
    'positive',
    'negative',
    'q-excellent-text',
    'q-brilliant-text',
    'q-great-text',
    'q-best-text',
    'q-good-text',
    'q-book-text',
    'q-inaccuracy-text',
    'q-mistake-text',
    'q-blunder-text',
  ];
  const graphics = ['border-strong', 'switch-off', 'switch-on', 'q-checking'];
  for (const ground of GROUNDS) {
    it.each(text)(`%s on dark --${ground}: 4.5:1`, (fg) => {
      expect(contrast(darkToken(fg), darkToken(ground))).toBeGreaterThanOrEqual(4.5);
    });
    it.each(graphics)(`%s on dark --${ground}: 3:1`, (fg) => {
      expect(contrast(darkToken(fg), darkToken(ground))).toBeGreaterThanOrEqual(3);
    });
  }

  const pairs: [string, string, number][] = [
    ['on-primary', 'primary', 4.5],
    ['on-primary', 'primary-pressed', 4.5],
    ['text', 'warning-bg', 4.5],
    ['on-primary', 'danger-fill', 4.5],
    ['on-primary', 'danger-fill-pressed', 4.5],
    ['text', 'button-2-bg', 4.5],
    ['text', 'button-2-pressed', 4.5],
    ['button-disabled-text', 'button-disabled-bg', 4.5],
    ['chip-amber', 'warning-bg', 3],
    ['accent-deep', 'warning-bg', 4.5],
    ['graph-white-label', 'graph-white', 4.5],
    ['accent-deep', 'accent-tint', 4.5],
    ['on-selected', 'selected', 4.5],
    ['dark-card-text-2', 'dark-card', 4.5],
    ['text-2', 'chip-neutral', 4.5],
    ['accent', 'bg', 3],
    ['accent-deep', 'surface', 4.5],
    ['accent-deep', 'chip-bg', 3],
    ['chip-amber', 'chip-amber-bg', 3],
    ['text', 'back-bg', 3],
    ['text-2', 'back-bg', 4.5],
    ['result-win', 'result-win-bg', 4.5],
    ['result-loss', 'result-loss-bg', 4.5],
    ['result-draw', 'result-draw-bg', 4.5],
    ['text-2', 'bg', 4.5],
    ['q-brilliant-text', 'q-brilliant-tint', 4.5],
    ['q-great-text', 'q-great-tint', 4.5],
    ['q-best-text', 'q-best-tint', 4.5],
    ['q-excellent-text', 'q-excellent-tint', 4.5],
    ['q-good-text', 'q-good-tint', 4.5],
    ['q-book-text', 'q-book-tint', 4.5],
    ['q-inaccuracy-text', 'q-inaccuracy-tint', 4.5],
    ['q-mistake-text', 'q-mistake-tint', 4.5],
    ['q-blunder-text', 'q-blunder-tint', 4.5],
  ];
  it.each(pairs)('%s on %s (dark)', (fg, bg, min) => {
    expect(contrast(darkToken(fg), darkToken(bg))).toBeGreaterThanOrEqual(min);
  });

  // Dark changes colours only: the board badges keep their colours, ring and shadow (DESIGN.md).
  // Good's pale ground is the one badge colour dark sets.
  it.each([
    'q-brilliant',
    'q-great',
    'q-best',
    'q-excellent',
    'q-good',
    'q-book',
    'q-inaccuracy',
    'q-mistake',
    'q-miss',
    'q-blunder',
    'badge-mark',
  ])('dark keeps the badge colour --%s', (name) => {
    expect(darkToken(name)).toBe(token(name));
  });
  it('dark keeps the badge ring and shadow', () => {
    expect(darkCss).not.toMatch(/--badge-border-width|--shadow-badge/);
  });

  it('keeps the move-quality icon colours of main', () => {
    for (const name of [
      'q-brilliant',
      'q-great',
      'q-best',
      'q-excellent',
      'q-good',
      'q-book',
      'q-inaccuracy',
      'q-mistake',
      'q-blunder',
    ]) {
      expect(darkToken(name)).toBe(token(name));
    }
  });

  // On dark the card edge is the lighter line: it must still show on the card and the page.
  it.each(['bg', 'ground'])('the card edge shows on dark --%s: at least 1.3:1', (ground) => {
    expect(contrast(darkToken('ledge'), darkToken(ground))).toBeGreaterThanOrEqual(1.3);
  });
});
