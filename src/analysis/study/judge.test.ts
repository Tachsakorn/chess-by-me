import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { GameAnalysis, MoveCategory, MoveReview } from '@/contract';
import { judgeAttempt } from './judge';

const review = (category: MoveCategory, uci = 'e2e4', best = 'e2e4'): MoveReview => ({
  ply: 1,
  category,
  pointLoss: 0,
  accuracy: 100,
  playedIsBest: uci === best,
  best: { uci: best, san: 'e4' },
  tags: [],
});

describe('judgeAttempt', () => {
  it('best is correct', () => {
    expect(judgeAttempt(review('best'), review('best'))).toBe('correct');
  });

  it('brilliant, great and excellent are correct', () => {
    expect(judgeAttempt(review('brilliant'), review('brilliant'))).toBe('correct');
    expect(judgeAttempt(review('great'), review('great'))).toBe('correct');
    expect(judgeAttempt(review('excellent', 'd2d4'), review('excellent'))).toBe('correct');
  });

  it('excellent while the top move is best asks for more', () => {
    expect(judgeAttempt(review('excellent', 'd2d4'), review('best'))).toBe('correct-better-exists');
  });

  it('book is correct (owner, 2026-12-07)', () => {
    expect(judgeAttempt(review('book', 'd2d4'), review('book'))).toBe('correct');
  });

  it('best when the top move is brilliant asks for more', () => {
    expect(judgeAttempt(review('best', 'd2d4', 'e2e4'), review('brilliant'))).toBe(
      'correct-better-exists',
    );
    expect(judgeAttempt(review('excellent', 'd2d4'), review('great'))).toBe(
      'correct-better-exists',
    );
  });

  it('the top move itself is never told there is better', () => {
    // The engine's first move, labelled Best by the tried-move check, while the top review says
    // Great for that same move: nothing better to find.
    expect(judgeAttempt(review('best', 'e2e4', 'e2e4'), review('great'))).toBe('correct');
  });

  it('an unknown top move takes the tried move as it is', () => {
    expect(judgeAttempt(review('best'), null)).toBe('correct');
  });

  it('good is good', () => {
    expect(judgeAttempt(review('good', 'd2d4'), review('best'))).toBe('good');
  });

  it('inaccuracy, mistake, miss and blunder are wrong', () => {
    for (const category of ['inaccuracy', 'mistake', 'miss', 'blunder'] as const) {
      expect(judgeAttempt(review(category, 'a2a3'), review('best'))).toBe('wrong');
    }
  });

  it("the game's own move is wrong", () => {
    // HKl8S22m 6.f3, ni5hu's Blunder: replayed, the same code gives it the same label.
    const analysis = JSON.parse(
      readFileSync(
        fileURLToPath(
          new URL('../../../fixtures/lichess-HKl8S22m/analysis-lite.json', import.meta.url),
        ),
        'utf8',
      ),
    ) as GameAnalysis;
    const played = analysis.moves[10]!;
    expect(played.category).toBe('blunder');
    expect(judgeAttempt(played, null)).toBe('wrong');
  });
});
