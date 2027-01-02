# Stack and dependencies

Chess by me is a single-page web app that runs entirely in the browser; there is no server of
its own. It is built with React, TypeScript and Vite and served as static files from Cloudflare
Workers (the real site's settings are in `deploy/production/`). Everything below is open source
and compatible with GPL-3.0; nothing is paid for. Exact versions are locked in
`package-lock.json`.

## Shipped to users

| Package | Version | Licence | Used for |
|---|---|---|---|
| react, react-dom | 19.3.1 | MIT | rendering the screens |
| scheduler | 0.28.0 | MIT | comes with react-dom |
| react-router | 8.5.1 | MIT | pages, and a shareable address for every game |
| @remix-run/route-pattern, cookie-es | 0.22.1, 3.1.1 | MIT | come with react-router |
| zustand | 5.1.0 | MIT | app state, including results that stream in move by move |
| chess.js | 1.4.0 | BSD-2-Clause | chess rules and PGN |
| @lichess-org/chessground | 10.5.0 | GPL-3.0-or-later | the board (Lichess's board library) |
| stockfish | 17.1.0 | GPL-3.0 | the engine; the app uses the single-threaded lite build |
| idb | 8.0.4 | ISC | storing games and analyses in the browser (IndexedDB) |
| @fontsource/fraunces | 5.3.0 | OFL-1.1 | the screens' large titles (2026-12-05): one latin file at weight 600, 18 KB, served from the app; © The Fraunces Project Authors |
| @fontsource-variable/nunito-sans | 5.3.0 | OFL-1.1 | build scripts only (the share image); since direction C (2026-12-05) the app uses the device's system font, and ships only the Fraunces title font above |
| cburnett pieces (Colin M.L. Burnett) | — | GPL-2.0-or-later | pieces on the board and in the app icon; read from the CSS shipped with chessground |
| Inter ExtraBold 800 outlines (`src/ui/review/markGlyphs.ts`) | Inter from `@fontsource/inter` 5.3.0 | OFL-1.1 | the written marks ?? ? ?! ! × of the quality badges, as drawings, not a font (2026-12-08); © The Inter Project Authors; on the Licenses page and in the notices (note 4) |
| lichess-org/chess-openings | — | CC0-1.0 | opening names (`src/analysis/classify/openings.json`, built by `scripts/build-openings.mjs`) |
| Lichess–Chess.com rating conversion (Théophile Wallez, v1.0.0) | 2026-10 | CC-BY-4.0 | Mirror reads a Chess.com rating on the Lichess scale (`src/analysis/mirror/ratingScale.json`); credited on the Licenses page and in THIRD-PARTY-NOTICES |
| Lichess open database (sample) | 2026-10 | CC0-1.0 | Mirror's starting blunder rates by rating (`src/analysis/mirror/prior.json`, from a 130.7 MB sample) |
| Lichess puzzle database (https://database.lichess.org) | file dated 2026-12-01 | CC0-1.0 | the public puzzles in Study (`src/data/publicPuzzles/*.json`): four topics, 1,500 puzzles each; on the Licenses page and in THIRD-PARTY-NOTICES (note 5) |

Written without a library: the evaluation graph and bar (SVG), the text system, move
classification, accuracy, the rating estimate and the app's icons. These are the core of the app's
look and results, and writing them keeps every detail under control without adding licences.

The app's icons (`src/ui/components/icons.ts`) are the project's own paths (a 24×24 frame, round
line ends), drawn for this app and not taken from any icon set or library, so they carry no
outside licence (GPL-3.0, as the app). The lightbulb of the Hint button in Study puzzles is drawn
the same way.

The move sounds are the project's own: made in code with the Web Audio API (`src/ui/sound/`),
with no sound files. No sounds from Chess.com or Lichess are used.

Styling is plain CSS with custom properties (the tokens in `src/styles/tokens.css`, described in
`DESIGN.md`); there is no CSS framework or component kit.

## Development only

| Package | Version | Licence | Used for |
|---|---|---|---|
| vite, @vitejs/plugin-react | 8.3.8, 6.3.0 | MIT | development server and build |
| typescript | 6.0.3 | Apache-2.0 | type checking (6, because typescript-eslint does not support 7 yet) |
| vitest | 5.1.0 | MIT | unit tests |
| @playwright/test | 1.65.0 | Apache-2.0 | browser tests in `e2e/` |
| eslint, @eslint/js, typescript-eslint, eslint-plugin-react-hooks | 10.16.0, 10.0.1, 8.75.0, 7.1.1 | MIT | linting, including the rule that keeps UI code out of the analysis and data layers |
| prettier | 3.10.1 | MIT | formatting |
| @types/react, @types/react-dom, @types/node | 19.3.0, 19.3.0, 26.6.6 | MIT | type definitions |
| wrangler | 4.171.1 | MIT OR Apache-2.0 | deploying to Cloudflare |
| @axe-core/playwright, axe-core | 4.14.0, 4.14.1 | MPL-2.0 | the accessibility checks in `e2e/a11y.spec.ts` (WCAG 2.1 A and AA on every screen); not in the bundle |

## Licence files

- `LICENSE`: the full GPL-3.0 text. The app as a whole is GPL-3.0-or-later.
- `THIRD-PARTY-NOTICES.txt` is written into `dist/` at build time by
  `scripts/third-party-notices.mjs`, from the licence files of the packages that are really in
  the bundle, plus Stockfish (copied separately) and the credits that are not packages
  (WintrChess, Lichess, Colin M.L. Burnett, the Stockfish authors, the font designers). The
  app's "Open-source licenses" page links to it.

## Outside services the app calls (no keys)

- Lichess API: `/api/games/user/{username}` (NDJSON) for a user's games, and single games by id.
- Chess.com Published-Data API: a user's monthly game archives.

Lichess answers 404 to some automated clients (for example curl's default user agent or a headless
browser); ordinary browsers are not affected. See `docs/sources/import.md` for the request rules
the app follows.

## Projects read for method, not code

| Project | Licence | How it is used |
|---|---|---|
| WintrCat/wintrchess | GPL-3.0 | the expected-points move classification and piece-safety checks; credited |
| GuillaumeSD/Chesskit | AGPL-3.0 | no code copied |
| lichess-org/lila | AGPL-3.0 | only the published accuracy formula, implemented independently; no code copied |

The source of every formula is recorded in `docs/sources/` (`import.md`, `accuracy-rating.md`,
`engine.md`, `classification.md`).

## Notes

1. **Stockfish 17.1.** The npm package has no 17.0. Its full build is split into six parts of
   12.6 MB, under Cloudflare's 25 MB limit per file; the app uses only the lite build and does
   not deploy the full one. `scripts/copy-engines.mjs` copies the engine files into `public/` at
   build time.
2. **chessground's package name.** The old `chessground` package on npm is deprecated; Lichess
   publishes the same library, under the same licence, as `@lichess-org/chessground`.
3. **App icon and favicon.** The app icon is the white cburnett knight on a 2×2 board in the
   app's board colours. The favicon is "c." from the wordmark: the outlines of "c" and "." in
   Nunito Sans at weight 800 (OFL-1.1; read once from `@fontsource/nunito-sans` 5.2.7, which is
   not a dependency), so it needs no font to draw. Both are generated by
   `node scripts/make-icons.mjs` into `public/icons/` and `public/favicon.svg`.
4. **The badges' written marks (2026-12-08).** The quality badges write ?? ? ?! ! × as version
   1.4.1 did, in Inter ExtraBold (800), without a font: the outlines of these five marks are kept
   as SVG paths in `src/ui/review/markGlyphs.ts` (about 4 KB), so every device draws the same
   shape. They were read once from `inter-latin-800-normal.woff` of `@fontsource/inter` 5.3.0 (the
   package 1.4.1 used; not a dependency) with a small throwaway script reading its `cmap` and
   `glyf` tables; units are Inter's 2048 to the em, and `??` and `?!` are their glyphs side by
   side at their advances, with no kerning, as the text was. Inter is under OFL-1.1 ("Copyright
   2016 The Inter Project Authors", checked in the package's LICENSE and package.json); OFL allows
   artwork drawn from a font, and five marks are not a usable font. The copyright notice and the
   licence text, as in the package's LICENSE, are served as `public/licenses/inter.txt`, linked
   from Settings › Open-source licenses ("Inter (badge marks)") and repeated in
   THIRD-PARTY-NOTICES.txt (`scripts/third-party-notices.mjs`).
5. **The public puzzles in Study (licence checked 2026-12-31).** They are picked from
   `lichess_db_puzzle.csv.zst` on https://database.lichess.org (the file dated 2026-12-01,
   6,217,718 puzzles). That page releases the database exports under CC0-1.0: they may be used,
   changed and shared without asking. CC0 asks for no credit; the app gives it all the same, on
   the Licenses page and in THIRD-PARTY-NOTICES.txt. Only the data is used, no code of the puzzle
   generator or of lila (both AGPL-3.0), and the links to the games the puzzles came from are left
   out, as they lead to real players' games. Lichess does not endorse this app. How the puzzles are
   picked is in `docs/sources/study.md`.

## Layout

```
src/
  contract/    types shared by the analysis, the data layer and the UI
  data/        fetching games (Lichess, Chess.com, PGN) and storing them in the browser
  analysis/    engine, classification, accuracy, rating; no UI code
  ui/          screens and components; no analysis formulas
  i18n/        all text (English)
  styles/      design tokens
fixtures/      real games with their analysis, for development and tests only
e2e/           browser tests
dev/           development pages served only by the dev server
docs/          STACK, CONTRACT, CALIBRATION, sources/
```

Unit tests sit next to the code they test (`*.test.ts`).
