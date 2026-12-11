# Chess by me: a short case study

[Chess by me](https://chessby.me) is a web app that reviews chess games. It is for players on
Lichess and Chess.com who want to see, move by move, where a game was won and lost, without paying
for a review and without handing their games to another server. Everything is computed and stored
in the browser.

<p>
  <img src="images/review-phone.png" width="250" alt="Game review on a phone: 16. Qb8+ in Morphy's Opera Game, labelled Brilliant">
  <img src="images/review-moves-phone.png" width="250" alt="The same review with the list of all moves and their labels">
  <img src="images/mirror-phone.png" width="250" alt="A Mirror game against a level bot">
</p>

<p>
  <img src="images/review-desktop-dark.png" width="760" alt="Game review on a wide screen in dark mode: board, accuracy, evaluation graph and move list">
</p>

The review pictures show Morphy's "Opera Game" (Paris, 1858), pasted as a PGN and analysed by the
app itself. Besides the review there is a free analysis board, Study (puzzles from the mistakes in
your own games) and Mirror (a bot built from your own games, or a level bot from 800 to 2700).

## How it works

1. **Import.** A Lichess or Chess.com username, a game link or a pasted PGN. Games are kept in
   IndexedDB.
2. **Engine.** Stockfish 17.1 lite (WebAssembly, single-threaded) in Web Workers searches every
   position to depth 18 with two lines.
3. **Classification.** Each move's loss in expected points becomes one of ten labels, from
   Brilliant to Blunder; opening moves are matched against 3,865 named positions.
4. **Accuracy.** Lichess's method, per move and per game.
5. **Review.** Results stream in move by move and are saved, so a game is analysed once.
6. **Offline.** A service worker keeps the app and, in a cache of its own, the 7 MB engine.

There is no backend: the only outside requests fetch games from Lichess and Chess.com.

## Decisions and their reasons

**A small engine at a fixed depth.** One 85-position test game (depth 18, two lines, one thread)
took 59 s with the lite build (7 MB) and 93 s with the full build (about 75 MB) in a desktop
Chromium, and 18 s against 38 s on a recent iPad. The full build also needed 4 to 16 s just to
load on the tablet and phone tried. On eight further games (743 moves) lite gave the same label as
full for 78.7 % of moves, and 148 of the 158 differences were swaps between neighbouring mild
labels. Depth 16 would be 2.2 times faster but changes 15.7 % of labels against depth 18 (119
games), so 18 is the default and Settings offers 14 to 22.

**No cloud evaluations.** Asking Lichess's cloud evaluation first was measured: 32 of 252 positions
(13 %) had one, mostly opening positions the engine finishes quickly anyway, and a label would then
depend on whether a position happens to be stored there. It would also send every position of a
private game to another site. A unit test keeps it off.

**Every position on its own, so engines can run side by side.** At first one engine searched a
game in order with its hash table carried over, so a result depended on what had been searched
before. Now every search starts from a cleared engine. That change alone moved 18 % of labels
and made a single engine 16 % slower in Node, but on 119 games (6,593 positions) one, two and four
engines then gave identical evaluations, labels and accuracy.
In the browser four engines brought three test games from 28-38 s down to 14-20 s. The app starts
one engine per core but one: at most four, two on a device reporting 2 GB or less, up to eight on
a computer reporting at least 8 GB and 12 threads. Each holds about 60 MB.

**A rating estimate that was measured, then left out.** A table of rating ranges by accuracy was
calibrated on 20,000 analysed games from the Lichess open database. One game's accuracy explains
about 5 % of the differences in rating (correlation 0.23), and the honest range was about 750
points wide, hardly narrower than knowing nothing (759). The code and its calibration stay in the
repository; the app does not show the number.

**One board size everywhere.** The board's size is worked out once from the screen
(`--board-size`: 360 px on a 390×844 phone, 688 px at 1280×820) and review, analysis and Mirror
all use it, so the board does not jump between screens. A browser test compares its size and place
on the three.

**Accessibility as tests.** axe-core checks every screen against WCAG 2.1 A and AA at a phone and
a desktop size, and the main screens in dark mode. A unit test reads the design tokens and checks
each colour pair in both themes (text at least 4.5:1, meaningful lines and icons 3:1). The whole
app works from the keyboard, and each move stepped to is read out.

**Testing.** 1,869 unit tests (Vitest) sit beside the code; the analysis logic was written
test-first. 337 browser tests (Playwright, 58 files) run against the development server, and ten
more against the production build and a local copy of the deployed site (offline use, the update
from the previous release). The accuracy code is checked against five games analysed by Lichess:
both players come out within 1.0 of Lichess's own figure.

## Stack

React 19, TypeScript, Vite, zustand, chess.js, chessground, Stockfish 17.1 lite (WebAssembly), idb,
plain CSS with design tokens, Vitest, Playwright, axe-core; static hosting on Cloudflare Workers.
Versions and licences are in [STACK.md](STACK.md), the design system in [DESIGN.md](../DESIGN.md).

## Licence and sources

The app is free software under GPL-3.0-or-later. Where each method comes from is recorded in
[sources/](sources/):

- **Move labels:** the expected-points method, thresholds and piece-safety rules of
  [WintrChess](https://github.com/WintrCat/wintrchess) (GPL-3.0), written again for this project;
  the three error lines (0.05, 0.10 and 0.20 expected points lost) are the figures Chess.com
  publishes in its help centre; Miss is this project's own rule
  ([classification.md](sources/classification.md)).
- **Accuracy:** Lichess's published formulas and constants, implemented independently, with no
  code from Lichess ([accuracy-rating.md](sources/accuracy-rating.md)).
- **Rating calibration:** the Lichess open database, CC0 ([CALIBRATION.md](CALIBRATION.md)).
- **Openings:** lichess-org/chess-openings, CC0.
- **Engine and import:** the UCI specification and the two sites' public API documentation
  ([engine.md](sources/engine.md), [import.md](sources/import.md)).
- **Study and Mirror:** this project's own rules; Mirror's starting figures come from the Lichess
  open database ([study.md](sources/study.md), [mirror.md](sources/mirror.md)).

The timing and label figures above come from the project's own measurement notes.
