/**
 * Mirror mode M1: which kind of game a time control is, by Lichess's rule, never by the label a
 * site gave (Chess.com and Lichess disagree for 8-10 minutes and for 25 minutes and over).
 *
 * Estimated duration = initial + 40 x increment seconds; at most 29 UltraBullet, at most 179
 * bullet, at most 479 blitz, at most 1499 rapid, otherwise classical (scalachess Speed.scala, the
 * same rule as `timeClassFor` in src/data/timeControl.ts, which has no UltraBullet). Source
 * recorded in docs/sources/mirror.md.
 */
import type { GameRecord, TimeControl } from '@/contract';

export type TcBucket =
  'ultraBullet' | 'bullet' | 'blitz' | 'rapid' | 'classical' | 'correspondence';

export const TC_BUCKETS: readonly TcBucket[] = [
  'ultraBullet',
  'bullet',
  'blitz',
  'rapid',
  'classical',
  'correspondence',
];

/** The bucket of a time control; null when it says nothing usable. */
export function tcBucket(timeControl: TimeControl | null): TcBucket | null {
  if (timeControl === null) return null;
  if (timeControl.timeClass === 'daily') return 'correspondence';
  const initial = timeControl.initialSeconds;
  if (initial === null) return null;
  const estimate = initial + 40 * (timeControl.incrementSeconds ?? 0);
  if (estimate <= 29) return 'ultraBullet';
  if (estimate <= 179) return 'bullet';
  if (estimate <= 479) return 'blitz';
  if (estimate <= 1499) return 'rapid';
  return 'classical';
}

/**
 * The bucket of a game. Lichess writes `TimeControl "-"` for correspondence and unlimited games,
 * which the importer keeps as no time control: from Lichess that means correspondence.
 */
export function tcBucketOfGame(game: Pick<GameRecord, 'source' | 'timeControl'>): TcBucket | null {
  if (game.timeControl === null && game.source === 'lichess') return 'correspondence';
  return tcBucket(game.timeControl);
}
