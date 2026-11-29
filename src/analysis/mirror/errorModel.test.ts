import { describe, expect, it } from 'vitest';
import { winPercent } from '@/analysis/accuracy/winPercent';
import { buildErrorModel, moveKind, moveSamples, type MoveSample } from './errorModel';
import { quickDrop } from './quickLook';
import { FIXTURES, fixture } from './testing';

const flat = () => 0.02;

describe('moveSamples (real analysed game, ni5hu as Black)', () => {
  const { game, analysis } = fixture('lichess-LAGvRNey');
  const samples = moveSamples(game, analysis, 'black');

  it('has one sample per Black move', () => {
    expect(samples).toHaveLength(game.moves.filter((m) => m.color === 'black').length);
  });

  it('measures the loss as the drop of Black win% across the move', () => {
    const sample = samples.find((x) => x.ply === 84)!;
    const before = 100 - winPercent(analysis.positions[83]!.score);
    const after = 100 - winPercent(analysis.positions[84]!.score);
    expect(sample.loss).toBeCloseTo(Math.max(0, before - after));
    expect(samples.every((x) => x.loss >= 0 && x.loss <= 100)).toBe(true);
  });

  it('tags each blunder visible or hard to see, and never a normal move', () => {
    expect(samples.filter((x) => x.loss <= 15).every((x) => !x.visible)).toBe(true);
    for (const x of samples.filter((y) => y.loss > 15)) {
      const move = game.moves[x.ply - 1]!;
      expect(x.visible).toBe(quickDrop(move.fenBefore, move.uci) > 0);
    }
  });

  it('reads the clock: a 10+0 game starts with more than 60 s, in the opening', () => {
    expect(samples[0]!.clock).toBe('over60');
    expect(samples[0]!.phase).toBe('opening');
  });
});

describe('moveKind', () => {
  // After 1. e4 e5 2. Nf3 Nc6 3. Bb5: Black to move.
  const ruy = 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';
  // After 3... a6: the bishop on b5 is attacked by a pawn.
  const ruyA6 = 'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4';

  it('tells a quiet move, a retreat and a capture', () => {
    expect(moveKind(ruy, 'a7a6')).toEqual({ piece: 'p', kind: 'other' });
    expect(moveKind(ruy, 'c6b8')).toEqual({ piece: 'n', kind: 'retreat' });
    expect(moveKind(ruyA6, 'b5c6')).toEqual({ piece: 'b', kind: 'capture' });
  });

  it('sees a move that leaves another attacked piece where it is', () => {
    expect(moveKind(ruyA6, 'h2h3')).toEqual({ piece: 'p', kind: 'ignoredAttack' });
  });
});

describe('buildErrorModel', () => {
  const sample = (loss: number, over: Partial<MoveSample> = {}): MoveSample => ({
    ply: 30,
    loss,
    phase: 'middlegame',
    clock: 'over60',
    piece: 'n',
    kind: 'other',
    visible: false,
    ...over,
  });

  it('is null without samples', () => {
    expect(buildErrorModel([], flat)).toBeNull();
  });

  it('splits blunders above the threshold from normal moves', () => {
    const model = buildErrorModel(
      [sample(2), sample(4), sample(40, { piece: 'q', kind: 'capture' })],
      flat,
    )!;
    expect(model.meanLoss).toBe(3);
    expect(model.blunderLosses).toEqual([40]);
    expect(model.maxLoss).toBe(40);
    expect(model.pieces.q).toBe(1);
    expect(model.kinds.capture).toBe(1);
  });

  it('keeps the hard-to-see blunders apart from the ones a quick look sees', () => {
    const model = buildErrorModel(
      [sample(1), sample(20), sample(35, { visible: true }), sample(50)],
      flat,
    )!;
    expect(model.blunderLosses).toEqual([20, 35, 50]);
    expect(model.hardLosses).toEqual([20, 50]);
    expect(model.visibleBlunders).toBe(1);
  });

  it('shrinks each cell towards the prior: (b + m*prior) / (n + m)', () => {
    const samples = Array.from({ length: 100 }, (_, i) => sample(i < 10 ? 50 : 1));
    const model = buildErrorModel(samples, flat)!;
    expect(model.rates.middlegame.over60).toEqual({
      blunders: 10,
      moves: 100,
      rate: (10 + 100 * 0.02) / 200,
    });
    // A cell without moves is the prior.
    expect(model.rates.endgame.under20.rate).toBeCloseTo(0.02);
  });

  it('builds from the three real fixture games of ni5hu', () => {
    const all = FIXTURES.flatMap((name) => {
      const { game, analysis } = fixture(name);
      return moveSamples(game, analysis, game.white.name === 'ni5hu' ? 'white' : 'black');
    });
    const model = buildErrorModel(all, flat)!;
    expect(model.moves).toBe(all.length);
    expect(model.meanLoss).toBeGreaterThan(0);
    expect(model.meanLoss).toBeLessThan(25);
    expect(model.blunderLosses.length).toBeGreaterThan(0);
  });
});
