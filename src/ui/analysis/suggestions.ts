/**
 * The beginner's words of the analysis board (Walnut + Forest, owner 2026-12-01, drawing FINAL 5):
 * the evaluation as a plain sentence, and a tag for each engine line. Thresholds approved by the
 * owner on 2026-12-01: under 0.3 of a pawn "equal", up to 1.0 "slightly ahead", up to 2.5
 * "clearly ahead", beyond that "winning", a forced mate "mate in N". The engine's first line is
 * "Best move"; another within 0.5 of a pawn of it is "Good", one further away "Weaker".
 */
import type { Color, Score } from '@/contract';

export type Standing =
  | { kind: 'equal' }
  | { kind: 'ahead'; side: Color; by: 'slightly' | 'clearly' | 'winning' }
  | { kind: 'mate'; side: Color; moves: number }
  | { kind: 'over'; winner: Color | null };

/** Pawns, from White's side. */
const EQUAL = 0.3;
const SLIGHTLY = 1.0;
const CLEARLY = 2.5;
/** A line further than this from the first one, in pawns, is "Weaker". */
const GOOD_GAP = 0.5;

export function standing(score: Score): Standing {
  if (score.kind === 'over') return { kind: 'over', winner: score.winner };
  if (score.kind === 'mate') return { kind: 'mate', side: score.winner, moves: score.moves };
  const pawns = score.value / 100;
  const size = Math.abs(pawns);
  if (size < EQUAL) return { kind: 'equal' };
  const side: Color = pawns > 0 ? 'white' : 'black';
  return {
    kind: 'ahead',
    side,
    by: size <= SLIGHTLY ? 'slightly' : size <= CLEARLY ? 'clearly' : 'winning',
  };
}

export type LineTag = 'best' | 'good' | 'weaker';

/** A score as pawns from the side to move, a forced mate far beyond any count of pawns. */
function forMover(score: Score, turn: Color): number {
  const sign = turn === 'white' ? 1 : -1;
  if (score.kind === 'cp') return (sign * score.value) / 100;
  // A forced mate, or a finished game: any mate for the mover is as good as another.
  if (!score.winner) return 0;
  return score.winner === turn ? 1000 : -1000;
}

/** The tag of the line at `index` (0: the engine's first line) against that first line. */
export function lineTag(index: number, first: Score, line: Score, turn: Color): LineTag {
  if (index === 0) return 'best';
  return forMover(first, turn) - forMover(line, turn) <= GOOD_GAP ? 'good' : 'weaker';
}
