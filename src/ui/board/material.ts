/**
 * What each side has taken and who is ahead, read from the board of a FEN (UI v5 player strips,
 * docs/ui-v3-plan.md U2a). A display aid only: the analysis never reads it.
 */

/** A taken piece, by kind: always the opponent's. */
export type TakenPiece = 'p' | 'n' | 'b' | 'r' | 'q';

export interface SideMaterial {
  /** The opponent's pieces this side has taken, pawns first, then n, b, r, q. */
  taken: TakenPiece[];
  /** How many pawns this side is ahead (1 3 3 5 9); 0 when level or behind. */
  lead: number;
}

const KINDS: TakenPiece[] = ['p', 'n', 'b', 'r', 'q'];
const START: Record<TakenPiece, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 };
const VALUE: Record<TakenPiece, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };

function count(board: string, kind: TakenPiece, white: boolean): number {
  const letter = white ? kind.toUpperCase() : kind;
  let n = 0;
  for (const c of board) if (c === letter) n++;
  return n;
}

/** The pieces a side has lost: a piece above its starting number came from a pawn. */
function lost(board: string, white: boolean): { taken: TakenPiece[]; value: number } {
  const on = Object.fromEntries(KINDS.map((k) => [k, count(board, k, white)])) as Record<
    TakenPiece,
    number
  >;
  const promoted = KINDS.slice(1).reduce((sum, k) => sum + Math.max(0, on[k] - START[k]), 0);
  const missing = (k: TakenPiece) =>
    k === 'p' ? Math.max(0, START.p - on.p - promoted) : Math.max(0, START[k] - on[k]);
  return {
    taken: KINDS.flatMap((k) => Array<TakenPiece>(missing(k)).fill(k)),
    value: KINDS.reduce((sum, k) => sum + on[k] * VALUE[k], 0),
  };
}

export function material(fen: string): { white: SideMaterial; black: SideMaterial } {
  const board = fen.split(' ')[0] ?? '';
  const white = lost(board, true);
  const black = lost(board, false);
  const lead = white.value - black.value;
  return {
    // White's strip shows the black pieces White took, that is the ones Black lost.
    white: { taken: black.taken, lead: Math.max(0, lead) },
    black: { taken: white.taken, lead: Math.max(0, -lead) },
  };
}
