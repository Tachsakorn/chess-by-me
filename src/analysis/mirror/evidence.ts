/**
 * Plausible blunders (owner, 2026-11-28; docs/mirror-blunder-plan.md): the positions the picker is
 * held to. Only tests and scripts/mirror-evidence-record.script.ts import this.
 *
 * - `never`: a bad move from the owner's Mirror games of 2026-11-28. A quick look sees it give
 *   material away, so it is never played.
 * - `neverAsBlunder`: a move the owner disliked that the engine counts as a small inaccuracy
 *   (under the blunder line). It may still come as a normal move, as such moves do from people, but
 *   never as a blunder.
 * - `blunderChoosable`: a blunder that looks fine at a glance but loses deeper. It must stay possible.
 * - `normalChoosable`: a move that must stay possible as a normal move.
 */
export type EvidenceExpect = 'never' | 'neverAsBlunder' | 'blunderChoosable' | 'normalChoosable';

export interface EvidencePosition {
  label: string;
  fen: string;
  /** Plies played before the position. */
  ply: number;
  lastMove: string;
  ownLastMove: string;
  uci: string;
  expect: EvidenceExpect;
}

export const EVIDENCE: readonly EvidencePosition[] = [
  {
    label: 'G1 13...a3 (bot Black)',
    fen: 'r2q1rk1/1bpp1ppp/5n2/1p1NN1B1/p3P3/1P1P4/1PP3PP/R2Q1RK1 b - - 0 13',
    ply: 25,
    lastMove: 'f3e5',
    ownLastMove: 'c8b7',
    uci: 'a4a3',
    expect: 'neverAsBlunder',
  },
  {
    label: 'G2 7...b6 (bot Black)',
    fen: 'r1bq1rk1/pppp1pp1/2n2n1p/2b1p3/2B1P3/2NPBN2/PPP2PPP/R2Q1RK1 b - - 3 7',
    ply: 13,
    lastMove: 'c1e3',
    ownLastMove: 'e8g8',
    uci: 'b7b6',
    expect: 'neverAsBlunder',
  },
  {
    label: 'G2 8...Nxe4, the exchange (bot Black)',
    fen: 'r1bq1rk1/p1pp1pp1/1pn2n1p/2B1p3/2B1P3/2NP1N2/PPP2PPP/R2Q1RK1 b - - 0 8',
    ply: 15,
    lastMove: 'e3c5',
    ownLastMove: 'b7b6',
    uci: 'f6e4',
    expect: 'never',
  },
  {
    label: 'G4 3.Ng1, its own move back (bot White)',
    fen: 'rnbqkbnr/pp1p1ppp/2p5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3',
    ply: 4,
    lastMove: 'c7c6',
    ownLastMove: 'g1f3',
    uci: 'f3g1',
    expect: 'never',
  },
  {
    label: 'G4 8.Qxe5+ Nxe5, the queen for a pawn (bot White)',
    fen: 'r1bqk2r/pp1n1ppp/2pb1n2/4p3/4p3/6QN/PPPPBPPP/RNB1K2R w KQkq - 6 8',
    ply: 14,
    lastMove: 'f8d6',
    ownLastMove: 'f1e2',
    uci: 'g3e5',
    expect: 'never',
  },
  {
    label: 'G5 12.Nd4 Bxd1, the queen to a pin (bot White)',
    fen: 'r2q1rk1/p4pp1/2p2n1p/n1b1p3/B5b1/3P1N2/PPPN1PPP/R1BQK2R w KQ - 4 12',
    ply: 22,
    lastMove: 'c8g4',
    ownLastMove: 'b1d2',
    uci: 'f3d4',
    expect: 'never',
  },
  {
    label: 'G6 14.Bxh6 gxh6, a bishop for a pawn (bot White)',
    fen: '3r1rk1/ppp3p1/2p1pn1p/2b5/5B2/2N5/PPP2PPP/R4RK1 w - - 0 14',
    ply: 26,
    lastMove: 'a8d8',
    ownLastMove: 'd1d8',
    uci: 'f4h6',
    expect: 'never',
  },
  {
    label: "A friend's game, 14...d6 (allows Nxc7): stays possible",
    fen: 'r1bkr3/pppp2p1/2n2nqp/1N6/2P1P3/5PB1/PP2B1PP/R2Q1RK1 b - - 6 14',
    ply: 27,
    lastMove: 'c3b5',
    ownLastMove: 'h8e8',
    uci: 'd7d6',
    expect: 'normalChoosable',
  },
  {
    label: "Légal's trap, 5...Bxd1?? 6.Bxf7+ Ke7 7.Nd5#",
    fen: 'rn1qkbnr/ppp2p1p/3p2p1/4N3/2B1P1b1/2N5/PPPP1PPP/R1BQK2R b KQkq - 0 5',
    ply: 9,
    lastMove: 'f3e5',
    ownLastMove: 'g7g6',
    uci: 'g4d1',
    expect: 'blunderChoosable',
  },
  {
    label: "The owner's own quiet pawn move that loses deeper (...e5)",
    fen: 'r2q1rk1/1pp1b1pp/p2ppn2/8/3NP3/7P/PPPBQPP1/2KR3R b - - 0 15',
    ply: 29,
    lastMove: 'f3d4',
    ownLastMove: 'c6d4',
    uci: 'e6e5',
    expect: 'blunderChoosable',
  },
  {
    label: "The owner's own bad trade (Qxd6)",
    fen: 'r3k2r/1b3pbp/p1np1qp1/1p2p3/8/1B1QBN2/PPP2PPP/2KRR3 w kq - 0 16',
    ply: 30,
    lastMove: 'd8f6',
    ownLastMove: 'd5f6',
    uci: 'd3d6',
    expect: 'blunderChoosable',
  },
  {
    label: "The owner's own wrong retreat (Bb3)",
    fen: 'r1bqk1nr/4npbp/p1pp2p1/1p1Pp3/2B1P3/2N1BN2/PPPQ1PPP/2KR3R w kq - 0 10',
    ply: 18,
    lastMove: 'b7b5',
    ownLastMove: 'f1c4',
    uci: 'c4b3',
    expect: 'blunderChoosable',
  },
];
