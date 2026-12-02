// Builds every app icon from one SVG (owner's choice "A, Board", 2026-11-15):
// a 2x2 board in the blue set (#E3EAF3 / #8EA6C6, light squares top-left and bottom-right)
// with the white cburnett knight in the middle, 75.5% of the icon wide (58% for the maskable
// icon, inside Android's safe zone). Square, opaque, no rounded corners, shadow, border or
// gradient: iOS and Android cut the corners themselves.
//
//   node scripts/make-icons.mjs        (CHROMIUM_PATH=/opt/pw-browsers/chromium in cloud sessions)
//
// The knight is read from @lichess-org/chessground's cburnett stylesheet, the same pieces the
// app draws (GPL-2.0-or-later, see docs/STACK.md). PNGs are drawn by Chromium from the SVG.
// Writes public/icons/.
//
// The favicon is not the knight (U8, owner's answer 5ก): "c." from the wordmark, ink "c" and an
// accent dot on a white rounded square, so it reads at 16px and on a dark tab strip. The two
// outlines are Nunito Sans at weight 800, as the wordmark on Home (glyphs "c" and "." of
// @fontsource/nunito-sans 5.2.7, nunito-sans-latin-800-normal.woff, read with fontkit; OFL-1.1,
// see docs/STACK.md), so no font is needed to draw it. Writes public/favicon.svg and
// public/icons/favicon-32.png.
import { Buffer } from 'node:buffer';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from './browser.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(
  join(root, 'node_modules/@lichess-org/chessground/assets/chessground.cburnett.css'),
  'utf8',
);
const match =
  /piece\.knight\.white\s*\{\s*background-image:\s*url\('data:image\/svg\+xml;base64,([^']+)'\)/.exec(
    css,
  );
if (!match) throw new Error('No white knight in chessground.cburnett.css');
const knight = Buffer.from(match[1], 'base64').toString('utf8');
const inner = /<svg[^>]*>([\s\S]*)<\/svg>/.exec(knight)?.[1];
if (!inner) throw new Error('Unreadable knight SVG');

const SIZE = 1024;
const LIGHT = '#E3EAF3';
const DARK = '#8EA6C6';

/** The icon as SVG: `share` is the knight's width as a part of the icon (0.755 or 0.58). */
function iconSvg(share) {
  const half = SIZE / 2;
  const w = SIZE * share;
  const at = (SIZE - w) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="${SIZE}" height="${SIZE}">
<rect x="0" y="0" width="${half}" height="${half}" fill="${LIGHT}"/>
<rect x="${half}" y="0" width="${half}" height="${half}" fill="${DARK}"/>
<rect x="0" y="${half}" width="${half}" height="${half}" fill="${DARK}"/>
<rect x="${half}" y="${half}" width="${half}" height="${half}" fill="${LIGHT}"/>
<svg x="${at}" y="${at}" width="${w}" height="${w}" viewBox="0 0 45 45">${inner}</svg>
</svg>
`;
}

const INK = '#1B2430'; // --text
const ACCENT = '#2B58A8'; // --accent
const GLYPH_C =
  'M297 -11Q217 -11 157.5 20.5Q98 52 66 110Q34 168 34 247Q34 326 66 383Q98 440 157.5 470.5Q217 501 297 501Q345 501 392.5 487Q440 473 470 447L428 343Q404 363 372 374.5Q340 386 312 386Q253 386 220.5 349.5Q188 313 188 246Q188 180 220.5 142.5Q253 105 312 105Q340 105 372 116Q404 127 428 148L470 44Q440 19 392 4Q344 -11 297 -11Z';
const ADVANCE_C = 478; // the dot starts where the "c" ends, as in the wordmark
const GLYPH_DOT = 'M49 0L49 160L211 160L211 0Z';

/** The favicon as SVG, 16 units square: font units (1000 a em, y up) scaled so the ink, x 34 to
 *  689, is centred, with the baseline on a whole pixel. */
function faviconSvg() {
  const s = 0.0195;
  const x = (16 - (689 - 34) * s) / 2 - 34 * s;
  const y = 13;
  const at = (dx) => `translate(${(x + dx * s).toFixed(3)} ${y}) scale(${s} ${-s})`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16">
<rect x="0" y="0" width="16" height="16" rx="3.5" fill="#FFFFFF"/>
<path transform="${at(0)}" fill="${INK}" d="${GLYPH_C}"/>
<path transform="${at(ADVANCE_C)}" fill="${ACCENT}" d="${GLYPH_DOT}"/>
</svg>
`;
}

const out = join(root, 'public/icons');
mkdirSync(out, { recursive: true });
const standard = iconSvg(0.755);
const maskable = iconSvg(0.58);
writeFileSync(join(out, 'icon.svg'), standard);
writeFileSync(join(out, 'icon-maskable.svg'), maskable);
const favicon = faviconSvg();
writeFileSync(join(root, 'public/favicon.svg'), favicon);

const files = [
  ['apple-touch-icon.png', standard, 180],
  ['icon-192.png', standard, 192],
  ['icon-512.png', standard, 512],
  ['icon-maskable-512.png', maskable, 512],
  ['favicon-32.png', favicon, 32],
];
const browser = await launchBrowser();
const page = await browser.newPage();
for (const [name, svg, size] of files) {
  await page.setViewportSize({ width: size, height: size });
  const scaled = svg.replace(/width="\d+" height="\d+"/, `width="${size}" height="${size}"`);
  await page.setContent(
    `<!doctype html><html><body style="margin:0;background:${svg === favicon ? 'transparent' : LIGHT}">${scaled}</body></html>`,
  );
  // The favicon keeps its round corners see-through; the app icons are square and opaque.
  await page.screenshot({
    path: join(out, name),
    clip: { x: 0, y: 0, width: size, height: size },
    omitBackground: svg === favicon,
  });
  console.log(`public/icons/${name} ${size}x${size}`);
}
await browser.close();
