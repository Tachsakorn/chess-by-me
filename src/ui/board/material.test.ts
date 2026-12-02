import { describe, expect, it } from 'vitest';
import { material } from './material';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('material', () => {
  it('has nothing taken and no lead at the start', () => {
    expect(material(START)).toEqual({
      white: { taken: [], lead: 0 },
      black: { taken: [], lead: 0 },
    });
  });

  it("lists what each side has taken, the opponent's pieces, pawns first", () => {
    // White is missing a knight; Black is missing a pawn and a bishop.
    const fen = 'rn1qkbnr/pp1ppppp/8/8/8/8/PPPPPPPP/R1BQKBNR w KQkq - 0 5';
    const { white, black } = material(fen);
    expect(white.taken).toEqual(['p', 'b']);
    expect(black.taken).toEqual(['n']);
  });

  it('gives the lead to the side ahead only, in pawns (1 3 3 5 9)', () => {
    // White took a rook (5), Black a knight (3): White +2.
    const fen = '1nbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/R1BQKBNR w KQk - 0 5';
    const { white, black } = material(fen);
    expect(white.lead).toBe(2);
    expect(black.lead).toBe(0);
  });

  it('counts a promoted piece as a pawn that left, not as a pawn taken', () => {
    // White has two queens and seven pawns: the eighth pawn became the second queen.
    const fen = 'rnb1kbnr/pppppppp/8/8/8/8/PPPPPPP1/RNBQKBNQ w Qkq - 0 30';
    const { white, black } = material(fen);
    // Black's queen and White's rook are gone; no white pawn was taken.
    expect(white.taken).toEqual(['q']);
    expect(black.taken).toEqual(['r']);
    // White: 7 + 3+3 + 3+3 + 5 + 9+9 = 42; Black: 8 + 6 + 6 + 10 = 30.
    expect(white.lead).toBe(12);
  });

  it('reads only the board part of the FEN', () => {
    expect(material('8/8/8/4k3/8/8/8/4K2R').white.lead).toBe(5);
  });
});
