/**
 * Plausible blunders (owner, 2026-11-28; docs/mirror-blunder-plan.md): a quick look at a move, as
 * a hurried player sees it. It plays out captures and recaptures only (CAPTURE_PLIES deep,
 * alpha-beta, most valuable victim first, the usual piece values) and checks whether the opponent
 * then has a mate in one. `quickDrop` is the material the move gives up as that look sees it; 0
 * means the move looks fine, and only a deeper search can show what is wrong with it.
 *
 * Captures (and pawns walking on to the last rank) are generated here over a plain 64-square board, not with chess.js's full move
 * generation, which made the prototype 10x slower. They are pseudo-legal: a capture that leaves
 * the king in check loses the king at the next ply, so the search never prefers it.
 */
import { Chess } from 'chess.js';

/** Plies of captures (4: an even number, so the look never ends on a capture left unanswered). */
export const CAPTURE_PLIES = 4;
/** `quickDrop` when the move allows a mate in one. */
export const QUICK_MATE = 100;

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 50 };
const KNIGHT = [-17, -15, -10, -6, 6, 10, 15, 17];
const KING = [-9, -8, -7, -1, 1, 7, 8, 9];
const DIAGONAL = [-9, -7, 7, 9];
const STRAIGHT = [-8, -1, 1, 8];

/** Square 0 = a8 ... 63 = h1, as the FEN lists them; upper case = White. */
type Board = (string | null)[];

function parse(fen: string): { board: Board; white: boolean } {
  const [placement = '', turn = 'w'] = fen.trim().split(/\s+/);
  const board: Board = [];
  for (const ch of placement) {
    if (ch === '/') continue;
    if (/\d/.test(ch)) for (let i = 0; i < Number(ch); i++) board.push(null);
    else board.push(ch);
  }
  return { board, white: turn === 'w' };
}

const isWhite = (piece: string) => piece === piece.toUpperCase();
const file = (sq: number) => sq % 8;

/** The step stays on the board and does not wrap round a side. */
function onBoard(from: number, to: number, maxFileShift: number): boolean {
  return to >= 0 && to < 64 && Math.abs(file(to) - file(from)) <= maxFileShift;
}

interface Capture {
  from: number;
  to: number;
  gain: number;
  promotes: boolean;
}

function captures(board: Board, white: boolean): Capture[] {
  const out: Capture[] = [];
  const add = (from: number, to: number, promotes = false) => {
    const victim = board[to];
    if (!victim || isWhite(victim) === white) return;
    const mover = board[from]!;
    out.push({
      from,
      to,
      promotes,
      gain: VALUE[victim.toLowerCase()]! * 10 - VALUE[mover.toLowerCase()]! + (promotes ? 80 : 0),
    });
  };
  for (let sq = 0; sq < 64; sq++) {
    const piece = board[sq];
    if (!piece || isWhite(piece) !== white) continue;
    const type = piece.toLowerCase();
    if (type === 'p') {
      const ahead = white ? -8 : 8;
      const last = (to: number) => (white ? to < 8 : to >= 56);
      for (const side of [-1, 1]) {
        const to = sq + ahead + side;
        if (onBoard(sq, to, 1)) add(sq, to, last(to));
      }
      // A pawn walking on to the last rank is played out with the captures, as a queen.
      const push = sq + ahead;
      if (last(push) && !board[push]) out.push({ from: sq, to: push, promotes: true, gain: 80 });
    } else if (type === 'n' || type === 'k') {
      for (const step of type === 'n' ? KNIGHT : KING) {
        const to = sq + step;
        if (onBoard(sq, to, 2)) add(sq, to);
      }
    } else {
      const rays =
        type === 'b' ? DIAGONAL : type === 'r' ? STRAIGHT : [...DIAGONAL, ...STRAIGHT];
      for (const step of rays) {
        for (let at = sq, to = sq + step; onBoard(at, to, 1); at = to, to += step) {
          if (board[to]) {
            add(sq, to);
            break;
          }
        }
      }
    }
  }
  return out.sort((a, b) => b.gain - a.gain);
}

/** Material of the side to move, a king counting nothing until it is taken. */
function balance(board: Board, white: boolean): number {
  let sum = 0;
  for (const piece of board) {
    if (!piece || piece.toLowerCase() === 'k') continue;
    sum += (isWhite(piece) === white ? 1 : -1) * VALUE[piece.toLowerCase()]!;
  }
  return sum;
}

function quiesce(board: Board, white: boolean, alpha: number, beta: number, plies: number): number {
  const stand = balance(board, white);
  let best = Math.max(alpha, stand);
  if (plies === 0 || best >= beta) return best;
  for (const c of captures(board, white)) {
    const victim = board[c.to] ?? null;
    if (victim?.toLowerCase() === 'k') return QUICK_MATE; // the last move left a king en prise
    const mover = board[c.from]!;
    board[c.to] = c.promotes ? (white ? 'Q' : 'q') : mover;
    board[c.from] = null;
    const score = -quiesce(board, !white, -beta, -best, plies - 1);
    board[c.from] = mover;
    board[c.to] = victim;
    if (score > best) best = score;
    if (best >= beta) break;
  }
  return best;
}

function look(fen: string): number {
  const { board, white } = parse(fen);
  return quiesce(board, white, -1000, 1000, CAPTURE_PLIES);
}

/**
 * Material the mover gives up by `uci` from `fen`, as captures-only play sees it (QUICK_MATE when
 * the opponent then mates in one); 0 when the move looks fine at a glance.
 */
export function quickDrop(fen: string, uci: string): number {
  const chess = new Chess(fen);
  const before = look(fen);
  chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  if (chess.isGameOver()) return 0;
  if (chess.moves().some((san) => san.endsWith('#'))) return QUICK_MATE;
  const after = -look(chess.fen());
  return Math.max(0, before - after);
}
