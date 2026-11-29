/**
 * "Giving a piece away" (owner, 2026-11-27, F3): how much material the side to move ends up down
 * along the engine's expected line of a move. The usual piece values (pawn 1, knight and bishop 3,
 * rook 5, queen 9); the balance is read after each of the line's first PLIES moves, and the drop is
 * the worst one seen after an opponent's move, so a recapture the line plays a ply later counts.
 * Source and the (est.) numbers: docs/sources/mirror.md.
 */
import { Chess, type Color as ChessColor } from 'chess.js';

/** A drop of this much or more is giving material away (est.: a minor piece is 3). */
export const FREE_MATERIAL = 2;
/** How far along the line to look (est.): the move, the reply, a recapture, and one more pair. */
export const PLIES = 5;

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

function balance(chess: Chess, side: ChessColor): number {
  let sum = 0;
  for (const row of chess.board()) {
    for (const square of row) {
      if (square) sum += (square.color === side ? 1 : -1) * VALUE[square.type]!;
    }
  }
  return sum;
}

/**
 * Material the side to move in `fen` is down after `pv`, at the worst point where the opponent
 * has just moved (0 when nothing is lost). After the opponent's last move of the first PLIES,
 * before the side to move could take back, only counts when the line goes no further.
 */
export function materialDrop(fen: string, pv: readonly string[]): number {
  const chess = new Chess(fen);
  const side = chess.turn();
  const start = balance(chess, side);
  const after: number[] = [];
  for (const uci of pv.slice(0, PLIES)) {
    try {
      chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    } catch {
      break;
    }
    after.push(balance(chess, side));
  }
  // The balance after each opponent move whose answer the line also shows, or the last one.
  let worst = 0;
  for (let i = 1; i < after.length; i += 2) {
    const answered = i + 1 < after.length ? Math.max(after[i]!, after[i + 1]!) : after[i]!;
    worst = Math.max(worst, start - answered);
  }
  return worst;
}
