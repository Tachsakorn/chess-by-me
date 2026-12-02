# Design — Chess by me

The design system of the app. Every value lives in `src/styles/tokens.css` (custom properties),
the type scale in `src/styles/base.css` and the board size in `src/styles/board.css`; components
use those tokens and never their own colour, spacing, radius or shadow.

## Overall look

"Walnut + Forest" (2026-12-01), the board first: a cream page ground (`--ground`), white cards,
espresso and walnut text, warm hairlines, a wood board, and one green primary button
per screen. The typeface is Nunito Sans,
self-hosted. Cards and the two floating capsules (the bottom menu and the move stepper) are flat: a thin
1.5px edge all round, no shadow. Only buttons keep a thicker bottom edge. No glass, no gradients, no glow, no emoji.
The only shadows are on the move badges on the board. There is no dark mode yet.

## Tokens

| Group | Values |
|---|---|
| Ground and text | `--bg` #FFFFFF (cards, sheets, capsules) · `--ground` #FBF6EE (the page, cream) · `--text` #2A1B12 (espresso) · `--text-2` = `--text-3` #6A5444 (walnut, 7.08:1 on white) · `--fill` #F7F1E8 (a warm group ground, the graph) · `--chip-neutral` #EFE6D6 (neutral chips, progress tracks, the back button, the Draw chip) · `--hairline` #EADFCF, `--hairline-thick` 1.5px |
| Accent ("Fresh grass") | `--accent` #5BA02C for fills, icons of 24px and more, borders and progress (3.23:1 on white), never for words · `--accent-deep` #3E7A1B for every green word (5.24:1 on white, 4.87 on the ground), the pressed button and the button's bottom edge · `--accent-tint` #E6F3D8 (selected menu item, selected pill, accuracy chip, "Your move"; the deep green is 4.54:1 on it) · `--accent-tint-2` #D9EBC5 (fills with no words) · `--primary` = accent |
| Buttons | `.btn-primary` 56 high, radius 14, accent with a 4px `--accent-ledge` bottom edge, white 17/800, one per screen; pressed it moves down 2px and the edge becomes 2 (no movement with reduced motion) · `.btn-secondary` 48 high, white, 1.5px `--border-strong` outline and 4px bottom edge, `--accent-deep` 15/700 · `.btn-tertiary` accent text 700 · destructive (delete confirmations only): the primary shape on `--danger` |
| Selected | segmented controls: `--selected` (espresso) with white text · Games' filter pills: the green tint with the deep green word · segmented outline 1.5px `--border-strong`, radius 12 · switch on = `--accent-deep`, off = `--border-strong` |
| `--border-strong` | #8A7058 (secondary button outline, 4.63:1 on white) |
| Card edge (cards, capsules) | `--ledge` #DCCDB6, 1.5px all round (`--card-edge`) · button bottom edge 4px (`--ledge-width`), 2 when pressed · `--r-ledge` 18 · icon chips `--chip-bg` #E6F3D8 with the icon in `--accent-deep` · `--back-bg` = `--chip-neutral` |
| Mirror tile | `--mirror-tile` #3B281E (espresso) with the cburnett knight twice, as a mask: caramel `--mirror-knight-l` #C49A6C and its cream mirror image `--mirror-knight-r` #F5EDE0 |
| Results and ratings | `--positive` #1A6B3F / `--negative` #B02A15 (rating up/down) · `--result-win/loss/draw` and their backgrounds (W/L/D chips; Draw is walnut on #EFE6D6) · Games' summary bar `--result-win-bar` (accent), `--result-draw-bar` #D8C9B0, `--result-loss-bar` #D9674E (decorative: the counts under it say the same) |
| Move quality icons | the same colours and marks everywhere a category is drawn as an icon (board badge, the review card, the move strip, move lists, graph dots), never changed for contrast: Brilliant (a four-pointed sparkle) #0E7C86 · Great "!" #1A7F4B · Best ★ #5A9B3B · Excellent ✓ #7FAE5A · Good ✓ #5E7F4E on #E6EEDF · Book (an open book) #9C7A54 · written marks at weight 800 (owner, 2026-12-01; all of them at 18/30/44px on `/dev/badge-sizes/`) · Inaccuracy "?!" #D9A21B · Mistake "?" #E8590C · Miss "×" = Mistake · Blunder "??" #C4321C. Marks are white (Good: green on its pale ground). A category is always shown with its symbol and its name, never by colour alone |
| Move quality words | `-text` shades for the category names, ≥ 4.5:1 on white, ground and fill: Great #2274A9, Best/Excellent #007D64, Good #587468, Book #886848, Inaccuracy #856B00, Mistake/Miss #9D6100 (Brilliant and Blunder use the icon colour) · `-mark` shades for graph dots only, ≥ 3:1: Inaccuracy #A98800, Mistake/Miss #C67A00 · `--q-*-tint` pill backgrounds (the icon colour at 8% on white) · `--q-checking` #8B8B90 (a tried move being checked) |
| Board | wood `--board-wood-l` #F0D9B5 / `--board-wood-d` #B58863 on every big board and every picture of a position without colours of its own · last move on wood #F4D472 / #D2A542 · `--board-dest` rgba(42,27,18,.24) (legal-move dots and rings) · cburnett pieces · every picture of a position, the Continue card on Home included, is wood |
| Board badges | `--badge-mark` #fff (mark and ring), `--badge-border-width` 1.5px, `--shadow-badge`, `--shadow-callout` (the Brilliant name tag) |
| Radius | `--r-control` 12 (fields, segmented, chips, small buttons) · `--r-button` 14 · `--r-card` 16 · `--r-ledge` 18 (cards) · `--r-box` 20 (top of a sheet) · `--r-board` 12 · `--r-badge` 8 (small badges) · circles round · `--r-pill` only for the menu capsule, its selected item and the stepper |
| Floating capsules | `--tabbar-height` 70, `--tabbar-item` 58 · `--stepper-height` 72 (66 below 760 high) · `--stepper-next` 60 (56) · `--stepper-gap` 12 (10) · `--float-clearance`, `--stepper-clearance` (room a list leaves so its last row clears a capsule) |
| Spacing | 4px scale · page edge `--gutter` 20 · side rail `--rail-width` 88 |

## Contrast (WCAG AA)

`src/styles/contrast.test.ts` reads the values from `tokens.css` (following `var(...)` to the
real value) and fails if a pair falls below its threshold, on all three grounds: white,
`--ground` and `--fill`.

- **Passing:** all text, the deep green, danger and positive colours, every category name (4.5) ·
  `--border-strong`, switches, the checking dot, every quality dot on the graph (3) · the selected
  menu item and pill, the accuracy chip, W/L/D chips (4.5).
- **White on the green primary button: 3.23:1**, enough for large bold text, so the primary
  button's word is 19/800 and the review's Next 20/800 (owner, 2026-12-01). The selected tab's line
  is the deep green (the accent is 3.00:1 on the cream ground).
- **Graphics threshold only (3:1):** the white marks on Great 3.53 and Good 3.62. A badge always
  sits next to its category name in the panel, and the board has an aria-label.
- **Icons below 3:1 on white, kept as the live app's colours (owner's decision):** Inaccuracy
  2.30, Excellent 2.59. The name beside them carries the meaning.
- **Exempt under WCAG:** the brand name in the logo, disabled buttons, the decorative `--hairline`.
- **Kept by the owner although below AA:** board coordinates 2.06:1.

## Type

**Nunito Sans** (`@fontsource-variable/nunito-sans`, OFL-1.1), one latin variable file of 31 KB,
self-hosted (`src/styles/fonts.css`), never loaded from Google.
`--font`: 'Nunito Sans Variable', 'Nunito Sans', Inter, system-ui, sans-serif.

- Its digits are all 0.6 em wide already, so figures line up without a second font;
  `font-variant-numeric: tabular-nums lining-nums` is set for the whole app anyway.
- ½ – · − … × ✓ ★ are in the file (✓ and ★ are added to the unicode-range by hand); → is not and
  comes from the system font.
- Weights: **800** page titles, the logo, card titles, stats, the move title, board-screen titles,
  primary buttons, the selected tab · **700** secondary buttons, player and game names, section
  headings, overlines, tabs, menu words, category names, evaluations · **600** secondary labels ·
  **400** body text.
- No letter-spacing anywhere except uppercase overlines (`.t-overline` 12/700, +0.06em).
- `body` 15/22. Scale (`.t-*` in `base.css`): large-title 28/34 800 · card-title 21/26 800 ·
  section 17/22 700 · headline 17/22 800 · nav-title 18/24 800 · move-title 27/32 800 ·
  stat 24/30 800 · tabs 15/20 700 · body-lg 17/24 · row, body 15/22 · label 14/20 ·
  caption 13/18 · overline 12/16 700 · tab 11/13 700.
- Moves (SAN) at least 15px, upright. The app is in English only; Thai letters in a player's
  name use the device's own font.

## Screen sizes

Designed at 390×844; checked at 375×667 (iPhone SE), 375×812, 430×932, iPad 820×1180 both ways
and 1280×820. Top and bottom spacing follow the safe areas. Board screens never scroll as a
whole; Home scrolls only when its content does not fit; Settings scrolls at every height.
Content is at most 560 wide (640 on an iPad), centred.

- **Below 1024 wide:** the floating bottom menu.
- **1024 and wider** (computers, iPad landscape): a left side rail replaces the bottom menu, and
  board screens use three columns (see "Big screens").

## The board: one size on every screen

Every big board (review, Analysis board, Mirror play) uses `--board-size` from
`src/styles/board.css`; no screen sizes its board itself. The size depends on the screen only,
using the review's limits (the screen with the most under its board), rounded down to a multiple
of 8:

- phones: `min(min(width, 640) − 2×10 − 10, height − top − 366 − bottom)` (334 instead of 366
  below 760 high);
- two columns (900 wide and up, or a phone on its side):
  `min(height − top − bottom − 2×32, width − 2×20 − right column − 32 − 10)`;
- 1024 and up: `min(height − 2×16 − 2×32, width − 88 − right column − 2×20 − 32 − 10)`, the right
  column 420 (down to 360 on narrower screens).

Every screen keeps the same room around the board: a 10px slot on the left for the evaluation bar
(empty where there is no bar), a 32px row above it (player strip, or the opening name and
evaluation on the Analysis board) and a 44px header, so the board's top and left edges sit in
the same place on every screen. Measured: 390×844 → 360 · 375×667 → 296 · 375×812 → 344 ·
430×932 → 400 · 820×1180 → 608 · 1180×820 → 648 · 1280×820 → 688 · 1440×900 → 800
(`scripts/measure-boards.mjs`, `e2e/one-board-size.spec.ts`).

## Navigation

- **Hub screens** (the menu, no back button): Home, My Games, Mirror, Board (`/search`).
  **Task screens** (a back button, no menu): the review, the Analysis board, Mirror play,
  Settings. Courses is out of the menu while every course is "coming soon".
- **Bottom menu** (`TabBar`): a white capsule 70 high, 1.5px `--ledge` edge all round, no shadow,
  14 from the sides, at most 440 wide, centred. Four items, 58 high: Home, Games, Mirror, Board.
  Icons 25 (stroke 2.0), words 11/700 `--text-2`; the selected item on `--accent-tint` with icon
  and word in `--accent-deep` (stroke 2.4).
- **Side rail** (`SideRail`, 1024 and up): white, 88 wide, full height, a hairline on its right;
  the short wordmark "c.me" (15/600, the dot in the accent) at the top, then the same four places
  as 56×56 squares, radius 14, icon 22. The selected one is chosen by section, not by address:
  review → Games, Analysis → Board, Mirror play → Mirror, Settings → Home. Not shown on the
  connect and open-a-link screens.
- **Keyboard shortcuts** (`src/ui/app/shortcuts.ts`, the review and the Analysis board, every
  size): next → j n · previous ← k p · first Home ↑ · last End ↓ · f flip · Esc leaves a tried
  line (review) · ? opens the list (`ShortcutsHelp`). Off while typing in a field or while a
  sheet or dialog is open.

## Shared components (`src/ui/components`, `src/ui/board`)

- **Card** (`.ledge-card`): white, a flat 1.5px `--ledge` edge all round, radius 18, no shadow.
  Used for things you tap or single pieces of content (Home cards, Board entries, Settings groups,
  ratings, the search field); never on the sheet under a board, player strips or the graph.
- **Icon chip** (`.icon-chip`): `--chip-bg`, accent icon at 55% of the chip, stroke 2.3; large 46
  (radius 15) on Board, small 36 (radius 12) in Settings, amber for the Mirror entry.
- **Group card** (`GroupedList.tsx`, `card`): a group as one card, rows at least 56 high:
  chip 36, name 16/700, value 15/600 `--text-2`, 1.5px rules. `SwitchRow` is a real checkbox with
  `role="switch"`; the whole row flips it.
- **BackButton**: a 40 circle on `--back-bg`, arrow 22, stroke 2.6, 44 touch area.
- **Tabs** (`Tabs.tsx`): text tabs, full width, 44 high, a hairline under the row; 15px, the
  selected one `--text` 800 on a 4px accent line, the others `--text-2` 700; arrow keys,
  Home and End move between them.
- **Segmented**: a white row with a 1.5px `--border-strong` outline, radius 12; the selected
  segment ink with white text; 14/600; large 36, small 32; colour changes in 150ms; an invisible
  44-high touch area reaches above and below each segment, never sideways.
- **Stepper** (`src/ui/review/Stepper.tsx`): a capsule like the menu, 72 high (66 on short
  screens); 48 buttons with 24 icons; next is a 60 accent circle (56 on short screens) with a 4px
  ledge and a white 28 arrow. Holding a button repeats. On 1024 and up it is a flat bar at the
  bottom of the right column instead of a floating capsule.
- **Sheet under the board** (`ReviewScreen.module.css`): white, top corners 20, from just under
  the player strip to the bottom of the screen; tabs, then a panel that takes all the height the
  board leaves and scrolls inside itself when needed; the page never scrolls.
- **Player strip** (`PlayerRow.tsx`): 32 high, against the board: a colour dot, title, name 700,
  rating 600 `--text-3`, captured pieces (cburnett 16, overlapping) with "+N" when ahead in
  material, the clock on the right. Mirror play uses it with a live clock (22/700 in a 32-high
  box, radius 12; the side to move on `--primary`).
- **Evaluation bar** (`EvalBar.tsx`): vertical, 10 wide on every screen, against the left of the
  board with no gap, as high as the board; its outer corners and the board's join as one shape
  (radius 12); a 1.5px `--ledge` edge outside. Length is White's expected score; a mate fills it;
  White's side is at White's end of the board; 300ms ease-out; at 50% and 0.45 opacity before
  analysis. The numbers live in the Move panel, not on the bar.
- **Board coordinates** (big boards only): about 2.7% of the board, a–h in the bottom-right
  corner of the bottom row, 1–8 in the top-left corner of the left file, in the colour of the
  opposite square; they follow the orientation and sit under the badges.
- **Move badges** (`BoardBadge.tsx`): at the top-right corner of the current move's destination
  square, a circle 41% of a square, 5% in from the edges, white 1.5 ring, `--shadow-badge`, above
  the piece, never clipped by the board's edge. Every category has a badge on the board. In move
  lists only Brilliant, Great, Inaccuracy, Mistake, Miss and Blunder get an 18px badge (Book only
  on the first and last book move). Animation: once, only when stepping forward one move; a pop
  of 160ms ease-out; Brilliant first shows a white name tag ("!!" and "Brilliant") over the square
  for about a second, then the badge. Web Animations only; off with reduced motion.
- **Category pill** (Move panel): 30 high, a 20 circle in the icon colour with the white mark,
  the name 14/700 in its `-text` shade on its `--q-*-tint`; grey while a move is being checked.
- **Summary**: both accuracies, then the evaluation graph (on `--fill`, radius 12; tap or drag to
  go to a move), then up to three turning-point chips.
- **All Moves** (`MoveTable`, `compact`): move number | White | Black, 32-high rows, the current
  move on `--fill` at 600; it always scrolls by whole rows so no row is cut in half.
- **Try your own move** (review, once analysed): drag a piece, or tap it and tap a square. Legal
  squares show a dot (empty) or a ring (capture) in `--board-dest`; an illegal move springs back;
  a promotion opens a four-piece list in the pawn's file. Another move than the game's starts a
  line: a "Your line · from move 8" bar with "Back to game" replaces the tabs; while the engine
  checks, a grey turning ring sits in the badge's place; the result shows the usual badge and, for
  the first move, "Better than / As good as / Worse than the game move" and the best reply.
  Nothing of a line is saved.
- **MiniBoard**: a still SVG board from a FEN, cburnett pieces, last move highlighted.
- **Every control**: hover; pressed fades to 0.6 and back in 150ms; a 2px `--text` focus ring 2px
  away, shown for the keyboard only; disabled 0.4; touch target at least 44×44 (`.tap-area` adds
  an invisible one around smaller drawings). Exceptions: All Moves rows (32) and the e-mail link
  inside a sentence on Privacy.

## Screens

- **Home**: a 60-high header with the wordmark "chessby.me" (23/800, the dot in the accent; the
  page's `h1`) and a settings button. Then the **Play your Mirror** card (the 84 espresso Mirror
  tile with a caramel knight and its cream mirror image, title 21/800, one line, the "Play Mirror" primary
  button and a line under it read from what is stored: analysed games, level, Serious games
  played) → **Continue review** (mini board 76, "Paused at …", accuracy, a progress bar) →
  **Your ratings** (three equal cards: name, 24/800 figure, ▲/▼ change; tap to switch site) →
  **Recent games** (one card, three rows: W/L/D chip, players 15/700, opening · date) and "See all".
- **My Games** (2026-12-01): title and account line · **Last N games** (up to 20 of the user's
  newest games on the device: a won / drawn / lost bar and the counts; not shown without games) ·
  filter pills All / Blitz / Rapid / Bullet / Others · groups by date (overlines) · one card
  per game: a 60px picture of the final position with the W/L/D at its corner, "White – Black"
  16/800, opening · date, a time-class chip and, once reviewed, the accuracy chip; a chevron, or
  an **Analyze** button (white, outlined, 32 high, 44 touch area) that shows progress.
- **Board** (`/search`, 2026-12-01): title · **Review any game** (22/800, a line, one field for a
  Chess.com or Lichess link or a PGN, the "Review game" primary button; a link is fetched from its
  own site only, anything else is read on the device) · **Analysis board** (a 96px picture of the
  start, radius 10, sized by its card, not by `--board-size`) · **Find a player** (icon chip, opens
  the player search on its own view, Back returns) · **Recently reviewed** (the last two games
  opened in the review; only when there are some; left out on a short phone).
- **Review** on a phone or upright iPad (2026-12-01): header (back, title, Depth pill, share) ·
  tabs Move / Summary / All Moves · the evaluation across the board (figure in White's part) ·
  player strip · board · player strip · the **quality card** in the move's tint (large badge,
  "Re1 is Excellent", the evaluation after the move, win chance and the move the engine preferred)
  · the **move strip** (held arrows, the move on the board in a chip with its badge, underlined in
  the deep green; a tap, or sliding the strip, puts the move nearest its middle on the board at
  once, with the card, badge, Show arrow and evaluation following; the card keeps one height, 99
  or 71 on a short phone, so the strip never moves under the finger) · the foot:
  **Show** (the engine's best move as an arrow and a ring, again to hide), **Best** (as on
  chess.com: plays the engine's best move in place of the game move, with its star badge, the card
  "Nh6 is Best" and the evaluation, from the analysis already made; while it is shown the green
  button is **Resume**, back to the game move, and Best is greyed, as it is at the start and when
  the game move was already the best; a move made from there becomes the reader's own line),
  **Flip**, and a green **Next** (20/800). Summary and All Moves take the
  card's place. Wide screens keep the right column.
- **Analysis board** on a phone (2026-12-01, for beginners): a line of help (the opening once
  there are moves) · the evaluation across the board, the plain words ("White is slightly ahead":
  equal under 0.3, slightly to 1.0, clearly to 2.5, winning beyond, mate in N) and whose move it is
  · the board · **Engine suggestions**, one card per line (up to 3): the figure, the first move
  17/800 with its tag (Best move; Good within 0.5 of a pawn of it; Weaker), "then …" in one grey
  line; a tap plays the first move. The floating stepper never covers a card. Wide screens keep
  the tabs Move / Lines and the move table; a settings sheet (arrows, engine, time per move).
  Since the owner's review (2026-12-01) a phone has tabs **Suggestions / Move / Moves** above the
  evaluation: Suggestions is "Tap to play the first move" and one-line cards (two on a short
  phone), Move the opening and the Move panel, Moves the move table; nothing scrolls.
- **One board place on a phone** (owner, 2026-12-01): the review, the analysis board and Mirror
  play lay what is above the board in one room (`--above-board`, 109; 89 on a short phone), so the
  board is the same size and in the same place on all three. Mirror's moves sit above its top
  strip.
- **Mirror setup** (`/mirror`, a hub): a status card (name · site, how close the Mirror is, a
  four-step bar at 10 / 30 / 100 analysed games, built from / import line); a **Game** group
  (Play as, Time control opening a sheet of six times, Mode Practice / Serious); a **Mirror** group
  (Auto-adjust, Analyse games 15 / 30 / 100 / 200 with time estimates and what each would bring);
  "Play Mirror" kept above the menu. Without an account: a Level (800–2700) and "Play".
- **Mirror play** (`/mirror/play`, a phone since 2026-12-01): "Mirror" with the time control and
  mode in a chip · player strips with clocks in neutral chips (the running one espresso) · the
  board, centred · a banner of whose move it is ("Your move" in the green tint, "Your Mirror is
  thinking…") · the moves · one line about the Mirror · Take back (Practice) / Offer draw / Resign
  at the foot. No tab bar, no Mirror tile. The end of the game (result, reason, "From your book",
  "A mistake like yours", Review / Share / Play again) takes the actions' place. Leaving a game in
  progress asks first and counts as resigning.
- **Settings**: back and title on one row; every group a group card with icon chips: Accounts,
  General (Sound), Analysis (Engine, Depth), Storage, About (Add to Home Screen on iPhone/iPad,
  Buy me a coffee when set up, Version, Contact, Privacy, Open-source licenses).

## Big screens (1024 wide and up)

Side rail | the board, centred in the space left | a white full-height column (420, down to 360)
with a hairline on its left. In the column: a 56-high header, the panels without a card frame,
the move table (always shown), and the flat stepper at the bottom. Hub screens keep their
centred content beside the rail and no longer leave room for a bottom menu.

## Icons

- **App icon** (home screen, `public/icons/`): the white cburnett knight on a 2×2 board in the
  board colours, square and opaque.
- **Favicon** (`public/favicon.svg`, `icons/favicon-32.png`): "c." from the wordmark, the ink "c"
  and the accent dot as Nunito Sans 800 outlines on a white square with radius 3.5 of 16, so it
  reads at 16px and on a dark tab strip. Both from `node scripts/make-icons.mjs`.

## Accessibility

- `e2e/a11y.spec.ts` runs axe-core (WCAG 2.1 A and AA, contrast included) on every screen at
  390×844 and 1280×820, with the Summary panel, the shortcuts list and Mirror play open: no
  violations. axe cannot judge the board coordinates (kept at 2.06:1, above).
- Checked by script at five sizes: every Tab stop shows a focus ring and is visible on screen; a
  control reached with Tab is scrolled clear of the floating menu (`scroll-padding-bottom:
  var(--float-clearance)` on the page and on the scrolling lists); no sideways scrolling at 320
  wide; with reduced motion no transition or animation is left (chessground's piece animation is
  turned off too).
- The board has an aria-label naming the move and its category ("Board after 8... d5, a
  mistake"); each step on the review and the Analysis board is read out through a hidden polite
  live region, as are a tried move's result and Mirror play's status.
- Moving pieces is by finger or mouse only; there is no keyboard way to make a move yet.

## Motion

Only pieces moving and state changes, 120–200ms ease-out: pieces 150ms, segmented 150ms,
switches 200ms, the move badge 160ms, the Brilliant tag, the evaluation bar 300ms, and the turning
ring while a tried move is checked. All of it is off under `prefers-reduced-motion`.
