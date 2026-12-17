/**
 * How many games the device keeps for each connected account (Fable review A6-02).
 *
 * 200 because: one update brings at most 50 Lichess games or one to two Chess.com months (a busy
 * player's month can be a few hundred); My Games shows 20 at a time; a game takes 25-31 kB, so
 * 200 is about 6 MB per account; and the app reads all of an account's games when it opens, so
 * the list must stay small enough to read quickly on a phone. Analysed games are kept beyond
 * this: the user asked for them, and their analysis took minutes.
 */
export const KEEP_PER_ACCOUNT = 200;

/**
 * How many games the background analysis (R4) has analysed that the device keeps per account
 * (owner decision 3, 2026-12-09): beyond it, the oldest of them go, analysis and all. A game the
 * reader analysed or opened is not one of them and is always kept. About 400 x 31 kB of games
 * plus their analyses: a few tens of MB per account at most.
 */
export const BACKGROUND_KEEP = 400;

export interface KeptGame {
  id: string;
  /** ISO time; null when the game has no date (it counts as the oldest). */
  playedAt: string | null;
}

/** The games the background analysed, and how many of them to keep. */
export interface BackgroundKeep {
  ids: ReadonlySet<string>;
  cap: number;
}

function newestFirst(a: KeptGame, b: KeptGame): number {
  return (b.playedAt ?? '').localeCompare(a.playedAt ?? '') || a.id.localeCompare(b.id);
}

/**
 * The games to delete so that at most `keep` remain besides the analysed ones: the oldest
 * unanalysed games. A game in `analysed` (analysed by the reader, opened, or waiting in the queue)
 * is never named and does not take a place. With `background`, the games the background analysed
 * (and not in `analysed`) are counted apart: the oldest beyond `background.cap` of them are named
 * too (R4 Task 4). Unanalysed games in `first` (older games the back-fill brought, waiting for the
 * background, R4 Task 9) keep their places ahead of the others, within the same `keep`: so the
 * device never holds more games than it did before the back-fill.
 */
export function gamesToDrop(
  rows: readonly KeptGame[],
  analysed: ReadonlySet<string>,
  keep: number,
  background?: BackgroundKeep,
  first?: ReadonlySet<string>,
): string[] {
  const free = rows.filter((row) => !analysed.has(row.id));
  const byBackground = (row: KeptGame) => background?.ids.has(row.id) ?? false;
  const waiting = (row: KeptGame) => (first?.has(row.id) ? 0 : 1);
  const unanalysed = free
    .filter((row) => !byBackground(row))
    .sort((a, b) => waiting(a) - waiting(b) || newestFirst(a, b));
  const drop = unanalysed.slice(keep).map((row) => row.id);
  if (!background) return drop;
  const analysedInBackground = free.filter(byBackground).sort(newestFirst);
  return [...drop, ...analysedInBackground.slice(background.cap).map((row) => row.id)];
}
