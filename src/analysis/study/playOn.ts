/**
 * "Prove it by playing on" (R2, spec 3.2; docs/sources/study.md): after a correct move the reader
 * plays on against the engine's best replies; the line is proved when the advantage is still there.
 */
import type { Color, MoveReview, Score } from '@/contract';
import { expectedPointsFor } from '../classify/expectedPoints';

/** The reader's moves to play on (owner, 2026-12-07: 3 of the spec's 3–5). */
export const PLAY_ON_MOVES = 3;
/** How far under the target the reader may end and still have proved it (est., to tune). */
export const PROOF_SLACK = 0.1;

export type PlayOn = 'continue' | 'proved' | 'slipped';

export const SLIPS: ReadonlySet<MoveReview['category']> = new Set([
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
]);

export function playOnVerdict(input: {
  mover: Color;
  /** The mover's expected points at the puzzle position with best play. */
  target: number;
  /** The evaluation after each of the reader's play-on moves, in order. */
  after: readonly Score[];
  /** The reviews of those moves. */
  labels: readonly MoveReview[];
  gaveMate: boolean;
}): PlayOn {
  if (input.gaveMate) return 'proved';
  if (input.labels.some((label) => SLIPS.has(label.category))) return 'slipped';
  const last = input.after[input.after.length - 1];
  if (last && expectedPointsFor(last, input.mover) < input.target - PROOF_SLACK) return 'slipped';
  // A game over by the rules (a draw) ends it here, the result kept.
  return input.after.length >= PLAY_ON_MOVES || last?.kind === 'over' ? 'proved' : 'continue';
}

/**
 * The game over by the rules on the board (checkmate, stalemate, a dead position: the evaluation's
 * `over`, which has no lines and so no reply): playing on ends there. Proved when the final result
 * still keeps the target (a draw is 0.5 for each side), within PROOF_SLACK; slipped when not. Null
 * while the game goes on.
 */
export function playOnEnded(input: {
  mover: Color;
  target: number;
  /** The evaluation of the position on the board. */
  after: Score;
}): Exclude<PlayOn, 'continue'> | null {
  if (input.after.kind !== 'over') return null;
  return expectedPointsFor(input.after, input.mover) >= input.target - PROOF_SLACK
    ? 'proved'
    : 'slipped';
}

/** The target to keep while playing on: the mover's expected points of the puzzle position. */
export function playOnTarget(before: Score, mover: Color): number {
  return expectedPointsFor(before, mover);
}
