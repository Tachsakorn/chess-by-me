# Sources: mirror mode (`src/analysis/mirror/`)

Mirror mode (1.4.0 target, brief `claude-code-brief-mirror-mode`, plan `docs/mirror-mode-plan.md`).
Numbers marked (est.) are starting guesses tuned by the backtest (M7), not facts.

## Time-control bucket (`timeBucket.ts`)

- Rule: estimated duration = initial + 40 x increment seconds; UltraBullet <= 29, Bullet <= 179,
  Blitz <= 479, Rapid <= 1499, Classical >= 1500. Lichess scalachess `Speed.scala` (rule only, no
  code copied; AGPL code is not copied in this project). Same thresholds as
  `src/data/timeControl.ts`, plus UltraBullet.
- A site's own label is never used. Chess.com daily (`1/86400`) and Lichess `TimeControl "-"`
  count as correspondence.

## Position key and phase (`fen4.ts`, `phase.ts`)

- Book key: the first four FEN fields (placement, side to move, castling, en passant); the brief's
  rule. FENs come from chess.js on both sides (stored games and the play screen), so the en passant
  field is written the same way.
- Phase (own rule, the app had none; est.): endgame when queens, rooks, bishops and knights of both
  sides add up to 13 points or less (N/B 3, R 5, Q 9); otherwise opening before ply 20, middlegame
  after. Tuned by the backtest (M7).

## Book (`book.ts`)

- Weight of a game = 0.5^(age_days/180) (est.), x0.5 when the user's rating in the game is more than
  300 from the current one (est.); the brief's rule. A game without a date counts as 180 days old.
- First 30 plies only (est.). Counts below 0.05 are dropped.
- Kept and grown rather than rebuilt (plan R1): the stored book is multiplied by the decay of the
  time passed, then new games are added; equal to weighting every game by its age now.

## Error model (`errorModel.ts`, `clock.ts`)

- Loss of a move = the mover's win% before (engine's best) minus after, never below 0. Win% is
  Lichess's formula already in `src/analysis/accuracy/winPercent.ts`
  (50 + 50 x (2 / (1 + exp(-0.00368208 x cp)) - 1), capped at +/-1000 cp).
- Blunder threshold: 15 win% (est.). **Not the brief's 20-30**: in the three real fixture games the
  app's own Blunder labels lose 14.5 and 21.0 win% (and Mistakes 11-15), so 20-30 would catch almost
  none. Lichess's own blunder line is a drop of 0.3 in "winning chances" (-1..1), which is 15 win%.
  Tuned by the backtest (M7).
- Temperature: the brief fits T offline so the mean loss of non-blunder moves matches. Stored
  analyses keep 2 lines per position, not the 6 the bot sees, so T cannot be fitted offline. The
  profile keeps the target mean loss and the picker solves T in each position (see picker).
- Blunder rate per phase x clock bucket with shrinkage: (blunders + m x prior) / (moves + m),
  m = 100 (est.); the brief's rule. Clock buckets: > 60 s, 20-60 s, < 20 s, unknown.
- Move kinds of a blunder (own rule): capture (incl. en passant); retreat (a piece, not a pawn,
  moving towards its own side); leaving an attacked piece (another knight, bishop, rook or queen of
  the mover is attacked and undefended or attacked by a cheaper piece); other.

## Behaviour (`behaviour.ts`)

- Time per move: share of the clock spent (spent / clock before), quantiles 10/25/50/75/90 per
  phase, at least 20 shares per phase (est.).
- Resign: median of the user's win% at the end of analysed games they lost by resignation.
- Draw offers are not in PGN: absent, never invented.

## Prior (`prior.ts`, `prior.json`, `scripts/mirror-prior.script.ts`)

- Source: Lichess open database (CC0), newest monthly file, streamed and cut as soon as every band has 500 player sides; only games with Lichess `[%eval]` on every move. No bots, no game under 20 plies, no correspondence.
- Measured with the same `moveSamples` as the user games. Start position = 15 cp (lila `evals.legacyInitial`).
- Thin cells (< 200 moves) fall back to the phase, then to the band.
- Bias: games with evals are games someone asked Lichess to analyse.

ไฟล์ lichess_db_standard_rated_2026-10.pgn.zst · อ่านแบบสตรีม (รอบแรก 10 MB ไล่ดู 29,250 เกม · **รอบ F1 2026-11-27: 130.7 MB ไล่ดู 403,297 เกม** เพื่อให้ 3 ช่วงบนสุดครบ 500 ฝั่ง เจ้าของตอบ 1ก ไม่เกิน 200 MB · 7 ช่วงล่างได้ค่าเดิมทุกตัว เพราะอ่านไฟล์เดิมจากต้นไฟล์) ไม่ได้โหลดทั้งไฟล์ เก็บเฉพาะเกมที่มี eval ของ Lichess ทุกตา · ไม่นับ bot, เกมสั้นกว่า 20 ตา, correspondence · 2026-11-27

| ช่วงเรตติ้ง | เกม | ฝั่งผู้เล่น | ตาเดิน | ตาพลาด (>15 win%) | อัตราพลาด | เสียเฉลี่ยตาปกติ (win%) |
|---|---|---|---|---|---|---|
| ต่ำกว่า 1000 | 296 | 501 | 15,153 | 1,430 | 9.4% | 1.92 |
| 1000–1199 | 327 | 501 | 14,765 | 1,312 | 8.9% | 2 |
| 1200–1399 | 322 | 501 | 15,669 | 1,383 | 8.8% | 1.92 |
| 1400–1599 | 302 | 500 | 15,015 | 1,100 | 7.3% | 2 |
| 1600–1799 | 311 | 501 | 16,212 | 1,249 | 7.7% | 2.02 |
| 1800–1999 | 325 | 500 | 16,253 | 1,101 | 6.8% | 2.01 |
| 2000–2199 | 339 | 500 | 17,768 | 1,037 | 5.8% | 1.94 |
| 2200–2399 | 349 | 500 | 18,279 | 983 | 5.4% | 1.85 |
| 2400–2599 | 355 | 500 | 19,851 | 1,009 | 5.1% | 1.69 |
| 2600 ขึ้นไป | 350 | 500 | 20,465 | 938 | 4.6% | 1.62 |

(ก่อน F1: "2200 ขึ้นไป" ช่วงเดียว 298 เกม 5.3% 1.76)

Also per band since F1: `phaseLossQuantiles`, the blunder-loss quantiles 10/25/50/75/90/99 of each phase (null under 30 blunders in that phase). 2600+ opening: 15.4 / 16.9 / 20.9 / 28.6 / 39.2 / 72.2 win%.

### Past the top band (`trendScale`, F1, est.)

A rating above the top band's (2600+, taken to stand for 2700, est.) blunders less along the bands' own trend: least squares of ln(blunder rate) against each band's middle, bands with at least 100 player sides; the factor exp(slope × (rating − 2700)), never below 0.25 (est.), multiplies every cell's rate and the mean loss of normal moves. With this file: Lichess 3102 (Hikaru's Chess.com blitz 3460) → 0.884; Lichess 3296 (bullet 3394) → 0.833. The data does not say strong players stop blundering: 2600+ players still blunder on 4.6% of moves, mostly in the middlegame and short of time.

### No free material (`material.ts`, F3, owner 2026-11-27)

- Only for a bot without blunders of the user's own (a rough mirror or a level, or fewer than 5 own hard-to-see blunders); a mirror with 5 or more keeps the user's behaviour (owner, C). Since 2026-11-28 every bot also passes the quick look below, so F3 now adds the deeper check (the reply search) for those bots only.
- In the opening for every rating, everywhere from Lichess 2300 (`STRONG_RATING`, owner's answer 2a).
- A blunder candidate is dropped when the side to move ends 2 or more points down (pawn 1, knight/bishop 3, rook 5, queen 9; est.) along its own engine line or along the move plus the opponent's best answer (a 50k-node search, est.), at the worst point after an opponent move with the recapture the line shows. First 5 plies (est.). No candidate left: a normal move.
- Checked on the owner's game: Hikaru's mirror, 180+0, after 1.c4 Nf6 2.Nc3 g6 3.h3 Bg7 4.d4 O-O: with every search rolling a blunder, 5.Ne4 went from 81% of 200 picks to 0 (`scripts/mirror-diagnose.script.ts`).

## Move picker (`picker.ts`, `levels.ts`)

- Search: MultiPV 6, 100k nodes (50k for bullet), 1,200 ms safety limit, `latest` lines (plan
  section 3: 198 ms median per move on the owner's laptop in Node; phones not measured yet).
- Book: drawn from (n_m + a x P_prior(m)) / (N + a), a = 2 (est.), when the weighted count here is
  at least 2 (backtest M7, docs/BENCHMARKS.md run 8; brief started at 3); the book of the kind of game first, the whole book when that one is thin. The
  brief's rule.
- Normal moves: softmax(-loss / T) over the lines that are not blunders; T solved per position so
  the expected loss equals the user's mean non-blunder loss (bisection on log T in 0.05..100).
- Blunder chance: h(phase, clock) x complexity factor 0.75 + 0.75 x min(1, gap / 20) (est.), at
  most 0.9; gap = win% between lines 1 and 2.
- Blunder moves (plausible blunders only, owner 2026-11-28, `docs/mirror-blunder-plan.md`): loss
  above the threshold, at most the user's largest **hard-to-see** blunder, and passing the quick look
  (below); drawn towards a loss taken from the user's own blunders (weight exp(-|loss - target| / 5),
  est.) times a human-looking weight (est.): capture x2, check x1.5, recapture x2, moving an attacked
  piece x1.5, and the share of the user's blunders made with that piece. When the 6 lines hold no
  such move, the 16 most human-looking other legal moves (est.) get a quick look and the first 6
  that pass are scored by a second search (`searchmoves`, 20k nodes).
- A roll that finds no plausible blunder is owed and made at a later move: at most 2 owed (est.),
  carried on the bot's moves of the game (a take-back takes it back). Without it the bot blundered
  a quarter as often as the owner (backtest, plan section 4); with it 6.3% of moves against the
  owner's 7.0% (BENCHMARKS run 9). This stands in for the plan's "h divided by the find rate",
  which needs an engine the profile builder doesn't have.
- Normal moves keep material: a line other than the best giving 2 or more points (as F3) more than
  the best line does is not a normal move.
- A move straight back to where the bot's last move came from weighs 0.1 (est.; the owner did it in
  18 of 2,574 opening moves, 0.7%), in normal and blunder moves; the book is not touched.

### Quick look (`quickLook.ts`, owner 2026-11-28)

- What a hurried player checks: captures and recaptures only, 4 plies (est.; 2 ends on an
  unanswered capture and reads Bxh6 gxh6 as one pawn, 3 over-counts), alpha-beta, most valuable
  victim first, pawn 1 / knight and bishop 3 / rook 5 / queen 9, a pawn reaching the last rank as a
  queen; and whether the opponent then has a mate in one. A move is visible when this look already
  shows material lost (any amount: the owner's answer Q1, not even a pawn).
- Its own capture generator (pseudo-legal; a capture leaving the king en prise loses it at the
  next ply): about 1 ms a move in Node, 99.7% the same as a chess.js prototype on the owner's 2,373
  moves.
- The owner's 162 blunders: 84 hard to see (52%), 28 a pawn, 13 two points, 18 a minor, 16 a rook,
  3 the queen or a mate in one. The bot's blunder sizes are the user's hard-to-see ones; a user
  with fewer than 5 of those gets the band's sizes (`MIN_OWN_BLUNDERS`), and the band's quantiles
  still include visible blunders (the prior was not rebuilt).
- Levels (no account or no analysed game): the prior band of the chosen rating is the whole error
  model; offered ratings 800, 1100, 1300, 1500, 1700, 1900, 2100, 2300 (one per band). The bot's
  blunder sizes are the band's quantiles 10-90 and its cap the band's 99th percentile. Never
  `UCI_LimitStrength`, `UCI_Elo` or `Skill Level`.
- A user with fewer than 5 hard-to-see blunders gets the band's blunder sizes and cap.

## Play screen (`src/ui/mirror/game.ts`, `botHabits.ts`, `useMirrorBot.ts`, 1.4 M4)

No code copied. Written for this project.

- Clocks as on Lichess: no clock runs until each side has made its first move; after that the mover
  pays the time spent, then gets the increment (Lichess game rules, "Clocks"). Running out of time
  loses, except a draw when the other side has no material that could ever mate (FIDE Laws of
  Chess 6.9). "Could mate" is simplified to: any pawn, rook or queen, or two minor pieces.
- Draws by the board: checkmate, stalemate, insufficient material, threefold repetition and the
  50-move rule, all from chess.js.
- Think time: a share of the bot's clock drawn from the user's time-per-move quantiles of the phase
  (straight between the kept quantiles 10/25/50/75/90, flat beyond them). Without a habit for the
  phase: 2.5% of the clock (est., about 40 moves a game). Bounds 250 ms to 30 s and never more than a
  quarter of the clock (est.). The bot's first move, before any clock runs, takes at most 1.5 s
  (est.). The engine's own search time counts towards the think time.
- Resigning: below the user's `resignBelow` win%, or below 2% without one (est.), and never before
  ply 20 (est.).
- A draw offer is accepted when the bot's own win% in the last position it searched is 55 or less
  (est.; the brief: accept when the engine says it is equal). PGNs record no draw offers, so there is
  nothing of the user's to learn here (behaviour.ts).
- Nodes per search: 50k for bullet chips, 100k otherwise (picker.ts, BENCHMARKS run 8).

## Chess.com rating on the Lichess scale (`ratingScale.ts`, `ratingScale.json`, F0)

Data, not code: Théophile Wallez, "What is a Lichess rating worth on Chess.com? An empirical
conversion", v1.0.0, https://github.com/theophile-wallez/lichess-chesscom-ratings
(`data/conversion.json`, fitted on 35,515 pairs of the same players' ratings on both sites,
collected 20-21 October 2026; data CC BY 4.0, credited on the Licenses page and in
THIRD-PARTY-NOTICES). Only the Lichess and Chess.com columns of the bullet, blitz and rapid rows are
kept. Checked 2026-11-27.

- The table gives a Lichess rating's Chess.com equivalent. The app needs the other way, so it is
  read backward by straight lines between rows. Its author warns that this is not exactly the
  Chess.com rating's Lichess equivalent (a regression is not symmetric): an estimate (est.).
- Covered: Chess.com bullet 245-2876, blitz 275-2771, rapid 284-2389. Past the top the slope of the
  last four rows goes on (est.); past the bottom that of the first four, never below 400 (est.).
- Speed: bullet and UltraBullet → bullet, blitz → blitz, rapid, classical and correspondence →
  rapid (Chess.com has no classical, and daily is not in the table; est.).
- Used for the profile's rating (the newest rating of the kind of game played most) before the
  prior band is read, in the profile builder and in the bot model. Lichess accounts and the levels
  (already Lichess ratings) are not converted.

## Auto-adjust after Serious games (`adjust.ts`, `src/ui/mirror/mirrorAdjust.ts`, M6)

No code copied. Written for this project. Plan: `docs/mirror-m6-plan.md` (owner, 2026-11-29).

- One step per account and time-control bucket, -3..+3 (+ = stronger). The bot's target mean loss
  of normal moves (so the temperature T the picker solves from it) and its blunder chance h are
  both multiplied by m = 1 - `STEP_SIZE` x step. `STEP_SIZE` = 0.10 and the cap of 3 steps (±30%)
  are estimates (est.). Nothing else of the model changes: blunder sizes, the cap, the quick look,
  no free material and the blunder debt stay as they are (tested at -3 and +3 on the evidence
  positions).
- Blocks of `WINDOW` = 10 Serious games against the user's own Mirror at the current step, in the
  same bucket (owner, Q1: blocks, each game judged once). Score in half-points: above 65% one step
  stronger, below 35% one step weaker, exactly 65% or 35% nothing (the brief's thresholds). The
  block starts empty after each look. Practice games and level bots never count; levels are never
  adjusted. Games saved before M6 have no bucket and never count. Leaving a game resigns it, so it
  counts as a loss (owner, Q3).
- A rebuilt Mirror is another bot when its tier changes or its mean loss or average blunder chance
  (over the 12 phase x clock cells) moves by more than `BASE_CHANGE` = 25% (est.): the count
  restarts and the step is kept (owner, Q2).
- How strong one step is, nobody has measured. The prior table (`prior.json`) hints it may be a lot:
  h falls from 9.4% to 4.6% of moves from the lowest to the highest band (about 8% per 200-point
  band) while the mean loss stays 1.6-2.0; that is cross-sectional, not a measurement.
- Simulation with made-up results (`npm run script -- mirror-m6-sim`, the app's own loop, 2,000
  runs each, 10% draws (est.), one step = E rating points):

| case | games | E per step | end step ≠ 0 | mean step size | changes | score, last 50 |
|---|---|---|---|---|---|---|
| fair Mirror (50%) | 200 | 40 | 59% | 0.69 | 5.6 | 0.50 |
| fair Mirror (50%) | 200 | 150 | 30% | 0.30 | 7.1 | 0.50 |
| old Mirror (user ~80%) | 100 | 40 | 100% | 2.98 | 3.1 | 0.67 |
| old Mirror (user ~80%) | 100 | 150 | 99% | 1.59 | 4.4 | 0.50 |
| slightly weak (user ~60%) | 100 | 40 | 87% | 1.45 | 3.1 | 0.53 |
| slightly weak (user ~60%) | 100 | 150 | 49% | 0.51 | 3.8 | 0.50 |
| too strong (user ~20%) | 100 | 40 | 100% | 2.98 | 3.1 | 0.33 |
| too strong (user ~20%) | 100 | 150 | 99% | 1.61 | 4.4 | 0.50 |

  One block of a fair Mirror crosses 65/35 about 26% of the time (10 games is a small sample); the
  step wanders around 0 and the score stays at 50%. The cap is felt when a step is small: an 80% gap
  ends at 67% with 40 points per step.
