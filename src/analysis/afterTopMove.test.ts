import { describe, expect, it } from 'vitest';
import type { PositionEval } from '@/contract';
import { afterTopMove } from './afterTopMove';
import { expectedPoints } from './classify/expectedPoints';

const before: PositionEval = {
  ply: 15,
  fen: 'before',
  score: { kind: 'cp', value: 120 },
  whiteExpected: 0.6,
  depth: 18,
  lines: [
    {
      rank: 1,
      score: { kind: 'cp', value: 120 },
      uci: ['g8h6', 'c1h6', 'g7h6'],
      san: ['Nh6', 'Bxh6', 'gxh6'],
    },
    { rank: 2, score: { kind: 'cp', value: 200 }, uci: ['d7d5'], san: ['d5'] },
  ],
  source: 'engine',
};

describe('afterTopMove', () => {
  it('is the position after the top move, from the line already found: no search', () => {
    expect(afterTopMove(before, 'after', 16)).toEqual({
      ply: 16,
      fen: 'after',
      score: { kind: 'cp', value: 120 },
      whiteExpected: expectedPoints({ kind: 'cp', value: 120 }),
      depth: 17,
      lines: [
        {
          rank: 1,
          score: { kind: 'cp', value: 120 },
          uci: ['c1h6', 'g7h6'],
          san: ['Bxh6', 'gxh6'],
        },
      ],
      source: 'engine',
    });
  });

  it('has no reply when the line was one move long', () => {
    const short = { ...before, lines: [{ ...before.lines[0]!, uci: ['g8h6'], san: ['Nh6'] }] };
    expect(afterTopMove(short, 'after', 16)?.lines).toEqual([]);
  });

  it('knows nothing of a position with no line (the game is over there)', () => {
    expect(afterTopMove({ ...before, lines: [] }, 'after', 16)).toBeNull();
  });
});
