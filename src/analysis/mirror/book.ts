/**
 * Mirror mode M2a: the user's own opening book, from their stored games (analysed or not).
 *
 * One table per colour the user played: fen4 of the position before the user's move -> UCI move ->
 * weighted count. A game's weight is 0.5^(age in days / 180) (est.), halved again when the user's
 * rating in that game is more than 300 away from now (est.). Only the first 30 plies count (est.):
 * past that a position almost never comes back.
 *
 * The book is kept and grown, not rebuilt (plan R1): the device keeps 200 unanalysed games per
 * account, so games dropped later must stay counted. Before new games are added, every count is
 * multiplied by the decay of the time passed (`decayBook`), which is the same as weighting every
 * game by its age now.
 */
import type { Color, GameRecord } from '@/contract';
import { fen4 } from './fen4';

export type BookTable = Record<string, Record<string, number>>;
export interface Book {
  white: BookTable;
  black: BookTable;
}

export const HALF_LIFE_DAYS = 180;
export const RATING_GAP = 300;
export const BOOK_PLIES = 30;
/** Counts below this are dropped, to keep the stored book small. */
export const MIN_COUNT = 0.05;
/** A game without a date counts as this old. */
const UNDATED_DAYS = HALF_LIFE_DAYS;
const DAY_MS = 86_400_000;

export function emptyBook(): Book {
  return { white: {}, black: {} };
}

/** 0.5^(age / half-life); a date in the future counts as now. */
export function ageWeight(playedAtMs: number, nowMs: number): number {
  const days = Math.max(0, nowMs - playedAtMs) / DAY_MS;
  return 0.5 ** (days / HALF_LIFE_DAYS);
}

/** The weight of one game: its age, and its rating against the user's rating now. */
export function gameWeight(
  game: { playedAt: number | null; rating: number | null },
  currentRating: number | null,
  nowMs: number,
): number {
  const age =
    game.playedAt === null
      ? 0.5 ** (UNDATED_DAYS / HALF_LIFE_DAYS)
      : ageWeight(game.playedAt, nowMs);
  const far =
    game.rating !== null &&
    currentRating !== null &&
    Math.abs(game.rating - currentRating) > RATING_GAP;
  return far ? age * 0.5 : age;
}

/** Adds the moves `color` played in the first BOOK_PLIES plies, each with `weight`. */
export function addGameToBook(book: Book, game: GameRecord, color: Color, weight: number): void {
  const table = book[color];
  for (const move of game.moves) {
    if (move.ply > BOOK_PLIES) break;
    if (move.color !== color) continue;
    const key = fen4(move.fenBefore);
    const entry = (table[key] ??= {});
    entry[move.uci] = (entry[move.uci] ?? 0) + weight;
  }
}

/** Multiplies every count by `factor`; drops counts and positions that fall below MIN_COUNT. */
export function decayBook(book: Book, factor: number): void {
  for (const table of [book.white, book.black]) {
    for (const [key, moves] of Object.entries(table)) {
      for (const [uci, count] of Object.entries(moves)) {
        const next = count * factor;
        if (next < MIN_COUNT) delete moves[uci];
        else moves[uci] = next;
      }
      if (Object.keys(moves).length === 0) delete table[key];
    }
  }
}

/** The user's moves in this position (they are the side to move), and their total weight. */
export function bookChoices(
  book: Book,
  fen: string,
): { moves: Record<string, number>; total: number } {
  const side: Color = fen.split(' ')[1] === 'b' ? 'black' : 'white';
  const moves = book[side][fen4(fen)] ?? {};
  const total = Object.values(moves).reduce((sum, count) => sum + count, 0);
  return { moves: { ...moves }, total };
}
