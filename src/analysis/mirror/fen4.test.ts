import { describe, expect, it } from 'vitest';
import { fen4 } from './fen4';

describe('fen4', () => {
  it('keeps placement, side, castling and en passant, drops the move counters', () => {
    expect(fen4('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')).toBe(
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -',
    );
  });

  it('gives the same key to the same position reached at a different move number', () => {
    const a = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
    const b = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 6 5';
    expect(fen4(a)).toBe(fen4(b));
  });
});
