import { describe, expect, it } from 'vitest';
import type { MoveCategory, MoveReview, Score } from '@/contract';
import { PLAY_ON_MOVES, PROOF_SLACK, playOnEnded, playOnTarget, playOnVerdict } from './playOn';

const cp = (value: number): Score => ({ kind: 'cp', value });
const label = (category: MoveCategory): MoveReview => ({
  ply: 1,
  category,
  pointLoss: 0,
  accuracy: 100,
  playedIsBest: true,
  best: null,
  tags: [],
});
// +300 cp for White is 0.74 expected points.
const TARGET = 1 / (1 + Math.exp(-0.0035 * 300));

describe('playOnVerdict', () => {
  it('plays 3 moves, with a slack of 0.10', () => {
    expect(PLAY_ON_MOVES).toBe(3);
    expect(PROOF_SLACK).toBe(0.1);
  });

  it('three steady moves prove it', () => {
    expect(
      playOnVerdict({
        mover: 'white',
        target: TARGET,
        after: [cp(300), cp(280), cp(310)],
        labels: [label('best'), label('excellent'), label('good')],
        gaveMate: false,
      }),
    ).toBe('proved');
  });

  it('two moves in, still on the way', () => {
    expect(
      playOnVerdict({
        mover: 'white',
        target: TARGET,
        after: [cp(300), cp(290)],
        labels: [label('best'), label('best')],
        gaveMate: false,
      }),
    ).toBe('continue');
  });

  it('mate proves it at once', () => {
    expect(
      playOnVerdict({
        mover: 'black',
        target: 0.9,
        after: [{ kind: 'over', winner: 'black' }],
        labels: [label('best')],
        gaveMate: true,
      }),
    ).toBe('proved');
  });

  it('a mistake on the way slips', () => {
    expect(
      playOnVerdict({
        mover: 'white',
        target: TARGET,
        after: [cp(300), cp(250)],
        labels: [label('best'), label('inaccuracy')],
        gaveMate: false,
      }),
    ).toBe('slipped');
  });

  it('dropping more than 0.10 slips, even with good labels', () => {
    // +150 cp is 0.63: more than 0.10 under 0.74.
    expect(
      playOnVerdict({
        mover: 'white',
        target: TARGET,
        after: [cp(150)],
        labels: [label('good')],
        gaveMate: false,
      }),
    ).toBe('slipped');
  });

  it('a drop of less than 0.10 is still within', () => {
    // +220 cp is 0.68: 0.06 under the target.
    expect(
      playOnVerdict({
        mover: 'white',
        target: TARGET,
        after: [cp(220), cp(220), cp(220)],
        labels: [label('good'), label('good'), label('good')],
        gaveMate: false,
      }),
    ).toBe('proved');
  });

  it("reads the score from the mover's side", () => {
    // -300 cp is 0.74 for Black.
    expect(
      playOnVerdict({
        mover: 'black',
        target: TARGET,
        after: [cp(-300), cp(-300), cp(-300)],
        labels: [label('best'), label('best'), label('best')],
        gaveMate: false,
      }),
    ).toBe('proved');
    expect(
      playOnVerdict({
        mover: 'black',
        target: TARGET,
        after: [cp(300)],
        labels: [label('best')],
        gaveMate: false,
      }),
    ).toBe('slipped');
  });
});

describe('a game over by the rules while playing on', () => {
  const draw: Score = { kind: 'over', winner: null };

  it('a draw on a play-on move ends it: proved when the draw keeps the target', () => {
    // 0.50 is within 0.10 of a target of 0.55.
    expect(
      playOnVerdict({
        mover: 'white',
        target: 0.55,
        after: [draw],
        labels: [label('best')],
        gaveMate: false,
      }),
    ).toBe('proved');
  });

  it('a draw that gives up a win is a slip, however it is labelled', () => {
    expect(
      playOnVerdict({
        mover: 'white',
        target: TARGET,
        after: [cp(300), draw],
        labels: [label('best'), label('best')],
        gaveMate: false,
      }),
    ).toBe('slipped');
  });

  it("playOnEnded: the final result's expected points against the target", () => {
    expect(playOnEnded({ mover: 'white', target: 0.55, after: draw })).toBe('proved');
    expect(playOnEnded({ mover: 'black', target: 0.6, after: draw })).toBe('proved');
    expect(playOnEnded({ mover: 'white', target: TARGET, after: draw })).toBe('slipped');
    // Checkmate by the mover keeps any target; checkmate against them never does.
    expect(
      playOnEnded({ mover: 'black', target: 0.99, after: { kind: 'over', winner: 'black' } }),
    ).toBe('proved');
    expect(
      playOnEnded({ mover: 'black', target: 0.4, after: { kind: 'over', winner: 'white' } }),
    ).toBe('slipped');
  });

  it('playOnEnded: null while the game goes on', () => {
    expect(playOnEnded({ mover: 'white', target: 0.5, after: cp(0) })).toBeNull();
    expect(
      playOnEnded({
        mover: 'white',
        target: 0.5,
        after: { kind: 'mate', moves: 1, winner: 'black' },
      }),
    ).toBeNull();
  });
});

describe('playOnTarget', () => {
  it("is the mover's expected points of the puzzle position", () => {
    expect(playOnTarget(cp(300), 'white')).toBeCloseTo(TARGET, 10);
    expect(playOnTarget(cp(300), 'black')).toBeCloseTo(1 - TARGET, 10);
  });
});
