import { describe, expect, it } from 'vitest';
import type { GameRecord } from '@/contract';
import { buildBehaviour, quantile, resignedAt, timeShares } from './behaviour';
import { FIXTURES, fixture } from './testing';

describe('quantile', () => {
  it('reads between neighbours', () => {
    expect(quantile([0, 10], 0.5)).toBe(5);
    expect(quantile([1, 2, 3, 4, 5], 0.25)).toBe(2);
    expect(quantile([7], 0.9)).toBe(7);
  });
});

describe('timeShares (real 10+0 game, ni5hu as Black)', () => {
  const { game } = fixture('lichess-LAGvRNey');
  const shares = timeShares(game, 'black');

  it('gives a share between 0 and 1 for every Black move with a clock', () => {
    const all = Object.values(shares).flat();
    expect(all.length).toBe(game.moves.filter((m) => m.color === 'black').length);
    expect(all.every((s) => s >= 0 && s <= 1)).toBe(true);
  });

  it('is empty for a game without clocks', () => {
    const noClock = {
      ...game,
      moves: game.moves.map((m) => ({ ...m, clockSeconds: null, spentSeconds: null })),
    };
    expect(timeShares(noClock, 'black')).toEqual({});
  });
});

describe('resignedAt', () => {
  const { game, analysis } = fixture('lichess-LAGvRNey');

  it('is null for a game that ended another way', () => {
    expect(resignedAt(game, analysis, 'black')).toBeNull(); // checkmate
  });

  it('is the loser win% in the last position when they resigned', () => {
    const resigned: GameRecord = { ...game, termination: 'resignation' };
    const at = resignedAt(resigned, analysis, 'black')!;
    expect(at).toBeGreaterThanOrEqual(0);
    expect(at).toBeLessThan(10);
    expect(resignedAt(resigned, analysis, 'white')).toBeNull(); // White won
  });
});

describe('buildBehaviour', () => {
  it('learns time habits from the real games and marks what is absent', () => {
    const games = FIXTURES.map((name) => {
      const { game, analysis } = fixture(name);
      return { game, analysis, color: game.white.name === 'ni5hu' ? 'white' : 'black' } as const;
    });
    const behaviour = buildBehaviour(games);
    const opening = behaviour.moveTime?.opening;
    expect(opening).toHaveLength(5);
    expect([...opening!].sort((a, b) => a - b)).toEqual(opening);
    expect(behaviour.resignBelow).toBeNull(); // none of the three ended in a resignation
    expect(behaviour.resignGames).toBe(0);
    expect(behaviour.draws).toBeNull();
  });
});
