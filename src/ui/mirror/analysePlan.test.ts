import { describe, expect, it } from 'vitest';
import type { GameRecord } from '@/contract';
import {
  batchButtons,
  defaultRate,
  estimateSeconds,
  friendlyDuration,
  isPhoneOrTablet,
  pickGames,
  positionsOf,
  outcomeOf,
  timeLeftSeconds,
} from './analysePlan';

const game = (id: string, seconds: number | null, moves = 40): GameRecord =>
  ({
    id,
    source: 'lichess',
    timeControl:
      seconds === null
        ? null
        : { raw: `${seconds}+0`, initialSeconds: seconds, incrementSeconds: 0, timeClass: 'blitz' },
    moves: new Array(moves).fill({}),
  }) as unknown as GameRecord;

describe('which games a batch analyses (newest first, the main kind of game first)', () => {
  const games = [
    game('b1', 180),
    game('r1', 600),
    game('b2', 180),
    game('done', 180),
    game('r2', 600),
    game('b3', 180),
  ];
  it('skips analysed games and takes the most played time control first, newest first', () => {
    expect(pickGames(games, new Set(['done']), 10).map((g) => g.id)).toEqual([
      'b1',
      'b2',
      'b3',
      'r1',
      'r2',
    ]);
  });
  it('takes no more than asked', () => {
    expect(pickGames(games, new Set(), 2).map((g) => g.id)).toEqual(['b1', 'b2']);
  });
});

describe('the three buttons (owner Q1: the first size over what is left analyses what is left)', () => {
  it('all sizes when enough games are left', () => {
    expect(batchButtons(250)).toEqual([
      { size: 15, count: 15, left: false, enabled: true },
      { size: 30, count: 30, left: false, enabled: true },
      { size: 100, count: 100, left: false, enabled: true },
      { size: 200, count: 200, left: false, enabled: true },
    ]);
  });
  it('the first size over what is left becomes "N left"; larger ones are disabled', () => {
    expect(batchButtons(40)).toEqual([
      { size: 15, count: 15, left: false, enabled: true },
      { size: 30, count: 30, left: false, enabled: true },
      { size: 100, count: 40, left: true, enabled: true },
      { size: 200, count: 200, left: false, enabled: false },
    ]);
    expect(batchButtons(12)).toEqual([
      { size: 15, count: 12, left: true, enabled: true },
      { size: 30, count: 30, left: false, enabled: false },
      { size: 100, count: 100, left: false, enabled: false },
      { size: 200, count: 200, left: false, enabled: false },
    ]);
    // 150 left: 200 becomes "150 left".
    expect(batchButtons(150).at(-1)).toEqual({ size: 200, count: 150, left: true, enabled: true });
  });
  it('exactly as many left as a size: that size as it is', () => {
    expect(batchButtons(30).map((b) => [b.count, b.left, b.enabled])).toEqual([
      [15, false, true],
      [30, false, true],
      [100, false, false],
      [200, false, false],
    ]);
  });
  it('nothing left: every button disabled', () => {
    expect(batchButtons(0).every((b) => !b.enabled)).toBe(true);
  });
});

describe('the estimate', () => {
  it('counts every position of the chosen games', () => {
    expect(positionsOf([game('a', 180, 85), game('b', 180, 40)])).toBe(86 + 41);
  });
  it('defaults by device (docs/perf-analysis.md; owner Q3: phones 0.8 s per position)', () => {
    expect(defaultRate(8, false, 18)).toBe(0.14);
    expect(defaultRate(4, false, 18)).toBe(0.26);
    expect(defaultRate(4, true, 18)).toBe(0.8);
    expect(defaultRate(8, true, 18)).toBe(0.8);
    // Fewer engines: slower in proportion.
    expect(defaultRate(2, false, 18)).toBeCloseTo(0.52);
  });
  it('scales by depth as measured (BENCHMARKS run 7); 14 and 16 never shorter than 18', () => {
    expect(defaultRate(4, false, 20)).toBeCloseTo(0.26 * 2.2);
    expect(defaultRate(4, false, 22)).toBeCloseTo(0.26 * 4.6);
    expect(defaultRate(4, false, 16)).toBe(0.26);
  });
  it('is positions times seconds per position', () => {
    expect(estimateSeconds(86 * 15, 0.14)).toBeCloseTo(180.6);
  });
});

describe('friendly durations, always approximate', () => {
  it('rounds to a minute under 10 min, to 5 min under an hour, to 10 min above', () => {
    expect(friendlyDuration(20)).toEqual({ hours: 0, minutes: 1 });
    expect(friendlyDuration(181)).toEqual({ hours: 0, minutes: 3 });
    expect(friendlyDuration(17 * 60 + 40)).toEqual({ hours: 0, minutes: 20 });
    expect(friendlyDuration(70 * 60 + 100)).toEqual({ hours: 1, minutes: 10 });
    expect(friendlyDuration(59 * 60)).toEqual({ hours: 1, minutes: 0 });
  });
});

describe('time left during a batch', () => {
  it('uses the rate measured in this batch once a game is done, else the estimate', () => {
    expect(timeLeftSeconds(1000, null, 0.3)).toBe(300);
    expect(timeLeftSeconds(1000, 0.1, 0.3)).toBe(100);
  });
});

describe('phone or tablet', () => {
  it('trusts userAgentData.mobile when there is one', () => {
    expect(isPhoneOrTablet({ mobile: true, touch: false, finePointer: true })).toBe(true);
    expect(isPhoneOrTablet({ mobile: false, touch: true, finePointer: true })).toBe(false);
  });
  it('otherwise a touch screen with no fine pointer (an iPad says it is a Mac)', () => {
    expect(isPhoneOrTablet({ touch: true, finePointer: false })).toBe(true);
    expect(isPhoneOrTablet({ touch: true, finePointer: true })).toBe(false);
    expect(isPhoneOrTablet({ touch: false, finePointer: true })).toBe(false);
  });
});

// What the Mirror becomes after a batch (owner, 2026-11-28): analysed now + min(N, games left),
// on the profile's own tiers.
describe('the Mirror after a batch', () => {
  it('reads the tiers at their edges', () => {
    expect(outcomeOf(0, 9, 100).tier).toBe('rough');
    expect(outcomeOf(0, 10, 100).tier).toBe('overall');
    expect(outcomeOf(20, 9, 100).tier).toBe('overall');
    expect(outcomeOf(20, 10, 100).tier).toBe('phase');
    expect(outcomeOf(70, 29, 100).tier).toBe('phase');
    expect(outcomeOf(70, 30, 100).tier).toBe('phase-clock');
  });

  it('counts only the games that are left when N is larger', () => {
    const outcome = outcomeOf(3, 100, 4);
    expect(outcome.resulting).toBe(7);
    expect(outcome.tier).toBe('rough');
    expect(outcome.changes).toBe(false);
    // Nothing left that would reach the next step.
    expect(outcome.next).toBeNull();
  });

  it('says which button gets to the next step when the tapped one does not', () => {
    // 2 analysed and only 7 games left: even all of them stay rough.
    expect(outcomeOf(2, 7, 7)).toMatchObject({ resulting: 9, tier: 'rough', changes: false });
    // 12 analysed (overall), 15 tapped -> 27, still overall; 30 gets to "phase".
    expect(outcomeOf(12, 15, 200)).toMatchObject({
      resulting: 27,
      tier: 'overall',
      changes: false,
      next: 30,
    });
    // 2 analysed, 15 tapped: rough -> overall.
    expect(outcomeOf(2, 15, 200)).toMatchObject({ resulting: 17, tier: 'overall', changes: true });
  });

  it('already past the top step: nothing more to reach', () => {
    const outcome = outcomeOf(150, 30, 50);
    expect(outcome).toMatchObject({ resulting: 180, tier: 'phase-clock', changes: false });
    expect(outcome.next).toBeNull();
  });
});
