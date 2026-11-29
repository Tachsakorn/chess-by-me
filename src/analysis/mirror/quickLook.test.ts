import { describe, expect, it } from 'vitest';
import { QUICK_MATE, quickDrop } from './quickLook';

// 1.e4 e5 2.Nf3 Nc6 3.Bc4 h6 4.d3: Bxh6 gxh6 is the owner's G6 kind (a bishop for a pawn).
const BISHOP = 'r1bqkbnr/pppp1pp1/2n4p/4p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 4';

describe('the quick look of a move (plausible blunders)', () => {
  it('sees a piece given for a pawn', () => {
    expect(quickDrop(BISHOP, 'c1h6')).toBe(2);
  });

  it('sees the queen given for a defended pawn', () => {
    // 1.e4 e5 2.Qh5 Nc6: 3.Qxe5+?? Nxe5.
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq - 2 3';
    expect(quickDrop(fen, 'h5e5')).toBe(8);
  });

  it('sees a mate in one allowed', () => {
    // 1.f3 e5 2.g4?? Qh4#.
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2';
    expect(quickDrop(fen, 'g2g4')).toBe(QUICK_MATE);
  });

  it('sees a piece left hanging', () => {
    // The knight on e4 is attacked by the d5 pawn: a move elsewhere leaves it.
    const fen = 'rnbqkb1r/ppp1pppp/8/3p4/4N3/8/PPPPPPPP/R1BQKBNR w KQkq - 0 3';
    expect(quickDrop(fen, 'h2h3')).toBe(3);
    expect(quickDrop(fen, 'e4g3')).toBe(0);
  });

  it('finds nothing wrong with quiet moves, castling or an even trade', () => {
    expect(quickDrop(BISHOP, 'e1g1')).toBe(0);
    // 1.e4 d5 2.exd5: Qxd5 takes back a pawn for a pawn.
    const trade = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    expect(quickDrop(trade, 'e4d5')).toBe(0);
    // A free piece taken is no drop.
    const free = 'rnbqkb1r/pppppppp/8/8/4n3/2N5/PPPPPPPP/R1BQKBNR w KQkq - 0 3';
    expect(quickDrop(free, 'c3e4')).toBe(0);
  });

  it('does not see a fork: that is a hard-to-see blunder, on purpose', () => {
    // After 2.h3, ...Nxc2+ forks king and rook, but Qxc2 answers the capture itself.
    const fen = 'r1bqkbnr/pppppppp/8/8/1n6/8/PPPPPPPP/RNBQKBNR w KQkq - 0 2';
    expect(quickDrop(fen, 'h2h3')).toBe(0);
  });

  it('sees a promotion thrown away', () => {
    // a8=N instead of a8=Q: the queen it could have had.
    const fen = '8/P7/8/1P6/7k/2P4P/6K1/4R3 w - - 1 53';
    expect(quickDrop(fen, 'a7a8n')).toBe(6);
    expect(quickDrop(fen, 'a7a8q')).toBe(0);
  });

  it('is quick: well under 5 ms a move', () => {
    const moves = ['c1h6', 'e1g1', 'f3e5', 'c4f7', 'b1c3', 'h2h3', 'd1e2', 'a2a4'];
    const started = performance.now();
    for (let i = 0; i < 25; i++) for (const uci of moves) quickDrop(BISHOP, uci);
    expect((performance.now() - started) / (25 * moves.length)).toBeLessThan(5);
  });
});
