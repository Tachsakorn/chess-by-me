# Chess by me

Chess by me reviews your chess games in the browser. Connect a Lichess or Chess.com username, or
paste a game link or a PGN, and every move is analysed on your own device with Stockfish: a label
for each move from Brilliant to Blunder, accuracy for both players, the evaluation graph and the
moments that decided the game. There is no account and no server of ours: games are fetched from
the public Lichess and Chess.com APIs and kept, with their reviews, in the browser's storage.

Use it at **[chessby.me](https://chessby.me)**. The app is in English.

<p>
  <img src="docs/images/review-phone.png" width="250" alt="Game review on a phone: the board after 16. Qb8+ in Morphy's Opera Game, labelled Brilliant, with the move list and the Next button below">
  <img src="docs/images/analysis-phone.png" width="250" alt="Analysis board on a phone: the engine's three suggestions with their evaluations, and an arrow for the best move">
  <img src="docs/images/study-phone.png" width="250" alt="A Study puzzle on a phone: the move tried is the mistake from the game, and a red arrow shows the reply that punishes it">
</p>

<p>
  <img src="docs/images/review-desktop-dark.png" width="760" alt="Game review on a wide screen in dark mode: the board on the left; accuracy for both players, the evaluation graph and the move list on the right">
</p>

The game in the review pictures is Morphy's "Opera Game" (Paris, 1858), pasted as a PGN and
analysed by the app itself. How the app is built, and why, is in the
[case study](docs/case-study.md).

## What it does

- **Game review.** Each move gets one of ten labels (Brilliant, Great, Best, Excellent, Good, Book,
  Inaccuracy, Mistake, Miss, Blunder) and a short note. Results arrive move by move while the
  engine works. The summary shows both players' accuracy, the evaluation graph and the key
  moments; you can show the engine's best move, or drag a piece to try a move of your own and have
  it checked.
- **Games from three places.** Your own games through a Lichess or Chess.com username, another
  player's recent games, or any single game from a link or a pasted PGN. Standard chess only.
- **Analysis board.** Play any moves on a free board with the engine's suggestions, its lines and
  an evaluation bar.
- **Study.** Puzzles made from the mistakes in your own analysed games, sorted into opening,
  middlegame, endgame and tactics. A solved puzzle is played on against the engine's best replies.
  Puzzles can be solved with the keyboard alone. While your own games give few puzzles, there are
  6,000 more from Lichess in the same four topics, chosen near your rating; a topic is downloaded
  once and then works offline.
- **Mirror.** A bot that plays like you: it opens with the moves you play and slips where you tend
  to slip, learnt from your own analysed games. Analyse a batch of your games to make it closer to
  you; with Auto-adjust, Serious games against it make it a little stronger or weaker. Without an
  account you can play a level bot from 800 to 2700. Mirror games are saved with your other games.
- **On your device.** No account, no tracking, no analytics, no ads, no cookies. Apart from loading
  the site itself, the only requests the app makes are the ones that fetch games from Lichess and
  Chess.com. After the first visit it opens offline with the games and reviews already saved, and
  it can be added to the home screen of a phone or tablet.
- **Phone, tablet and desktop**, light and dark, usable by touch or by keyboard alone.

## How it works

1. `src/data` fetches games (the Lichess API, Chess.com's Published-Data API, or a PGN) and stores
   them in IndexedDB.
2. `src/analysis` runs Stockfish 17.1 (the single-threaded lite WebAssembly build) in Web Workers:
   depth 18 and two lines for every position, each position searched from a cleared engine, so up
   to four engines (eight on a large computer) work on one game at once and give exactly the result
   one engine would. The depth can be changed in Settings (14 to 22).
3. The evaluations become labels (the expected-points method of WintrChess, with this project's
   own rule for Miss), accuracy (Lichess's published formula, written independently) and opening
   book moves (the lichess-org/chess-openings list).
4. `src/ui` shows the result as it streams in. A service worker keeps the app and the engine
   available offline.

Every formula and threshold has its source recorded in [`docs/sources/`](docs/sources/).

## Stack

React 19, TypeScript and Vite; zustand for state; chess.js for the rules; chessground (Lichess's
board) with the cburnett pieces; Stockfish 17.1 lite as WebAssembly; idb over IndexedDB; plain CSS
with custom properties (no CSS framework or component kit); Vitest, Playwright and axe-core for
tests. It is served as static files from Cloudflare Workers. Versions and licences of everything:
[`docs/STACK.md`](docs/STACK.md).

## Running it

Needs Node.js 24 or newer.

```bash
npm install
npm run check        # type check, lint, unit tests and production build
npm run dev          # development server at http://localhost:5173
npm run build        # production build in dist/
```

The engine files are not in the repository: `npm run build` (and so `npm run check`) copies them
from the `stockfish` package into `public/engines/`. To start the development server without
building first, run `npm run engines:copy` once.

`dev/seed/` (development server only, http://localhost:5173/dev/seed/) loads the real-game
fixtures in `fixtures/` into the app's storage, so the screens can be tried without connecting an
account.

### Tests

```bash
npm run test                                           # unit tests (Vitest)
npx playwright test -c e2e/playwright.config.ts        # browser tests against the dev server
npx playwright test -c e2e/playwright.prod.config.ts   # browser tests against the production build
```

The browser tests (Playwright) use the installed Microsoft Edge, or the Chromium binary named in
`CHROMIUM_PATH`; they start their own server. `npm run e2e` runs both sets above and then the
release tests, which serve the site locally the way it is deployed and also build an earlier
tagged release, so they need a checkout that has the release tags.

## Layout

```
src/
  contract/    types shared by the analysis, the data layer and the UI (docs/CONTRACT.md)
  data/        fetching games (Lichess, Chess.com, PGN) and storing them in the browser
  analysis/    engine, move labels, accuracy, rating, Mirror, Study; no UI code
  ui/          screens and components; no analysis formulas
  i18n/        all text (English)
  styles/      design tokens
fixtures/      real games with their analysis, for development and tests only
e2e/           browser tests
dev/           development pages served only by the dev server
deploy/        the settings of the real site
docs/          STACK, CONTRACT, CALIBRATION, case-study, sources/
DESIGN.md      the design system
```

Unit tests sit next to the code they test (`*.test.ts`). A lint rule keeps UI code out of the
analysis and data layers.

## Credits

- **[Stockfish](https://stockfishchess.org)** 17.1 (GPL-3.0), through the
  [stockfish](https://www.npmjs.com/package/stockfish) npm package: the engine.
- **[chessground](https://github.com/lichess-org/chessground)** by Lichess (GPL-3.0-or-later):
  the board.
- **cburnett** chess pieces by Colin M.L. Burnett (GPL-2.0-or-later), as shipped with
  chessground: the pieces and the app icon.
- **[WintrChess](https://github.com/WintrCat/wintrchess)** (GPL-3.0): the move classification
  method (expected points, piece safety); see `docs/sources/classification.md`.
- **Lichess accuracy method**: the published accuracy formula, implemented independently (no
  Lichess code); see `docs/sources/accuracy-rating.md`.
- **[lichess-org/chess-openings](https://github.com/lichess-org/chess-openings)** (CC0-1.0):
  opening names.
- **[Lichess puzzle database](https://database.lichess.org)** (CC0-1.0): the puzzles in Study that
  are not from your own games; see `docs/sources/study.md`.
- **Lichess open database** (CC0-1.0) and the **Lichess–Chess.com rating conversion** by Théophile
  Wallez (CC-BY-4.0): Mirror's starting figures; see `docs/sources/mirror.md`.
- **Fonts**: the device's own system font for text; Fraunces (SIL Open Font License 1.1) for
  titles, through [Fontsource](https://fontsource.org), bundled with the app.
- **[Inter](https://github.com/rsms/inter)** by The Inter Project Authors (SIL Open Font License
  1.1): the marks on the move-quality badges are drawn from the outlines of three of its glyphs
  (no font file is shipped); see `public/licenses/inter.txt`.

The full licence texts of everything the app ships are collected into `THIRD-PARTY-NOTICES.txt`
at build time (`scripts/third-party-notices.mjs`) and linked from the app's licences page.

## Licence

GPL-3.0-or-later. See [LICENSE](LICENSE).
