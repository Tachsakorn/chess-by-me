/**
 * Arrows on the board (the analysis board, 2026-11-26): the engine's best move in green
 * (`--q-great`) and, when turned on, the threat in red (`--q-blunder`). The review screen draws one
 * only on request: Show on a phone (Walnut + Forest, 2026-12-01), the best move and a ring. Study
 * draws the reply that punishes a wrong move in red, and the answer in green.
 *
 * Every arrow is drawn the same way, only its colour differs (owner, 2026-12-08): one shape, line
 * and head together, see-through as a whole, under the pieces, so a piece at either end (the one it
 * takes) keeps its own colours. The layer's see-through is in ReviewBoard.module.css.
 */
import type { DrawBrush, DrawShape } from '@lichess-org/chessground/draw';
import type { Key } from '@lichess-org/chessground/types';

export interface BoardArrow {
  /** The move in UCI: "g1f3", "e7e8q". */
  uci: string;
  /** `hint`: the review's Show, the best move's arrow and a ring on its square (2026-12-01). */
  kind: 'best' | 'threat' | 'hint';
}

const SQUARE = /^[a-h][1-8]$/;

/** The arrows as chessground shapes; a move that is not a pair of squares is left out. */
export function arrowShapes(arrows: readonly BoardArrow[]): DrawShape[] {
  const shapes: DrawShape[] = [];
  for (const arrow of arrows) {
    const orig = arrow.uci.slice(0, 2);
    const dest = arrow.uci.slice(2, 4);
    if (!SQUARE.test(orig) || !SQUARE.test(dest) || orig === dest) continue;
    const brush = arrow.kind === 'hint' ? 'best' : arrow.kind;
    shapes.push({ orig: orig as Key, dest: dest as Key, brush, below: true });
    if (arrow.kind === 'hint') shapes.push({ orig: dest as Key, brush, below: true });
  }
  return shapes;
}

/**
 * The two brushes, in the colours of the tokens read from the page (no colour is written here),
 * drawn the way chessground draws its own green arrows. Both colours are the same in light and
 * dark, as the wood board is: Great's green and Blunder's red.
 */
export function arrowBrushes(
  base: DrawBrush,
  tokenColour: (name: string) => string,
): Record<Exclude<BoardArrow['kind'], 'hint'>, DrawBrush> {
  return {
    best: { ...base, key: 'best', color: tokenColour('--q-great') },
    threat: { ...base, key: 'threat', color: tokenColour('--q-blunder') },
  };
}
