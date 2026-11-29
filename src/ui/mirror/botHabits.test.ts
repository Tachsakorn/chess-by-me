import { describe, expect, it } from 'vitest';
import { acceptsDraw, resignsAt, shareAt, thinkMs } from './botHabits';

describe('the share of the clock the bot spends', () => {
  const quantiles = [0.01, 0.02, 0.04, 0.08, 0.16]; // at 10%, 25%, 50%, 75%, 90%

  it('follows the user quantiles, straight between them', () => {
    expect(shareAt(quantiles, 0.5)).toBeCloseTo(0.04);
    expect(shareAt(quantiles, 0.375)).toBeCloseTo(0.03);
    // Outside the kept quantiles it stays at the ends.
    expect(shareAt(quantiles, 0)).toBeCloseTo(0.01);
    expect(shareAt(quantiles, 1)).toBeCloseTo(0.16);
  });
});

describe('think time', () => {
  const habit = { middlegame: [0.01, 0.02, 0.04, 0.08, 0.16] };

  it('is the drawn share of the clock left', () => {
    expect(
      thinkMs({ moveTime: habit, phase: 'middlegame', clockMs: 100_000, random: () => 0.5 }),
    ).toBe(4000);
  });

  it('falls back to a fixed share without a habit for the phase', () => {
    expect(thinkMs({ moveTime: null, phase: 'opening', clockMs: 180_000, random: () => 0.5 })).toBe(
      4500,
    );
  });

  it('never instant, never a quarter of the clock or more than 30 s', () => {
    expect(thinkMs({ moveTime: habit, phase: 'middlegame', clockMs: 1000, random: () => 0 })).toBe(
      250,
    );
    expect(
      thinkMs({ moveTime: habit, phase: 'middlegame', clockMs: 900_000, random: () => 1 }),
    ).toBe(30_000);
  });
});

describe('resigning and draws', () => {
  it('resigns below the user habit, or below 2% without one', () => {
    expect(resignsAt(10, { resignBelow: 12 })).toBe(true);
    expect(resignsAt(13, { resignBelow: 12 })).toBe(false);
    expect(resignsAt(3, { resignBelow: null })).toBe(false);
    expect(resignsAt(1.5, { resignBelow: null })).toBe(true);
  });

  it('accepts a draw when the position is about equal or worse for it', () => {
    expect(acceptsDraw(50)).toBe(true);
    expect(acceptsDraw(30)).toBe(true);
    expect(acceptsDraw(60)).toBe(false);
  });
});
