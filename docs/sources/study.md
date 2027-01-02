# Sources: Study (`src/analysis/study/`)

Study, phase 1 (R2). The spec is `docs/superpowers/specs/2026-12-07-study-roadmap-design.md` and the
plan is `docs/superpowers/plans/2026-12-07-r2-study-phase1.md`. Numbers marked (est.) are starting
values that the owner tunes after trying Study on their own games (spec section 7). No code is
copied from lila or Chesskit. The puzzles are this app's own saved analyses; the public puzzles (R5,
last section) are the one exception.

## Phase (`phase.ts`)

- The rule is Mirror's (`src/analysis/mirror/phase.ts`, `docs/sources/mirror.md`):
  - **Endgame:** the queens, rooks, bishops and knights of both sides add up to 13 points or less
    (N/B 3, R 5, Q 9).
  - **Opening:** otherwise, before ply 20.
  - **Middlegame:** the rest.
  - Mirror's numbers are estimates (est.), tuned by Mirror's backtest.
- **This project's own addition (est.):** a move still in the opening book (ply ≤ the analysis's
  `opening.lastBookPly`) is the opening, however late it comes. A mistake inside a known line is an
  opening lesson.
- Material is measured on the position **before** the move, the one the reader is shown.

## Which moves become puzzles (`select.ts`)

- **Labels (spec 3.1, owner):**
  - Miss → Tactics.
  - Blunder and Mistake → the phase they were played in.
  - Inaccuracy and milder → never.
  - Only the account owner's own moves.
- **"Still level" (`STUDY_MIN_EXPECTED = 0.33`):**
  - The mover's expected points **before** the move are at least 0.33 (owner, 2026-12-07; the spec
    says about 30–35%, to be tuned).
  - The function is the same expected points that the move labels use: `expectedPointsFor` in
    `src/analysis/classify/expectedPoints.ts`, the WintrChess method (see `classification.md`).
  - The score before the move is the saved evaluation of the position before it, at the depth the
    game was analysed at.
  - Why: a blunder made from an already lost position (a piece thrown away in a lost game, or a
    game played for fun) is not a lesson. A slip from a slightly worse position still is.
- **Analyses made under older labelling rules** (`rulesVersion` below `RULES_VERSION`) give no
  puzzles. Their labels are not trusted until the review screen rebuilds them.
  - The hub now says so (owner, 2026-12-07): when only such analyses are saved, a message that
    they need updating in Game Review; beside current ones, a line under the lists with how many.
    They are not relabelled in Study: that runs the whole labelling again for each game
    (60–80 ms a game, measured on the fixtures) every time Study opens.

## One puzzle per missed idea (`select.ts`)

- **The rule (owner, 2026-12-07):** when two of the owner's moves in a row, in the same game, are
  both puzzles and the engine's best move is the same for both, they are one puzzle: only the
  first is kept. This project's own rule, no outside source.
- "In a row" means the owner's very next move: the plies are exactly 2 apart (the opponent's reply
  is between them).
- "The same best move" means the same move in UCI notation (from-square, to-square, promotion
  piece), from the saved analysis (`MoveReview.best`). A move with no saved best move is never
  joined to another.
- A longer run is still one puzzle: each move is compared with the owner's move just before it,
  kept or not, so three such moves in a row give one puzzle, the first.
- Only moves that are puzzles by the rules above are compared (the label, the owner's own move,
  "still level"). A move that is not a puzzle breaks the run.
- A move made on low time (below) neither starts nor continues a run: it is still found and
  flagged, but the next move is compared as if the run had broken there. So the owner's next move
  is never left out as "the same idea" as a low-time move, which the course leaves out anyway
  (owner, 2026-12-07; before, both were lost).
- Why: the owner missed the same idea twice (a capture or a mate that stayed on the board), and
  the second puzzle would ask for the answer just given.

## Low time (`select.ts`, `lowTimeBefore`)

- A move is made on low time when the mover's clock before it is under
  `max(10 s, 10% of the initial time)` (owner, 2026-12-07).
- The clock before the move is the mover's clock after their previous move. For their first move
  it is the initial time.
- When the clock or the initial time is unknown (daily games, pasted PGN without clocks), the move
  does not count as low time.
- In R2, low-time moves are flagged and kept out of the course. Their own small group comes in R3
  (spec 3.1).

## Order (`select.ts`)

- Slow games come first (spec 3.1, Bullet): Classical and Daily, then Rapid, then Blitz, then games
  with no known time class, then Bullet. Daily is grouped with Classical (owner, 2026-12-07).
- Inside each group: newest game first, then by move.

## Judging a tried move (`judge.ts`)

- The tried move is labelled by the same code as "try your own move" on the review screen
  (`reviewTriedMove`), at the depth the game was analysed at.
- **Correct, then play on:** Brilliant, Great, Best and Excellent. Book also counts as correct
  (owner, 2026-12-07).
- **Good:** "playable, there is better". The reader tries again or sees the answer.
- **Wrong:** Inaccuracy and worse. The reader is shown why.
- **"There is better":** a correct move when the engine's first move from the same position has a
  higher label. Ranks: Brilliant 4, Great 3, Best 2, Excellent and Book 1. The reader is told and
  invited to look again.

## Proving it by playing on (`playOn.ts`)

- `PLAY_ON_MOVES = 3`: the reader plays 3 of their own moves against the engine's best replies
  (owner, 2026-12-07; the spec says 3–5).
- **Proved:** after those moves, the reader's expected points are still at least the target minus
  `PROOF_SLACK = 0.10` (est., this plan's own value, owner to tune). Giving mate proves it at once.
  The target is the mover's expected points at the puzzle position with best play.
- **Slipped:** any play-on move labelled Inaccuracy or worse, or a drop below the line.
- **The game over by the rules** (`playOnEnded`, owner, 2026-12-07; this project's own rule):
  checkmate, stalemate or a dead position (too little material to mate) on the board, after the
  reader's found move, a play-on move, or the engine's reply. The evaluation of such a position is
  `over` with no lines, so there is no reply to play on against: playing on ends there, before the
  3 moves.
  - The verdict is on the final result: **proved** when the reader's expected points of the result
    (a win 1, a draw 0.5, a loss 0) are still at least the target minus `PROOF_SLACK`, **slipped**
    when not. A draw from a winning position is therefore a slip; a draw held from a level or
    worse position proves it.
  - A play-on move labelled Inaccuracy or worse is still a slip, as above. A first move judged
    wrong or merely good stays wrong or good: the game ending does not change the verdict on it.
  - Giving mate still proves it at once (unchanged): a won result is 1 for the mover.
- The engine's replies come from the live evaluation of each new position (as on the review screen
  with `tried.evals`), never from the saved game evaluations.

## Public puzzles (R5, `scripts/build-public-puzzles.mjs`, `src/data/publicPuzzles/`)

For a reader whose own games give fewer than 20 puzzles. The plan is
`docs/superpowers/plans/2026-12-31-r5-public-puzzles.md`. Every rule below is this project's own
choice (est. where a number is not explained); the pure ones are in `scripts/public-puzzle-rules.mjs`.

- **Source:** the Lichess puzzle database, `lichess_db_puzzle.csv.zst`, CC0-1.0,
  https://database.lichess.org. Data only: no code of `ornicar/lichess-puzzler` or lila (AGPL-3.0).
- **Filter:** `RatingDeviation` at most 90, `Popularity` at least 90, `NbPlays` at least 500, rating
  600 to 2399, at most 4 moves by the reader.
- **Topic:** `studyPhase` (above) on the position the reader gets, with no book ply. A middlegame
  position goes to Tactics when Lichess tags it with a named motif or a mate (`MOTIFS`).
- **Which 1,500 of a topic:** evenly from nine rating bands of 200, most popular first, then most
  played, then by id. One puzzle per source game, and one per position (the same opening trap is
  reached in many games). A band that runs out is filled from the nearest bands.
- **Checked by our engine:** Stockfish 17.1 lite, depth 18, two lines, 16 MB hash, a cleared engine
  for each position (as Game Review). At every position the reader gets, the engine's first move must be the
  stored one and its second at least 0.10 expected points worse (where Mistake starts,
  `LOSS_BELOW`; `expectedPointsFor`). At the last move of a mating line only the first half is
  asked: any mate is accepted there in the app. A refused puzzle gives its place to the next one.
- **The run (2027-01-01):** the file with `Last-Modified` 2026-12-01 20:55:29 GMT, 311,006,374 bytes.

  | What | Number |
  |---|---|
  | Puzzles read | 6,217,718 |
  | Left by the filter | 1,998,654 (Opening 42,522 · Middlegame 510,612 · Endgame 274,733 · Tactics 1,170,787) |
  | Checked by the engine | 6,043 |
  | Refused | 43: another first move 34, second move too good 9 (Opening 6 · Middlegame 3 · Endgame 5 · Tactics 29) |
  | Shipped | 6,000, with 14,119 positions for the reader; every band full (166 or 167), none filled from another |
  | Time | about 31 minutes for 5,570 puzzles, two engines, Node, the owner's desktop |

- **Left out of the files:** the link to the game (it leads to real players), themes, opening tags.
- **Judging a move (`src/ui/study/publicPuzzles.ts`):** the stored answer is right, and so is any
  checkmate; every other move is wrong. No engine runs in the app for these.
- **Level:** the primary account's rapid, else blitz, else bullet, else the other account's; a
  Chess.com rating through `lichessEquivalent` (`mirror.md`). 1200 when none is known (est.). A
  game rating is not a puzzle rating: it is only where to begin.
- **When the group shows (`showPublic`):** fewer than 20 of the reader's own puzzles are open, or one
  public puzzle has been tried (est., the owner's choice of 2026-12-31). Public puzzles never count in
  the reader's own numbers.
- **Which one is next (`nextPublicPuzzle`):** never a solved one. Untried ones first, then failed or
  shown ones, then those opened this visit; within each, the nearest to the level, the easier of two
  as near.
- **What is kept:** the result under `public:<topic>:<id>`, with `tries`: the first move, and one more
  for each wrong move after it. The topic's file is kept in the app's storage, so it outlives an
  app update; a copy of another set version, or a damaged one, is fetched again.
