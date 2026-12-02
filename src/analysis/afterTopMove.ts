/**
 * The position after the engine's top move, from what the game analysis already found (Game
 * Review's Best, 2026-12-01): the top line's score is the score of the position it leads to, and
 * the rest of that line is the reply. Nothing is searched; nothing here is a new rule.
 */
import type { PositionEval } from '@/contract';
import { expectedPoints } from './classify/expectedPoints';

/**
 * The evaluation of `fenAfter`, the position the top line of `before` reaches in one move (its
 * `ply`), or null when `before` has no line. One ply of the search is spent on the move itself.
 */
export function afterTopMove(
  before: PositionEval,
  fenAfter: string,
  ply: number,
): PositionEval | null {
  const top = before.lines[0];
  if (!top) return null;
  return {
    ply,
    fen: fenAfter,
    score: top.score,
    whiteExpected: expectedPoints(top.score),
    depth: Math.max(0, before.depth - 1),
    lines:
      top.uci.length > 1
        ? [{ rank: 1, score: top.score, uci: top.uci.slice(1), san: top.san.slice(1) }]
        : [],
    source: before.source,
  };
}
