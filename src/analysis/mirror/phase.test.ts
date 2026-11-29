import { describe, expect, it } from 'vitest';
import { nonPawnMaterial, phaseOf } from './phase';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('nonPawnMaterial', () => {
  it('counts both sides, N/B 3, R 5, Q 9, no pawns or kings', () => {
    expect(nonPawnMaterial(START)).toBe(2 * (3 + 3 + 3 + 3 + 5 + 5 + 9));
    expect(nonPawnMaterial('8/5k2/8/8/8/8/2K5/8 w - - 0 50')).toBe(0);
  });
});

describe('phaseOf', () => {
  it('is the opening for the first 20 plies while material is not an endgame', () => {
    expect(phaseOf(START, 0)).toBe('opening');
    expect(phaseOf(START, 19)).toBe('opening');
  });

  it('is the middlegame after ply 20 with most pieces on', () => {
    expect(phaseOf(START, 20)).toBe('middlegame');
  });

  it('is the endgame once non-pawn material is 13 or less, whatever the ply', () => {
    // Rook and knight each: 16. Two rooks and a bishop: 13.
    expect(phaseOf('4k3/8/8/8/8/8/8/R2RK1B1 w - - 0 40', 60)).toBe('endgame');
    expect(phaseOf('4k1n1/7r/8/8/8/8/8/R3K1N1 w - - 0 40', 60)).toBe('middlegame');
    expect(phaseOf('4k3/8/8/8/8/8/8/4K3 w - - 0 5', 8)).toBe('endgame');
  });
});
