import { describe, expect, it } from 'vitest';
import { lineTag, standing } from './suggestions';

const cp = (value: number) => ({ kind: 'cp' as const, value });

describe('standing (owner, 2026-12-01)', () => {
  it('is equal under 0.3 of a pawn either way', () => {
    expect(standing(cp(0))).toEqual({ kind: 'equal' });
    expect(standing(cp(29))).toEqual({ kind: 'equal' });
    expect(standing(cp(-29))).toEqual({ kind: 'equal' });
  });

  it('is slightly ahead from 0.3 to 1.0, clearly to 2.5, winning beyond', () => {
    expect(standing(cp(30))).toEqual({ kind: 'ahead', side: 'white', by: 'slightly' });
    expect(standing(cp(100))).toEqual({ kind: 'ahead', side: 'white', by: 'slightly' });
    expect(standing(cp(101))).toEqual({ kind: 'ahead', side: 'white', by: 'clearly' });
    expect(standing(cp(-250))).toEqual({ kind: 'ahead', side: 'black', by: 'clearly' });
    expect(standing(cp(-251))).toEqual({ kind: 'ahead', side: 'black', by: 'winning' });
  });

  it('names a forced mate and a finished game', () => {
    expect(standing({ kind: 'mate', moves: 3, winner: 'black' })).toEqual({
      kind: 'mate',
      side: 'black',
      moves: 3,
    });
    expect(standing({ kind: 'over', winner: null })).toEqual({ kind: 'over', winner: null });
  });
});

describe('lineTag (owner, 2026-12-01)', () => {
  it('calls the first line the best move', () => {
    expect(lineTag(0, cp(30), cp(30), 'white')).toBe('best');
  });

  it('is good within half a pawn of the first line, weaker beyond, for the side to move', () => {
    expect(lineTag(1, cp(30), cp(-20), 'white')).toBe('good');
    expect(lineTag(1, cp(30), cp(-21), 'white')).toBe('weaker');
    // Black to move: a lower score is better for Black.
    expect(lineTag(1, cp(-80), cp(-30), 'black')).toBe('good');
    expect(lineTag(2, cp(-80), cp(0), 'black')).toBe('weaker');
  });

  it('puts a forced mate for the mover above any count of pawns', () => {
    const mate = { kind: 'mate' as const, moves: 2, winner: 'white' as const };
    expect(lineTag(1, mate, cp(900), 'white')).toBe('weaker');
    expect(lineTag(1, mate, { ...mate, moves: 3 }, 'white')).toBe('good');
  });
});
