import { describe, expect, it } from 'vitest';
import { studyPhase } from './phase';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
// Every piece still on the board, some pawns moved: a middlegame by material.
const FULL = 'r1bq1rk1/pp2bppp/2n1pn2/3p4/3P4/2NBPN2/PP3PPP/R1BQ1RK1 w - - 0 10';
// White rook and bishop against a rook: 5 + 3 + 5 = 13, the endgame line.
const ROOK_BISHOP_V_ROOK = '6k1/5ppp/8/8/8/8/r4PPP/3RB1K1 w - - 0 40';
// Queens and both rooks each: 2 x (9 + 5 + 5) = 38, far above the endgame line.
const QUEENS_ROOKS = 'r2qr1k1/ppp2ppp/8/8/8/8/PPP2PPP/R2QR1K1 w - - 0 7';

describe('studyPhase', () => {
  it('the start position is the opening', () => {
    expect(studyPhase(START, 1, 0)).toBe('opening');
  });

  it('a move past the book with full material is the middlegame', () => {
    expect(studyPhase(FULL, 30, 8)).toBe('middlegame');
  });

  it('a move still in the book is the opening, past ply 20', () => {
    expect(studyPhase(FULL, 24, 26)).toBe('opening');
  });

  it('13 points of pieces is the endgame, whatever the move', () => {
    expect(studyPhase(ROOK_BISHOP_V_ROOK, 79, 0)).toBe('endgame');
    expect(studyPhase(ROOK_BISHOP_V_ROOK, 12, 20)).toBe('endgame');
  });

  it('material decides only the endgame: heavy pieces early are still the opening', () => {
    expect(studyPhase(QUEENS_ROOKS, 12, 4)).toBe('opening');
  });
});
