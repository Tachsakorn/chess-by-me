/**
 * The phase of a position for mirror mode (est., docs/sources/mirror.md). The app had no phase
 * rule before; this one is simple on purpose and tuned by the backtest:
 * - endgame: queens, rooks, bishops and knights of both sides add up to 13 or less
 *   (N/B 3, R 5, Q 9), whatever the move number;
 * - opening: otherwise, the first 20 plies;
 * - middlegame: the rest.
 */
export type Phase = 'opening' | 'middlegame' | 'endgame';

export const PHASES: readonly Phase[] = ['opening', 'middlegame', 'endgame'];

/** At most this much non-pawn material (both sides) is an endgame (est.). */
export const ENDGAME_MATERIAL = 13;
/** Positions before this ply are the opening (est.). */
export const OPENING_PLIES = 20;

const VALUE: Record<string, number> = { n: 3, b: 3, r: 5, q: 9 };

/** Queens, rooks, bishops and knights of both sides, in points. */
export function nonPawnMaterial(fen: string): number {
  let total = 0;
  for (const char of fen.split(' ')[0] ?? '') total += VALUE[char.toLowerCase()] ?? 0;
  return total;
}

/** The phase of the position `fen`, reached after `ply` plies. */
export function phaseOf(fen: string, ply: number): Phase {
  if (nonPawnMaterial(fen) <= ENDGAME_MATERIAL) return 'endgame';
  return ply < OPENING_PLIES ? 'opening' : 'middlegame';
}
