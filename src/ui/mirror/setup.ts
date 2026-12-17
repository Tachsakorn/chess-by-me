/**
 * What the Mirror setup screen works out (1.4): the time chip picked at first and when a saved
 * mirror is built again. Pure.
 */
import type { GameRecord } from '@/contract';
import { tcBucket, tcBucketOfGame, type TcBucket } from '@/analysis/mirror/timeBucket';
import type { RefreshState } from '@/ui/app/appStore';
import { parseTimeChoice, TIME_CHOICES, type TimeChoice } from './game';

const BY_BUCKET: Record<TcBucket, TimeChoice> = {
  ultraBullet: '1+0',
  bullet: '1+0',
  blitz: '3+0',
  rapid: '10+0',
  classical: '15+10',
  correspondence: '15+10',
};

function mostCommon<T>(items: readonly T[]): T | null {
  const counts = new Map<T, number>();
  for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/** The chip the user plays most; else the chip of the kind of game they play most; else 5+0. */
export function defaultTimeChoice(games: readonly GameRecord[]): TimeChoice {
  const chips = games.flatMap((game) => {
    const tc = game.timeControl;
    const chip = TIME_CHOICES.find((choice) => {
      const { initial, increment } = parseTimeChoice(choice);
      return tc?.initialSeconds === initial && (tc.incrementSeconds ?? 0) === increment;
    });
    return chip ? [chip] : [];
  });
  const chip = mostCommon(chips);
  if (chip) return chip;
  const bucket = mostCommon(games.flatMap((game) => tcBucketOfGame(game) ?? []));
  return bucket ? BY_BUCKET[bucket] : '5+0';
}

export function bucketOfChoice(choice: TimeChoice): TcBucket {
  const { initial, increment } = parseTimeChoice(choice);
  return tcBucket({
    raw: `${initial}+${increment}`,
    initialSeconds: initial,
    incrementSeconds: increment,
    timeClass: 'blitz',
  })!;
}

/** A saved mirror is built again when a stored game is not in it yet or more games are analysed. */
export function needsRebuild(
  saved: { countedGames: readonly string[]; confidence: { analysedGames: number } } | null,
  gameIds: readonly string[],
  analysed: number,
): boolean {
  if (!saved) return true;
  const counted = new Set(saved.countedGames);
  return gameIds.some((id) => !counted.has(id)) || analysed > saved.confidence.analysedGames;
}

/**
 * Whether the Mirror waits instead of being built (STATUS round 73): the account has no game
 * stored yet and the update from the site is running or about to start. Once the update is over
 * with still no game (an account with no games, a site that cannot be reached), it is built from
 * none, as before.
 */
export function waitsForFirstGames(refresh: RefreshState, storedGames: number): boolean {
  return storedGames === 0 && (refresh === 'loading' || refresh === 'idle');
}

/**
 * The games Mirror learns from (book, mistakes, habits, rating): the account's stored games except
 * the older ones the back-fill brought for Study (R4 Task 9; owner, 2026-12-14: Mirror stays on
 * the games it had before, the ones the sync keeps and the reader's own).
 */
export function mirrorGames(
  games: readonly GameRecord[],
  backfilled: Iterable<string>,
): GameRecord[] {
  const left = new Set(backfilled);
  if (left.size === 0) return [...games];
  return games.filter((game) => !left.has(game.id));
}
