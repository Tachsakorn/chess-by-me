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
    // Walnut + Forest (owner, 2026-12-01): white on the accent is 3.23:1, large bold text only; the
    // primary button's word is 19/800 (base.css) and the review's Next 20/800.
    ['white on a primary button', 'on-primary', 'primary', 3],
    ['white on a pressed primary button', 'on-primary', 'primary-pressed', 4.5],
    ['the selected tab on its tint', 'accent-deep', 'accent-tint', 4.5],
    ['a selected segment or chip', 'on-selected', 'selected', 4.5],
    ['grey text on the dark card', 'dark-card-text-2', 'dark-card', 4.5],
    // v6 (owner, 2026-11-30)
    ['white on a primary button with its ledge', 'on-primary', 'accent-ledge', 4.5],
    ['grey text on a neutral chip', 'text-2', 'chip-neutral', 4.5],
    ['the accent on white (a fill, an icon of 24px and more)', 'accent', 'bg', 3],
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
    ['red cover word', 'course-red', 'fill', 3],
    ['blue cover word', 'course-blue', 'fill', 3],
    ['pink cover word', 'course-pink', 'fill', 3],
    ['green cover word', 'course-green', 'fill', 3],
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
