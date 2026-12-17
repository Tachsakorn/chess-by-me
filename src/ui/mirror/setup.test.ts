import { describe, expect, it } from 'vitest';
import type { GameRecord } from '@/contract';
import {
  bucketOfChoice,
  defaultTimeChoice,
  mirrorGames,
  needsRebuild,
  waitsForFirstGames,
} from './setup';

const game = (raw: string, initial: number | null, increment: number | null) =>
  ({
    id: raw + Math.random(),
    source: 'lichess',
    timeControl: { raw, initialSeconds: initial, incrementSeconds: increment, timeClass: 'blitz' },
  }) as unknown as GameRecord;

describe('the time picked at first (owner, 2026-11-27: the one played most)', () => {
  it('is the chip the user plays most', () => {
    const games = [game('180+2', 180, 2), game('180+2', 180, 2), game('300+0', 300, 0)];
    expect(defaultTimeChoice(games)).toBe('3+2');
  });

  it('is the chip of the kind of game played most when no game matches a chip', () => {
    expect(defaultTimeChoice([game('420+0', 420, 0), game('120+1', 120, 1)])).toBe('3+0');
    expect(defaultTimeChoice([game('1200+0', 1200, 0)])).toBe('10+0');
    expect(defaultTimeChoice([game('2700+15', 2700, 15)])).toBe('15+10');
    expect(defaultTimeChoice([game('30+0', 30, 0)])).toBe('1+0');
  });

  it('is 5+0 with no game', () => {
    expect(defaultTimeChoice([])).toBe('5+0');
  });
});

describe('the bucket of a chip', () => {
  it('follows the Lichess rule', () => {
    expect(bucketOfChoice('1+0')).toBe('bullet');
    expect(bucketOfChoice('3+2')).toBe('blitz');
    expect(bucketOfChoice('10+0')).toBe('rapid');
    expect(bucketOfChoice('15+10')).toBe('rapid');
  });
});

describe('when the saved mirror is built again', () => {
  const saved = { countedGames: ['a', 'b'], confidence: { analysedGames: 1 } };
  it('when a game is not in it yet, or more games are analysed now', () => {
    expect(needsRebuild(saved, ['a', 'b'], 1)).toBe(false);
    expect(needsRebuild(saved, ['a', 'b', 'c'], 1)).toBe(true);
    expect(needsRebuild(saved, ['a', 'b'], 2)).toBe(true);
    expect(needsRebuild(null, [], 0)).toBe(true);
  });
});

// STATUS round 73: a Mirror opened before the account's first games arrived was built from 0
// games and never built again.
describe("when the Mirror waits for the account's first games", () => {
  it('waits while the first update runs and no game is stored yet', () => {
    expect(waitsForFirstGames('loading', 0)).toBe(true);
    // Just connected: the update is about to start.
    expect(waitsForFirstGames('idle', 0)).toBe(true);
  });

  it('does not wait once a game is stored, or once the update is over', () => {
    expect(waitsForFirstGames('loading', 1)).toBe(false);
    expect(waitsForFirstGames('idle', 200)).toBe(false);
    // An account with no game, or a site that cannot be reached: built from 0 games, as before.
    expect(waitsForFirstGames('done', 0)).toBe(false);
    expect(waitsForFirstGames('failed', 0)).toBe(false);
  });
});

// Owner, 2026-12-14: older games the back-fill brought (R4 Task 9) feed Study only. Mirror learns
// from the games it learnt from before the back-fill: the ones the sync keeps and the reader's own.
describe('the games Mirror learns from', () => {
  const games = ['new', 'old1', 'mid', 'old2'].map((id) => ({ id }) as GameRecord);

  it('leaves out the games the back-fill brought, in their order', () => {
    expect(mirrorGames(games, ['old1', 'old2']).map((game) => game.id)).toEqual(['new', 'mid']);
  });

  it('all of them when the back-fill brought none', () => {
    expect(mirrorGames(games, [])).toEqual(games);
  });
});
