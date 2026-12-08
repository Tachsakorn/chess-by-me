import { describe, expect, it } from 'vitest';
import { readTypedMove } from './typedMove';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
const AFTER_E4_D5 = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2';
const CASTLES = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
const PROMOTION = '8/4P3/8/8/8/8/8/k6K w - - 0 1';
/** A pawn on b2 and a bishop on e1 can both take the knight on c3. */
const PAWN_OR_BISHOP = '7k/8/8/8/8/2n5/1P6/4B2K w - - 0 1';
/** The knights on b1 and f3 can both go to d2. */
const TWO_KNIGHTS = '7k/8/8/8/8/5N2/8/1N5K w - - 0 1';

const uci = (fen: string, typed: string) => {
  const read = readTypedMove(fen, typed);
  return read.kind === 'move' ? read.uci : read.kind;
};

describe('readTypedMove', () => {
  it('reads a move in the usual notation (SAN)', () => {
    expect(uci(START, 'e4')).toBe('e2e4');
    expect(uci(START, 'Nf3')).toBe('g1f3');
    expect(uci(AFTER_E4, 'e5')).toBe('e7e5');
    expect(uci(AFTER_E4, 'Nf6')).toBe('g8f6');
    expect(uci(AFTER_E4_D5, 'exd5')).toBe('e4d5');
  });

  it('gives the move its SAN', () => {
    expect(readTypedMove(START, 'g1f3')).toEqual({ kind: 'move', uci: 'g1f3', san: 'Nf3' });
  });

  it('reads a move from square to square (UCI), with or without a dash', () => {
    expect(uci(START, 'g1f3')).toBe('g1f3');
    expect(uci(START, 'e2e4')).toBe('e2e4');
    expect(uci(START, 'g1-f3')).toBe('g1f3');
    expect(uci(START, 'G1F3')).toBe('g1f3');
    expect(uci(CASTLES, 'e1g1')).toBe('e1g1');
  });

  it('takes no notice of spaces around the move, check marks and comments', () => {
    expect(uci(START, '  e4  ')).toBe('e2e4');
    expect(uci(START, 'e4!?')).toBe('e2e4');
    expect(uci(START, 'Nf3+')).toBe('g1f3');
  });

  it('takes a capture with or without its x', () => {
    expect(uci(AFTER_E4_D5, 'ed5')).toBe('e4d5');
    expect(uci(PAWN_OR_BISHOP, 'bc3')).toBe('b2c3');
    expect(uci(PAWN_OR_BISHOP, 'Bc3')).toBe('e1c3');
  });

  it('reads castling with letter O, zero, or lower case', () => {
    expect(uci(CASTLES, 'O-O')).toBe('e1g1');
    expect(uci(CASTLES, 'O-O-O')).toBe('e1c1');
    expect(uci(CASTLES, '0-0')).toBe('e1g1');
    expect(uci(CASTLES, 'o-o-o')).toBe('e1c1');
    expect(uci(CASTLES, 'OO')).toBe('e1g1');
  });

  it('reads a promotion with or without its =', () => {
    expect(uci(PROMOTION, 'e8=Q')).toBe('e7e8q');
    expect(uci(PROMOTION, 'e8Q')).toBe('e7e8q');
    expect(uci(PROMOTION, 'e8=N')).toBe('e7e8n');
    expect(uci(PROMOTION, 'e7e8q')).toBe('e7e8q');
    expect(uci(PROMOTION, 'e7e8n')).toBe('e7e8n');
  });

  it('asks which piece when a promotion leaves it out', () => {
    expect(readTypedMove(PROMOTION, 'e8')).toEqual({
      kind: 'ambiguous',
      options: ['e8=Q', 'e8=R', 'e8=B', 'e8=N'],
    });
    expect(readTypedMove(PROMOTION, 'e7e8')).toEqual({
      kind: 'ambiguous',
      options: ['e8=Q', 'e8=R', 'e8=B', 'e8=N'],
    });
  });

  it('takes upper and lower case alike where only one move fits', () => {
    expect(uci(START, 'nf3')).toBe('g1f3');
    expect(uci(START, 'NF3')).toBe('g1f3');
    expect(uci(START, 'E4')).toBe('e2e4');
    expect(uci(PROMOTION, 'e8=q')).toBe('e7e8q');
    expect(uci(TWO_KNIGHTS, 'nbd2')).toBe('b1d2');
  });

  it('keeps to the case typed when two moves fit: b is the pawn, B the bishop', () => {
    expect(uci(PAWN_OR_BISHOP, 'bxc3')).toBe('b2c3');
    expect(uci(PAWN_OR_BISHOP, 'Bxc3')).toBe('e1c3');
    expect(readTypedMove(PAWN_OR_BISHOP, 'BXC3')).toEqual({
      kind: 'ambiguous',
      options: ['bxc3', 'Bxc3'],
    });
  });

  it('asks which piece when two of the same can go there', () => {
    expect(readTypedMove(TWO_KNIGHTS, 'Nd2')).toEqual({
      kind: 'ambiguous',
      options: ['Nbd2', 'Nfd2'],
    });
    expect(uci(TWO_KNIGHTS, 'Nbd2')).toBe('b1d2');
    expect(uci(TWO_KNIGHTS, 'Nfd2')).toBe('f3d2');
    expect(uci(TWO_KNIGHTS, 'N1d2')).toBe('b1d2');
    expect(uci(TWO_KNIGHTS, 'b1d2')).toBe('b1d2');
  });

  it('takes a move written out more fully than needed', () => {
    expect(uci(START, 'Ngf3')).toBe('g1f3');
    expect(uci(START, 'N1f3')).toBe('g1f3');
    expect(uci(START, 'Ng1f3')).toBe('g1f3');
  });

  it('tells a move that cannot be played here from what is not a move at all', () => {
    expect(uci(START, 'e5')).toBe('illegal');
    expect(uci(START, 'Ke2')).toBe('illegal');
    expect(uci(START, 'e2e5')).toBe('illegal');
    expect(uci(PROMOTION, 'O-O')).toBe('illegal');
    expect(uci(START, 'Rxe9')).toBe('unknown');
    expect(uci(START, 'hello')).toBe('unknown');
    expect(uci(START, 'e9')).toBe('unknown');
  });

  it('reads nothing typed as nothing', () => {
    expect(uci(START, '')).toBe('none');
    expect(uci(START, '   ')).toBe('none');
  });
});
