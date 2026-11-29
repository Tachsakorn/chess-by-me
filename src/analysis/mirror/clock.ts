/**
 * The clock bucket of a move for the mirror error model: how much time the mover had before it.
 * Brief buckets: more than 60 s, 20-60 s, under 20 s; `unknown` when the game has no clock.
 */
import type { GameMove, GameRecord } from '@/contract';

export type ClockBucket = 'over60' | '20to60' | 'under20' | 'unknown';

export const CLOCK_BUCKETS: readonly ClockBucket[] = ['over60', '20to60', 'under20', 'unknown'];

export function clockBucket(seconds: number | null): ClockBucket {
  if (seconds === null) return 'unknown';
  if (seconds > 60) return 'over60';
  if (seconds >= 20) return '20to60';
  return 'under20';
}

/**
 * The mover's clock before `move`, in seconds; null when unknown. Read back from what the importer
 * keeps: spent = before + increment - after.
 */
export function clockBefore(move: GameMove, game: Pick<GameRecord, 'timeControl'>): number | null {
  if (move.clockSeconds === null || move.spentSeconds === null) return null;
  const increment = game.timeControl?.incrementSeconds ?? 0;
  return Math.max(0, move.clockSeconds + move.spentSeconds - increment);
}
