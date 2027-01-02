# Design — Chess by me

The app's design system, in one spec (rewritten 2026-12-06 in place of a round-by-round log).
Every value (colour, size, radius, spacing, timing) lives in `src/styles/tokens.css` (light) and
`src/styles/tokens-dark.css` (dark); the type scale is in `src/styles/base.css` and the board size
in `src/styles/board.css`. Components use those tokens and never their own colour, spacing, radius
or shadow. Figures quoted here are for reading; where they differ from the tokens, the tokens win.

## 1. Direction

**Direction C** (2026-12-05), after Apple's Human Interface Guidelines: a light grey ground, white
groups, dark text, a slate-blue primary button (the owner's colour, 2026-12-06). Its character is a
**tournament scoresheet**: calm and exact.

- **60:30:10:** 60 the grey ground (`--ground`), 30 the white groups (`--bg`) and the graphite text,
  10 the blue accent, only on what is pressed or chosen: the primary button, the chosen tab and
  chip, the move on the board, switches, the focus ring, Mirror's progress. Row icons (Settings,
  Board) are neutral, not blue. The board, the move-quality colours and the result colours are
  content and sit outside the split.

- **One prominent thing per screen:** one primary button (Continue review, Play Mirror, Review
  game, the step bar's Next); the game graph is Home's one rich moment.
- **Signature:** moves and figures in the device's own monospace; large titles in Fraunces.
- **Not used:** gradients, glows, emoji, shadows on cards, thick bottom edges, all-caps labels,
  decoration that carries no meaning.
- **Locked:** the move-quality icon colours, the wood board, the shape and place of the board
  badges (their shapes as the owner set them on 2026-12-08: as on 1.4.1, see section 8), one
  board size on every screen.

## 2. Colour

| Role | Token | Light | Dark |
|---|---|---|---|
| Page ground | `--ground` | #F2F2F7 | #0B0B0D |
| Groups, cards | `--bg` | #FFFFFF | #151517 |
| Raised fill (fields, chips, tracks) | `--fill`, `--surface` | #F6F6F9 / #FFFFFF | #1D1D20 |
| Text | `--text` | #1C1C1E | #F2F2F5 |
| Secondary text | `--text-2`, `--text-3` | #5F5F64 | #A5A5AD |
| Hairline | `--hairline-color` | #E3E3E8 | #2A2A2E |
| Group edge | `--group-edge` | a 1px hairline inside the rim, not a shadow | same |
| Primary button | `--primary` | a deeper slate blue #57709A, white words (5.0:1); hover/press #4C6489 (6.0:1) | same as light |
| Accent (the owner's swatch) | `--accent` | #839BBC for marks that words explain (Mirror's progress); no words on it | same |
| Deep blue (words, lines, small icons, switch, focus ring) | `--accent-deep` | #415A7C (7.0:1 on white) | #B4C6DE |
| Pale blue (the owner's second swatch: the ground of what is chosen) | `--accent-tint` | #DCE7F0 | #1F2A38 |

- **Dark mode:** chosen in Settings › Appearance: **Light (default)**, Dark or Match device, kept
  in `localStorage` (`cbm.theme`). `public/theme.js` sets `data-theme` on `<html>` before the first
  paint (a file of its own because the CSP forbids inline script; it is in the service worker's
  offline list); `src/ui/app/theme.ts` follows changes and the device. Only colours change: sizes,
  radii, motion, the wood board and the quality icon colours stay. Group edges are lighter than
  the ground instead of shadows.
- **Move-quality colours** (every icon: board badges, label dots, Moves badges, graph dots)
  **keep the colours of the live app (1.4.1) and are not changed for contrast:** Brilliant
  four-point sparkle #0E7C86 · Great ! #1A7F4B · Best ★ #5A9B3B · Excellent ✓ #7FAE5A · Good ✓
  #5E7F4E on #E6EEDF · Book open book #9C7A54 · Inaccuracy ?! #D9A21B · Mistake ? #E8590C · Miss ×
  (Mistake's colour) · Blunder ?? #C4321C. The words use darker `-text` shades (at least 4.5:1)
  and `--q-blunder-text` for Blunder; graph dots use `-mark` shades. **Never colour alone:** a
  symbol, a shape and a word always go with it.
- **Results** W/L/D: `--result-*` (tint + strong text). Rating up/down: `--positive` /
  `--negative`. Destructive: `--danger`.
- **Home (2026-12-06):** White's share of the evaluation graph is a light grey (`--graph-white`
  #EAECEF) so it stands apart from the white card (its label `--graph-white-label`) · the Inaccuracy
  word `--q-inaccuracy-text` #735509 (6.5:1 on its chip) · the **sync banner**: `--warning-bg`, a
  `--warning-edge` hairline, a warning triangle in `--chip-amber`, words in `--text`, Retry in
  `--accent-deep` · the account circle has an `--accent-tint-2` edge and a small `--shadow-control`
  · See all has a chevron · lists end 24 clear of the floating bar (`--float-clearance`)

## 3. Type

- `--font`: the system font (San Francisco on iPhone and iPad, Segoe on Windows). `--font-mono`:
  the system monospace (SF Mono, Consolas), nothing downloaded. `--font-display`: **Fraunces 600**
  (one latin file, 18 KB, `src/styles/fonts.css`, OFL), never loaded from Google. The written
  marks of the quality badges (?? ? ?! ! ×) are not a font: they are drawn from the outlines of
  Inter ExtraBold (section 8).
- **Monospace for:** moves (SAN), accuracies, ratings, evaluations, clocks, dates in game rows,
  move tables, the scores of the Analysis lines. Not for the turning-point chips (too wide at 390).
- **Weights:** 400 body and values · 500 row labels, section titles, tabs · 600 group titles,
  card titles, buttons, the chosen item. New work uses these three (700 remains in a few small
  places such as the W/L/D corner mark and the tab bar's words).
- **Scale**

| Used for | Size/line, weight |
|---|---|
| Hub title (`LargeTitle`: Home, Games, Mirror, Board) | Fraunces 34/40 600, letters rise in one by one |
| Other screen titles (`.t-large-title`: Settings, Connect, Licenses, Privacy, full-screen messages) | Fraunces 28/34 600, no animation |
| Title of a screen with Back (`.t-nav-title`: Game Review, Analysis, Mirror play) | 17/24 600 |
| Section title (Home: Continue, Your ratings, Recent games) | 20/24 500 |
| Group title (Settings, Mirror, Games by month, text pages) | 17/24 600, sentence case |
| Card title (Continue, Review any game, Mirror status) | 20–22 600 |
| Row label | 17/22 500; value at the trailing edge 17 400 `--text-3` |
| Body (`.t-body`) / caption (`.t-caption`) | 15/22 · 13/18 |
| Move title (`.t-move-title`) / summary figure (`.t-stat`) | mono 24/32 600 · mono 24 500 |
| Primary / secondary button | 17/22 600 · 15/20 600 |

- Letter spacing 0 everywhere (large titles −0.01em). `font-variant-numeric: tabular-nums`
  throughout. The app is English only (`src/i18n/messages/en.ts`).

## 4. Spacing, radii, heights

- A 4px grid. Groups sit `--group-side` 16 from the screen's sides, padding 16 inside (14 on a
  short phone). Section titles 20 above, 8 below, 4 in from the group's edge. `--gutter` 20 for
  headers and anything that is not a group.
- Radii: groups `--r-group` 16 · buttons and fields `--r-control` 12 · boards and board pictures
  `--r-board` 12 · chips and small marks `--r-badge` 8 · pills `--r-pill` (the chosen tab, the
  menu capsule) · circles stay round.
- Rows in a group are at least 56 high. Every main button is 50, every secondary 44 (the review bar's
  Next follows its bar, 56/52). Fields 48–50. **Every tap target is at least 44×44** (anything drawn smaller extends its
  target with `.tap-area` or a pseudo-element).

## 5. Components

- **Group** (`Group` in `GroupedList.tsx`): title 17/600; a white group with `--group-edge`,
  radius 16, padding 0 16; rows (`Row`, `SwitchRow`, `ControlRow`) split by hairlines; a row may
  carry a 36px icon chip; a `Row` or `SwitchRow` may carry a short line under its label (`note`,
  13 `--text-3`, past the icon chip, read as the control's description); a `SwitchRow` label that
  does not fit goes on to a second line, never ends in "…" (the switch keeps its width); a note
  under the group, 13 `--text-3`. Hover and the focus ring are one rounded pill inside the group,
  8 out from the content; a tap shows no ring (keyboard only). Used by Settings, Mirror,
  Licenses, Privacy and the Analysis settings sheet. **The old full-width list is gone.**
- **Text groups** (Privacy, Add to Home Screen): a title like a group's, then the text in a white
  group, padding 14/16.
- **Choice lists** (Settings: Appearance, Depth · Analysis: Time per move · Mirror: Level): the app's
  own list (`ChoiceList.tsx`) in place of a `<select>`, the same in every browser; its trigger
  lies over the whole row. A white panel, corners 16, under the row's trailing end (above it when
  there is no room), each choice 44 high with a checkmark; motion and keys in section 6.
- **Buttons** (one system, 2026-12-06, `base.css`): the device's own font (the owner's choice),
  tuned for labels: a hair tighter (`--button-tracking` -0.01em), figures lined up, no wrapping ·
  corners `--r-button` 12 on every button · `.btn-primary` 50 high, `--primary` with white words,
  17/600, one per screen · `.btn-secondary` 44 high, a quiet grey fill (`--button-2-bg`) with
  `--text` words, 15/600 (no heavy outline, so blue stays on the one main action) · Games'
  Analyze is the secondary button in small (32) · a destructive button (the confirm sheet) is
  `--danger-fill` with white words in both themes · **states:** hover and press a step deeper
  (`--primary-pressed`, `--button-2-pressed`), press also shrinks to 0.97 (with reduced motion only
  the colour changes) · keyboard focus the blue `--focus-ring`, 2 out · disabled a flat grey
  (`--button-disabled-bg`, words `--button-disabled-text`), never a faded blue, which reads as
  half-on · busy (`aria-busy`) a small spinner before the words, the button's colour kept, an icon
  in it stepping aside (Connect, Review game, Play Mirror) · Back (`BackButton`) is a 40 circle on
  `--back-bg`.
- **Segmented control** (Mirror: Play as, Mode · Connect: the site): a grey `--fill` track; the
  chosen segment is a small white group with `--group-edge` and its word at 600 (the others 500
  `--text-2`), so the choice reads by shape and weight, not colour alone. 40 / 34 high; a 44
  target that reaches up and down only.
- **Tabs** (`Tabs`): text tabs 15/500, the chosen one 600 with its pill or underline · `pills`
  variant (Games filter) as flat pills · arrow keys, Home and End move between tabs.
- **Tab bar** (`TabBar`, under 1024 wide): Home / Games / Study / Mirror / Board on frosted glass
  (`--glass-bg`), 70 high; the chosen tab a pale blue pill (`--accent-tint`), icon and word in `--accent-deep` (the rail
  the same); solid when less
  transparency is asked for. **Side rail** (`SideRail`, 1024 and up) replaces it. At its top the
  **app's icon** (`/icons/icon.svg` as it is), 56×56 with `--r-button` corners: a link to Home,
  named "Chess by me" for screen readers, with the focus ring (owner, 2026-12-08, in place of the
  "c.me" wordmark).
- **Bottom bar** (`ActionBar`; owner, 2026-12-31, option C, in place of the 72 high step capsule and
  the icon-only wide bar of 2026-12-08): one bar on every screen with a board (Review, Analysis, a
  Study puzzle, Mirror play). A white group edged by `--group-edge`, `--r-control` corners, 56 high
  (`--bar-height`), holds the tools: a 24px icon with its **word under it** (12/600), 48 high, at
  least 44 wide, sharing the width; a tool that is on is `--accent-tint`, a dangerous one
  `--negative`. The **main action** is a blue button of its own at the right, words only, up to 132
  wide (no blue button where the screen has none; alone, it fills the row). It is in the page's
  flow at the foot of the screen, 20 from the sides (`--bar-side`) on every screen, and nothing
  passes under it. From 1024 wide: at the foot of the right column, a hairline over it, the group
  `--fill`, **the words there too**. With nothing to press (a move being checked) it keeps its room.
  **Exception:** on a small phone on its side (under 800 wide) the review's seven buttons may be
  narrower than 44, down to 32.
- **Bottom sheets** (`ConfirmSheet`, Analysis settings, Mirror time control, shortcuts): a modal
  `<dialog>`, focus kept inside, Escape or a tap above it closes. The settings sheet is on
  `--ground` with white groups inside, a Fraunces 22 title and a round white close button.
- **Fields** (Connect, Board): a white group with `--group-edge`, or `--fill` inside a white group,
  radius 12, 48–50 high; errors under the field (`role="alert"`).
- **Result chip W/L/D** (`ResultChip`): at the end of the row on Home and Board, at the picture's
  corner on Games; the result is read out before the names.
- **The user's game rows** read "vs opponent" with a 10px square of the colour played (read out
  "as Black"); other people's games show both names.
- **States:** loading = placeholder rows that breathe (still with reduced motion) or "Searching…" ·
  empty = a white group with a 600 line and a 13 hint centred in it · an error the app cannot go
  past = `MessageScreen` (board picture, large title, text, one button at the foot) · analysis
  failed = a retry button in the panel.
- **MiniBoard:** a still board from a FEN as SVG, cburnett pieces, wood colours, last move
  highlighted, no coordinates, no shadow.

## 6. Motion

Light and meaningful, in CSS and the browser's View Transitions; no animation package. Tokens:
`--ease-out` · `--ease-settle` (a small settle) · `--motion-press` 120 · `--motion-enter` 420 ·
`--motion-page` 240 · `--motion-pill` 380 · `--motion-leave` 200 · `--motion-appear` 280 ·
`--motion-swap` 200 · `--motion-menu` 200. **Every change moves (2026-12-06):** nothing that opens, closes, appears or
changes in place does so as a jump.

- **Changing screens** (tab bar, rail and in-screen links via `viewTransition`): the old screen
  fades out in 90ms, the new one rises 12px. **The chosen tab's pill glides** to its new place
  (`tab-pill`, `rail-pill`) while the bar stays put. **Back:** the earlier screen settles down from
  12px above (`data-vt=back`). Taps are not taken during a transition, so it is kept short.
- **Arriving:** hub titles' letters rise in 28ms apart (`LargeTitle`, read out as one word) · lists
  ease in row by row (`.stagger`, the first 8 rows 40ms apart, `backwards` fill so finished rows
  never cover a tap target) · Home's Continue group rises 16px · Home's graph draws left to right,
  then its turning points pop · the results bar grows from the left · Mirror's steps fill one by
  one · the review's quality card fades in on every move (a fade only, no slide).
- **Sheets** (`useSheet.ts`, `.sheet-motion`): rise from the bottom edge when they open and sink
  back when they close (200ms, a little faster than they come). Escape, a tap above the sheet and
  its own buttons all close it the same way.
- **In place:** a tab's content (Review, Analysis, the Games filter) fades in with a 4px rise
  (`useSwapMotion.ts`, the element stays, so scroll and focus are kept) · a message that appears
  after the screen is up (the sync banner, errors, Mirror's result and notes, the Mirror profile
  once built) fades up 6px (`.appear`) · the "couldn't save" note drops in from above · the
  promotion choice unfolds from the square the pawn reached.
- **A board arriving** (review, analysis board, Mirror play; `ReviewBoard` `data-arriving`): the
  board fades in at its full size (its size and place never change), then its pieces drop the last few pixels into place in four bands from
  the top row down (0.9 s in all; `translate`, so chessground keeps placing the pieces).
  The board starts on its own position: nothing slides over from the opening position.
- **Choice lists** (Settings, Mirror setup, the board settings; `ChoiceList.tsx`, the app's own
  list in place of a `<select>`, so it moves in every browser): it grows out from under the row as
  it opens (above the row when there is no room below) and fades back as it closes (200ms). A
  select-only combobox: arrows, Home, End, Enter, Escape and Tab; a tap outside closes it.
- **Privacy and Licenses:** the title and each section ease in one after another, short
  (`.stagger-short`, all there within 0.5 s); no letter-by-letter title on a page of reading.
- **Connect (the first screen):** the board picture lands with a small settle, the title's
  letters rise (`LargeTitle`), then the words and the form come up · switching Lichess / Chess.com
  eases the username label over · the field's focus ring closes in from 6px out · Continue and
  "Paste a PGN instead" change screen with the View Transition.
- **Welcome (the landing page, owner 2026-12-19):** the title's letters rise (`LargeTitle`), the
  line, buttons and feature lines come up 12px, the board arrives as every board does
  (`ReviewBoard`), then plays the Opera Game: one move about every 1.2 s (1.9 s after a Brilliant
  one, so its name strip finishes), the pieces slide, the review board's own badge shows on
  the square each move lands on, one at a time, for every move, Book moves included (owner,
  2026-12-20), with the last-move highlight, gone as the next move starts, decorative
  (aria-hidden); the badges are all it shows, no card and no accuracies (owner, 2026-12-20); the
  final position (17. Rd8#) holds 8 s with its badge, then the board fades out (420 ms), its pieces go home
  unseen and it fades in again: the pieces never slide back (owner, 2026-12-20) · no pause button (owner-approved exception, see 9) ·
  it waits while off-screen or the tab is hidden · with reduced motion nothing moves: the final
  position, still, with its badge (no entrance).
- **Figures:** accuracies count up from 0 and ratings from their previous value in 0.9 s when they
  come into view (`CountFigure.tsx`, the app's own code).
- **Interaction:** buttons shrink to 0.97 · the chosen tab icon pops · Analyze fills as the
  analysis runs · switching Light/Dark crossfades (`data-vt=theme`) · pieces slide, quality badges
  pop in 160ms (no overshoot).
- **Reduced motion** (`prefers-reduced-motion`): nothing slides, shrinks or counts; screen changes
  and arriving content still show as short fades (≤ 240ms), and so do sheets, tab content and new
  messages. Browsers without View Transitions
  switch at once.

## 7. Layout and screen sizes

- Designed at 390×844. **Every phone screen fits without scrolling as a whole**, except the Study
  hub, Settings and the text pages under Settings; the landing page `/welcome` on a phone or an iPad
  upright (owner, 2026-12-19; one screen from 1024 wide); Games scrolls as a whole, a swipe anywhere moves
  the list, with the title and the filter pinned at the top (owner, 2026-12-11, in place of "its
  list only"); Home scrolls when it
  does not fit; Mirror scrolls, with Play Mirror in the content under the Game group, never floating
  (owner, 2026-12-11, in place of 2026-12-06). Test sizes: 390×844, 375×667, 375×812, 430×932, 820×1180, 320×568 and 1280×820.
- **Short phones (under 760 tall):** a lower header, closer section titles, Home's graph 84, 4
  over the bottom bar (8 otherwise); Board leaves out Recently reviewed on a phone; Analysis shows two suggestions.
- **Hub screens** (the menu, no Back): Home, Games, Study, Mirror, Board. **Task screens** (Back,
  no menu): the review, Analysis, Mirror play, a Study puzzle, Settings.
- **Wide screens, 1024 and up** (iPad landscape, desktop): the side rail replaces the tab bar;
  content up to 1040 wide in **two columns under one title**: Home (Continue | ratings + recent
  games) · Games (Last 20 games, 340 | filter + list) · Board (Review any game + rows | Recently
  reviewed) · Study (Next puzzle | topic list) · Mirror (status + Play | Game + Mirror groups) · Settings (Accounts + General |
  Analysis + About). Focus order follows the phone order. Other screens stay at most 560 wide.
- **Board screens in two columns** (900 wide and up, or a phone on its side): the board on the
  left, a right column with the header, panel, move table and bottom bar; from 1024 the right column
  is a full-height white sheet, 420 wide (360 when narrower).

## 8. The board

- **One size on every screen:** `--board-size`, worked out once in `src/styles/board.css` (review,
  Analysis, Mirror play). **No screen sizes its board itself.** The formula depends on the screen
  size only, with the review as the ceiling. Every screen keeps the same room: a 10px eval bar slot
  left of the board, a 32px row above it, a 44px header and, on phones, `--above-board` (109, 89 on
  short phones), so the board's top and left edges do not move between screens. Measured: 390×844
  360 · SE 296 · 375×812 344 · 430×932 400 · iPad portrait 608 · iPad landscape 648 · 1280×820
  688. Checked by `node scripts/measure-boards.mjs` and `one-board-size.spec.ts`.
- **Colours:** wood `--board-wood-l/d` on every board, the last move in yellow · cburnett pieces ·
  move destinations `--board-dest`.
- **Coordinates** (big boards only): a–h at the bottom-right of the last rank, 1–8 at the top-left
  of the first file, in the opposite square's colour, 2.7% of the board.
- **Eval bar:** vertical, against the board's left edge, 10 wide; on phones the review and
  Analysis show a horizontal bar above the board (`EvalLine`) with its figure in `--eval-black`.
  **Player rows:** 32 high against the board, colour dot, name 600, rating 400, clock in mono.
- **Board badges** (`BoardBadge.tsx`): a coloured circle at the top-right corner of the move's
  destination square, white symbol (Good green on a tint), 1.5 white rim, the 1.4.1 shadow
  (`--shadow-badge`). **The owner's decision of 2026-12-08 (replacing the earlier lock): the
  symbols as on 1.4.1.** The written marks ?? ? ?! ! × are drawn from the outlines of Inter
  ExtraBold 800 (`markGlyphs.ts`; no font is downloaded, so every device, Windows and iPhone, shows
  the same shape), one em high in the font size each place sets (61% of the circle on the board),
  where the text used to sit. **Except:** Brilliant keeps the four-pointed sparkle (from 1.5.0),
  Best the star, Book the open book. The same marks wherever a badge shows: the board, the Brilliant
  name strip, the label dot, the move strip and tables, the review and Study cards (the graph dots
  are plain dots). Colours, circle size and place unchanged; the Brilliant name strip stays. Not
  to be redesigned.
- **Arrows:** the best move and the threat on Analysis, each switched in the settings sheet (the
  review's Best arrow with Show). **Every arrow is drawn the same way, only its colour differs**
  (owner, 2026-12-08, `arrows.ts`): Study's red arrow for the reply that punishes a move is drawn
  as the green Show/Best arrow: line and head one shape, the whole layer 60% see-through (never
  darker where they meet), and **under the pieces**, so the piece it takes is not tinted. Green
  `--q-great`, red `--q-blunder`, the same in light and dark (the wood board does not change in
  dark). **Trying a move** on the review and Analysis (`tryLine.ts`) is
  checked by the engine, with a spinner while it checks.

## 9. Screens (summary)

- **Home:** large title + round account button (Settings) · Continue (no visible "Continue"
  heading on one-column screens, owner 2026-12-11; white group: the game, a
  headline that speaks to the user, where the review stopped, the split Black/White graph with
  three turning points marked by shape, turning-point chips, accuracy on one line as on Summary
  (a long name shortens, never a figure), Continue review) ·
  Your ratings (three columns, a tap switches site; what the change is measured against, "change
  over the last 12 games", ends the account line under the ratings) ·
  Recent games.
- **Games** (was My Games, owner 2026-12-11): large title + account line · Last 20 games (results
  bar + counts split by ·) · filter All / Bullet / Blitz / Rapid / Opened (fastest to slowest;
  Opened = games opened from Board, a link or a PGN) · groups by week and month; a row: final-position picture 52
  with the result at its corner · vs opponent · opening · time class · date · accuracy · Analyze.
  **Scrolling** (owner, 2026-12-11): the whole page scrolls; the large title and account line stay
  pinned at the top on the ground colour, the filter pins under them, and a row scrolled up fades
  out under the filter over 16px. On a phone Last 20 games scrolls away under the title; on a wide
  screen it stays in place on the left. Another filter starts its list right under the filter.
- **Board:** Review any game (one field for a link or PGN) · Analysis board and Find a player in
  one group · Recently reviewed · Find a player as its own view.
- **Game Review:** tabs Move / Summary / Moves · eval bar, player rows, board, quality card
  ("d5 is inaccurate"), move strip · the bottom bar: Show, Best, Flip and Next (wide
  screens: Show, Best, Flip, Start, End, Back and Next, owner 2026-12-31; a tooltip on Show and
  Best; after Best the line's "Back to game" takes Resume's place; while the game is analysed
  Best is greyed but pressable, and says "Available when analysis finishes" in the title's place
  for a moment and as its tooltip) · **After Best** (every size, owner 2026-12-11): the line bar
  reads "Best line · from move N" with one "Back to game", a quiet `--back-bg` pill rather than the
  primary blue; no Resume, and Next stays Next (it goes on in the game) · Summary: accuracy on one
  line (Accuracy · name figure · name figure), a taller graph in the room that frees (tap or drag
  to a move), turning points (not shown on phones under 760 tall, where the graph takes their
  room and its dots go to the same moves).
- **Analysis:** tabs Suggestions / Move / Moves · plain words for who is ahead + whose move · up to
  three suggestions in one white group (mono score, mono first move, Best / Good / Weaker tag;
  a tap plays it) · the settings button opens the sheet (On the board, Engine, General) · the bottom
  bar: Flip, Start, End, Back and Next, in this order at every size (owner, 2026-12-31).
- **Mirror:** status (name · site with "Updated today" in the head line · Rough Mirror · N analyzed
  games · a four-step bar · Built from N games) · Game (Play as, Time control, Mode) · **Play Mirror
  in the content under the Game group, not kept above the menu** (owner 2026-12-11 in place of
  2026-12-06; wide screens: left column under the status card) · Mirror (Auto-adjust, Analyze
  games). **Mirror play:**
  time·mode chip, player rows with clocks, the "Your move" banner, the moves (the newest as a white
  chip), the bottom bar with Take back / Offer draw / Resign (no blue button, Resign in red) ·
  **Game over:** the bar stays in its place with Share, Play again and Review (Review the primary,
  owner 2026-12-11), the result and a short note above it.
- **Settings:** Accounts · General (Appearance, Sound) · Analysis (Engine, Depth, Background
  analysis: a switch, on by default, on every device including the live site (owner, 2026-12-15),
  with a status line under its name such as "Analyzing your games · 12 of 180 done", "Stopped to
  save battery" on low battery, "Paused while Data Saver is on" (Chrome, Edge and Android only); it
  was named "Analyze in the background" until the owner renamed it on 2026-12-16, when it was cut
  off at 390 px; a switch row's long name now goes on to a second line instead of ending in "…",
  as at 320 px) · About (Add to Home Screen, Version, Contact, Privacy, Licenses). **Connect:** board picture, large title, the
  site as a segmented control, the username field, Continue at the foot; the title is "Chess by me"
  the first time and "Lichess account" (or Chess.com) from Settings, whose button is Change account.
- **Welcome** (the landing page `/welcome`, owner 2026-12-19): a visitor with no connected account
  who opens `/` comes here instead of Connect · no tab bar or rail (`NO_RAIL`) · **a top bar**
  (64: the app's icon and "Chess by me" in small type, "Open the app" to Connect), **the content**
  and **a quiet foot line** ("No account needed · Your games stay on your device", 14 `--text-3`),
  all in one frame at most 1200 wide (64 side padding), 1400 from 1600 wide (96) · **from 1024
  wide one screen:** two columns 45/55 with an 80 gap; on the left one group, centred with the
  board: the large title is the promise ("See where every game was won and lost.", its thought's
  groups held together by no-break spaces, so it breaks only as "See where / every game / was won
  and lost." or between "was won" and "and lost."), a line under it, Review my games (the one blue
  button, its own width) with Paste a PGN instead beside it, then three feature lines 48 below (a
  neutral icon chip, a 17/600 lead, a 15 `--text-2` line); under 860 tall the title also follows
  the height and the gaps close a little · **phones and an iPad upright:** one column, it scrolls:
  the words, the way in, the board, the feature lines, the foot line · **the board alone** (no
  player strips, no caption, no faded edge): the app's own board (`ReviewBoard`, view-only) playing the
  Opera Game, named for screen readers with the game, who played and where ("Animated board: the
  Opera Game, Paul Morphy against Duke Karl of Brunswick and Count Isouard, Paris 1858"), its
  moves not read out · **only the move badges** on the board, Book moves included: no card and no accuracies
  (owner, 2026-12-20) · the marks are the app's own analysis (`src/ui/screens/welcome/operaGame.json`, written by
  `scripts/make-opera-game.script.ts`; no engine on the page) · no mention of open source · no
  made-up data · **owner-approved exceptions (2026-12-19):** the board's own size
  `--welcome-board-size` (`board.css`: one column, the column's width, at most 560; from 1024
  wide, 62% of the screen's height between 480 and 720), not `--board-size`; no coordinates on it;
  **no pause button on the moving board, against WCAG 2.2.2 (Pause, Stop, Hide)** — only reduced
  motion stops it, and it waits off-screen and in a hidden tab; the display-size title (Fraunces,
  40 on a phone to 64, up to 80 from 1600 wide); the frame's wider side padding.
- **Study:** the Next puzzle card on top (small board, topic · date, "Find a better move for
  White", the game it came from, Start), then the topic list as one-line Settings rows (icon, name,
  the count or "None yet" / "All solved" at the right, chevron; a topic with "None yet" is not
  tappable). **A puzzle:** the result card
  above the board, the board at the review's size, the bottom bar with Hint / Skip, Answer,
  Try again, Game Review, Next puzzle as the moment asks (three at most). **The
  move field** (R3, `MoveField`): a field like Board's search field, 48 high, `--r-control`, the
  move in monospace; a move typed in SAN or UCI and Enter plays it as a drag would. Under the
  progress row on a phone, the board's width; on a wide screen in the side column under the card,
  with a small line "Enter plays it · ? lists the keys". Shown where there is a mouse or trackpad
  (`any-pointer: fine`), or after the first key pressed on a puzzle (kept for the session); hidden,
  it takes no room and the phone screen is unchanged. A move that cannot be played: a thin red
  edge and a `--q-blunder-text` line under the field. While the board takes no move (the engine
  checking or replying, the puzzle over): flat grey like a disabled button, still focusable. Keys:
  h Hint, s Skip, n Next puzzle, Esc Try again, ? the list (the review's sheet), each only while
  its button shows. **Public puzzles** (R5, 2026-12-31): a group **"Not from your games"** under
  Topics (wide screens: the right column, under Topics), four rows like the topic rows with a line
  of explanation under the group. It shows while fewer than 20 puzzles from the reader's own games
  are open, or once a public puzzle has been tried. On the message screens (no games yet, no
  puzzles yet, an update needed) the message and its button come first and the group sits below;
  when the storage cannot be read there is only the error. A public puzzle uses the same screen as
  the reader's own (card, board, progress row, move field, bottom bar); its source line is "Not
  from your games · rated N". A wrong move gets no quality label (no engine checks it), a right one
  the Best label; there is no Game Review button. Could not load / all solved: a message in a white
  group under the header, which has Back.

## 10. Accessibility

- **Contrast:** `src/styles/contrast.test.ts` reads the tokens (following `var()` to the value)
  and checks every pair in light and dark: text at least 4.5, meaningful lines and icons at least
  3. Exceptions: the locked quality icons (Inaccuracy 2.30 and Excellent 2.59 on white, always
  beside their word), board coordinates, decorative hairlines and disabled buttons.
- **axe-core** (`e2e/a11y.spec.ts`): WCAG 2.1 A/AA on every screen at 390×844 and 1280×820, and
  the main screens in dark mode.
- **Titles and focus** (2026-12-31): every screen calls `usePageTitle` ("Games · Chess by me"; the
  review "White – Black · Game Review · …"; Welcome keeps the site's own title). Going to another
  screen moves focus to its `h1` (`routeFocus.ts`), unless the screen opens on a field of its own;
  the ring on a heading shows to keyboard users only.
- **Tap targets**: 44×44 on every screen at 390 and 320 wide, measured in
  `e2e/tap-targets-phone.spec.ts`. The review's move strip draws a 34/32 chip inside a 44×44
  button. **The one exception:** the compact rows of the Moves tab on a phone and an upright
  iPad (review and Analysis) are 32 high, the owner's choice (2026-12-31), so more moves show
  at once.
- **Mirror play by keyboard** (2026-12-31): Study's move field, shown on the same terms. On a phone
  under the banner, the board's width, with a wrong move and "Draw declined" said in the banner's
  place so nothing moves; on a wide screen above the actions. The end of the game takes focus to
  the result, Play again back to the field.
- **Segmented control**: segments are equal but never narrower than their word and 4 each side.
- A visible focus ring everywhere (`--focus-ring`); the whole app works by keyboard; a row reached
  with Tab is scrolled clear of the tab bar (`scroll-padding-bottom`). Shortcuts
  (`src/ui/app/shortcuts.ts`): → j n next · ← k p previous · Home ↑ first · End ↓ last · F flip ·
  Esc leaves a tried line · ? the list of shortcuts.
- The move on the board is read out after every step (`aria-live`); spoken names contain the words
  shown (WCAG 2.5.3); every visible control does something real and has a test.

## 11. Rules for further work

- Components use tokens only; all user-facing text goes through `src/i18n`.
- New groups use `Group` or the same white group with `--group-edge`; titles in sentence case.
- A screen with a big board uses `--board-size` and `--above-board` only.
- Every state is designed (loading, empty, error, success); motion where it means something, with
  a reduced-motion alternative.
- After a UI change: screenshots at phone, iPad (both orientations) and desktop
  (`scripts/shoot.mjs`, `scripts/shoot-review.mjs`), a check against this file, the e2e tests.
