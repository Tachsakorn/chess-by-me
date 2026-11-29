/**
 * Chess.com ratings on the Lichess scale, before the prior (whose bands are Lichess ratings) is read
 * (owner, 2026-11-27: F0). Lichess ratings are used as they are.
 *
 * Data: Théophile Wallez, "What is a Lichess rating worth on Chess.com? An empirical conversion",
 * v1.0.0, fitted on 35,515 rating pairs collected on 20-21 October 2026,
 * https://github.com/theophile-wallez/lichess-chesscom-ratings, CC BY 4.0 (ratingScale.json holds
 * its conversion.json rows, Lichess and Chess.com columns only). Source in docs/sources/mirror.md.
 *
 * - The table gives the Chess.com rating of a Lichess rating. Its author notes that read backward
 *   it is not exactly a Chess.com rating's Lichess equivalent; every speed rises steadily, so the
 *   inverse is well defined and is used here as an estimate (est.).
 * - Past either end of the table: along the slope of its last (first) four rows (est.).
 * - Chess.com has no classical speed and daily is not in the table: rapid is used (est.).
 */
import type { TcBucket } from './timeBucket';
import table from './ratingScale.json';

export type Speed = 'bullet' | 'blitz' | 'rapid';

const ROWS = table.speeds as Record<Speed, [number, number][]>;
/** Rows the slope past the ends is taken over. */
const EDGE_ROWS = 4;
/** No Lichess equivalent below this (est.: the lowest Lichess ratings in practice). */
const FLOOR = 400;

export function speedOf(bucket: TcBucket | null): Speed {
  if (bucket === 'ultraBullet' || bucket === 'bullet') return 'bullet';
  if (bucket === 'blitz' || bucket === null) return 'blitz';
  return 'rapid';
}

export function lichessEquivalent(chesscom: number, speed: Speed): number {
  const rows = ROWS[speed];
  const along = (a: [number, number], b: [number, number]) =>
    a[0] + ((chesscom - a[1]) * (b[0] - a[0])) / (b[1] - a[1]);
  const first = rows[0]!;
  const last = rows[rows.length - 1]!;
  if (chesscom <= first[1]) {
    return Math.max(FLOOR, Math.round(along(first, rows[EDGE_ROWS - 1]!)));
  }
  if (chesscom >= last[1]) return Math.round(along(rows[rows.length - EDGE_ROWS]!, last));
  for (let i = 1; i < rows.length; i++) {
    const b = rows[i]!;
    if (chesscom <= b[1]) return Math.round(along(rows[i - 1]!, b));
  }
  return last[0];
}

/** The rating the prior is read with: a Chess.com rating converted, a Lichess one as it is. */
export function priorRating(
  site: 'lichess' | 'chesscom',
  rating: number | null,
  bucket: TcBucket | null,
): number | null {
  if (rating === null || site === 'lichess') return rating;
  return lichessEquivalent(rating, speedOf(bucket));
}
