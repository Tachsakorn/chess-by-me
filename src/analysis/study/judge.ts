/**
 * How a move tried on a Study puzzle is judged (R2, spec 3.2; docs/sources/study.md). The tried
 * move is labelled by the review screen's own "try your own move" check (`reviewTriedMove`); this
 * only turns that label into a verdict.
 */
import type { MoveCategory, MoveReview } from '@/contract';

export type Verdict = 'correct' | 'correct-better-exists' | 'good' | 'wrong';

/** How high a correct label ranks, for "there is better" (Book counts as correct, owner). */
const CORRECT_RANK: Partial<Record<MoveCategory, number>> = {
  brilliant: 4,
  great: 3,
  best: 2,
  excellent: 1,
  book: 1,
};

/**
 * The verdict on `tried`. `top` is the review of the engine's first move from the same position
 * (null if unknown): a correct move that is not the engine's first (`tried.playedIsBest` false)
 * while the first move ranks higher is `correct-better-exists`.
 */
export function judgeAttempt(tried: MoveReview, top: MoveReview | null): Verdict {
  if (tried.category === 'good') return 'good';
  const rank = CORRECT_RANK[tried.category];
  if (rank === undefined) return 'wrong';
  const topRank = top ? (CORRECT_RANK[top.category] ?? 0) : 0;
  return !tried.playedIsBest && topRank > rank ? 'correct-better-exists' : 'correct';
}
