import { Chess, type Move } from 'chess.js';

/**
 * A move typed on the Study puzzle screen (R3, solving a puzzle by keyboard, owner 2026-12-08):
 * in the usual notation (SAN: Nf3, exd5, O-O, e8=Q) or from square to square (UCI: g1f3, e7e8q).
 * Lenient where it can be: spaces, check marks and comments (+ # ! ?) are left out, a capture
 * needs no x, a promotion no =, castling may be written with zeros, and a move written out more
 * fully than needed (Ng1f3) is taken. Upper and lower case count only when they decide between
 * two moves: what was typed is tried exactly first (b is a pawn, B a bishop), then in any case,
 * and a move is taken only when one fits.
 */
export type TypedMove =
  /** One legal move fits: play it. */
  | { kind: 'move'; uci: string; san: string }
  /** Nothing typed. */
  | { kind: 'none' }
  /** Written as a move, but no legal move here fits it. */
  | { kind: 'illegal' }
  /** Not written as a move at all. */
  | { kind: 'unknown' }
  /** More than one legal move fits: their SAN, to choose from. */
  | { kind: 'ambiguous'; options: string[] };

const CASTLING = /^[0o]-?[0o](-?[0o])?$/i;
const SQUARES = /^([a-h][1-8])[-x:]?([a-h][1-8])=?([qrbn])?$/i;
/** What is left of a move in SAN once its x, =, : and - are taken out. */
const SHORT_SAN = /^[kqrbnp]?[a-h]?[1-8]?[a-h][1-8][qrbn]?$/i;
const PROMOTIONS = 'qrbn';

export function readTypedMove(fen: string, typed: string): TypedMove {
  const text = typed.replace(/\s+/g, '').replace(/[+#!?]+$/, '');
  if (text === '') return { kind: 'none' };
  const legal = new Chess(fen).moves({ verbose: true });

  if (CASTLING.test(text)) {
    const long = text.replace(/-/g, '').length === 3;
    return pick(legal.filter((move) => move.isKingsideCastle() === !long && castles(move)));
  }

  const squares = SQUARES.exec(text);
  if (squares) {
    const [, from, to, promotion] = squares.map((part) => part?.toLowerCase());
    return pick(
      legal.filter(
        (move) =>
          move.from === from &&
          move.to === to &&
          (promotion === undefined || move.promotion === promotion),
      ),
    );
  }

  const short = text.replace(/[x:=-]/gi, '');
  if (!SHORT_SAN.test(short)) return { kind: 'unknown' };
  const exact = legal.filter((move) => forms(move).includes(short));
  if (exact.length > 0) return pick(exact);
  const lower = short.toLowerCase();
  return pick(legal.filter((move) => forms(move).some((form) => form.toLowerCase() === lower)));
}

const castles = (move: Move) => move.isKingsideCastle() || move.isQueensideCastle();

/** The ways a move may be written once its x and = are left out. */
function forms(move: Move): string[] {
  if (castles(move)) return [];
  const promotion = move.promotion?.toUpperCase() ?? '';
  if (move.piece === 'p') {
    const to = move.isCapture() ? `${move.from[0]}${move.to}` : move.to;
    // A promotion without its piece fits all four, to be asked which.
    return promotion ? [`${to}${promotion}`, to] : [to];
  }
  const piece = move.piece.toUpperCase();
  return [
    `${piece}${move.to}`,
    `${piece}${move.from[0]}${move.to}`,
    `${piece}${move.from[1]}${move.to}`,
    `${piece}${move.from}${move.to}`,
  ];
}

/** The one move that fits, or the moves to choose from: by the square they leave, then Q R B N. */
function pick(moves: Move[]): TypedMove {
  if (moves.length === 0) return { kind: 'illegal' };
  if (moves.length === 1) {
    const [move] = moves;
    return { kind: 'move', uci: uciOf(move!), san: move!.san };
  }
  const sorted = [...moves].sort(
    (a, b) =>
      a.from.localeCompare(b.from) ||
      PROMOTIONS.indexOf(a.promotion ?? '') - PROMOTIONS.indexOf(b.promotion ?? ''),
  );
  return { kind: 'ambiguous', options: sorted.map((move) => move.san.replace(/[+#]$/, '')) };
}

const uciOf = (move: Move) => `${move.from}${move.to}${move.promotion ?? ''}`;
