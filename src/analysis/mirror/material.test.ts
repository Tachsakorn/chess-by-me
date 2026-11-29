import { describe, expect, it } from 'vitest';
import { FREE_MATERIAL, materialDrop } from './material';

// The owner's game (2026-11-27, Hikaru's mirror as White): 1.c4 Nf6 2.Nc3 g6 3.h3 Bg7 4.d4 O-O.
const HIKARU = 'rnbq1rk1/ppppppbp/5np1/8/2PP4/2N4P/PP2PPP1/R1BQKBNR w KQ - 1 5';

describe('material given away along the engine line (F3)', () => {
  it('sees 5.Ne4?? Nxe4 as a free knight', () => {
    expect(materialDrop(HIKARU, ['c3e4', 'f6e4'])).toBe(3);
    expect(materialDrop(HIKARU, ['c3e4', 'f6e4', 'e2e3'])).toBeGreaterThanOrEqual(FREE_MATERIAL);
  });

  it('counts a trade as nothing given away', () => {
    // 1.e4 d5 2.exd5 Qxd5: a pawn each.
    const start = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    expect(materialDrop(start, ['e4d5', 'd8d5'])).toBe(0);
  });

  it('counts only the bot side losing, at its worst point of the line it plays out', () => {
    // A normal developing move.
    expect(materialDrop(HIKARU, ['e2e4', 'd7d6', 'g1f3'])).toBe(0);
    // Winning material is not a drop.
    const free = 'rnbqkb1r/pppppppp/8/8/4n3/2N5/PPPPPPPP/R1BQKBNR w KQkq - 0 3';
    expect(materialDrop(free, ['c3e4'])).toBe(0);
  });

  it('stops at an illegal move or the end of the line', () => {
    expect(materialDrop(HIKARU, [])).toBe(0);
    expect(materialDrop(HIKARU, ['c3e4', 'a1a8'])).toBe(0);
  });
});
