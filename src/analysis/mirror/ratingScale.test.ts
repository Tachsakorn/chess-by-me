import { describe, expect, it } from 'vitest';
import { lichessEquivalent, priorRating, speedOf } from './ratingScale';

describe('a Chess.com rating on the Lichess scale (Wallez 2026, read backward)', () => {
  it('gives back the table rows exactly', () => {
    expect(lichessEquivalent(1095, 'blitz')).toBe(1500);
    expect(lichessEquivalent(2771, 'blitz')).toBe(2600);
    expect(lichessEquivalent(2729, 'bullet')).toBe(2800);
    expect(lichessEquivalent(984, 'rapid')).toBe(1400);
  });

  it('goes straight between rows', () => {
    // blitz 1500 -> 1095, 1550 -> 1168
    expect(lichessEquivalent(1131.5, 'blitz')).toBeCloseTo(1525, 0);
  });

  it('carries on past the top of the table along its last stretch (est.)', () => {
    const top = lichessEquivalent(2771, 'blitz');
    const hikaru = lichessEquivalent(3460, 'blitz');
    expect(hikaru).toBeGreaterThan(top + 400);
    expect(hikaru).toBeLessThan(3500);
    expect(lichessEquivalent(3394, 'bullet')).toBeGreaterThan(3200);
  });

  it('never goes down as the Chess.com rating goes up, and stays positive at the bottom', () => {
    for (const speed of ['bullet', 'blitz', 'rapid'] as const) {
      let last = -Infinity;
      for (let r = 0; r <= 3600; r += 25) {
        const l = lichessEquivalent(r, speed);
        expect(l).toBeGreaterThanOrEqual(last);
        expect(l).toBeGreaterThan(0);
        last = l;
      }
    }
  });
});

describe('the rating the prior is read with', () => {
  it('converts Chess.com ratings with the speed of the games, and leaves Lichess alone', () => {
    expect(priorRating('chesscom', 1095, 'blitz')).toBe(1500);
    expect(priorRating('lichess', 1095, 'blitz')).toBe(1095);
    expect(priorRating('chesscom', null, 'blitz')).toBeNull();
  });

  it('maps every kind of game to a speed of the table', () => {
    expect(speedOf('ultraBullet')).toBe('bullet');
    expect(speedOf('classical')).toBe('rapid');
    expect(speedOf('correspondence')).toBe('rapid');
    expect(speedOf(null)).toBe('blitz');
  });
});
