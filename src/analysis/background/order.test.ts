import { describe, expect, it } from 'vitest';
import type { GameRecord } from '@/contract';
import gameJson from '../../../fixtures/lichess-LAGvRNey/game.json';
import { MAX_TRIES } from './scheduler';
import { nextJob, workLeft, type OrderInput } from './order';

const RULES = 9;
const base = gameJson as unknown as GameRecord;

/** A copy of a real game under another id, played on the given day of December 2026. */
function game(id: string, day: number, overrides: Partial<GameRecord> = {}): GameRecord {
  return {
    ...base,
    id,
    playedAt: `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`,
    ...overrides,
  };
}

function input(overrides: Partial<OrderInput> = {}): OrderInput {
  return {
    games: [game('g:old', 1), game('g:mid', 5), game('g:new', 9)],
    analysedRules: new Map(),
    opened: new Set(),
    failures: {},
    appVersion: '1.8.0',
    current: null,
    ...overrides,
  };
}

describe('nextJob', () => {
  it('analyses the newest game first, whatever order the list is in', () => {
    expect(nextJob(input(), RULES)).toEqual({ kind: 'analyse', gameId: 'g:new' });
  });

  it('skips games already analysed under the current rules', () => {
    const analysedRules = new Map([['g:new', RULES]]);
    expect(nextJob(input({ analysedRules }), RULES)).toEqual({ kind: 'analyse', gameId: 'g:mid' });
  });

  it('rebuilds an analysis made under older rules before analysing anything new', () => {
    const analysedRules = new Map<string, number | undefined>([
      ['g:new', RULES],
      ['g:old', RULES - 1],
    ]);
    expect(nextJob(input({ analysedRules }), RULES)).toEqual({ kind: 'rebuild', gameId: 'g:old' });
  });

  it('treats an analysis with no rules version as older rules', () => {
    const analysedRules = new Map<string, number | undefined>([['g:mid', undefined]]);
    expect(nextJob(input({ analysedRules }), RULES)).toEqual({ kind: 'rebuild', gameId: 'g:mid' });
  });

  it('analyses a game the reader opened before a newer unopened one', () => {
    expect(nextJob(input({ opened: new Set(['g:old']) }), RULES)).toEqual({
      kind: 'analyse',
      gameId: 'g:old',
    });
  });

  it('goes on with the game in progress at the last visit first', () => {
    const analysedRules = new Map<string, number | undefined>([['g:old', RULES - 1]]);
    expect(nextJob(input({ current: 'g:mid', analysedRules }), RULES)).toEqual({
      kind: 'analyse',
      gameId: 'g:mid',
    });
  });

  it('forgets the game in progress once it is done or gone', () => {
    expect(nextJob(input({ current: 'g:gone' }), RULES)?.gameId).toBe('g:new');
    const analysedRules = new Map([['g:mid', RULES]]);
    expect(nextJob(input({ current: 'g:mid', analysedRules }), RULES)?.gameId).toBe('g:new');
  });

  it('skips a game that failed twice in this version, and tries it again in a new one', () => {
    const failures = { 'g:new': { tries: MAX_TRIES, version: '1.8.0' } };
    expect(nextJob(input({ failures }), RULES)?.gameId).toBe('g:mid');
    expect(nextJob(input({ failures, appVersion: '1.9.0' }), RULES)?.gameId).toBe('g:new');
    const once = { 'g:new': { tries: 1, version: '1.8.0' } };
    expect(nextJob(input({ failures: once }), RULES)?.gameId).toBe('g:new');
  });

  it('skips games from another starting position and games with no moves', () => {
    const games = [
      game('g:old', 1),
      game('g:fen', 9, { initialFen: '8/8/8/8/8/8/k7/K7 w - - 0 1' }),
      game('g:empty', 8, { moves: [] }),
    ];
    expect(nextJob(input({ games }), RULES)?.gameId).toBe('g:old');
  });

  it('puts games with no date last', () => {
    const games = [game('g:nodate', 1, { playedAt: null }), game('g:old', 1)];
    expect(nextJob(input({ games }), RULES)?.gameId).toBe('g:old');
  });

  it('has nothing to do when every game is analysed', () => {
    const analysedRules = new Map([
      ['g:old', RULES],
      ['g:mid', RULES],
      ['g:new', RULES],
    ]);
    expect(nextJob(input({ analysedRules }), RULES)).toBeNull();
  });
});

describe('workLeft', () => {
  it('counts the games done under the current rules out of those the background can do', () => {
    const analysedRules = new Map<string, number | undefined>([
      ['g:new', RULES],
      ['g:old', RULES - 1],
    ]);
    const games = [...input().games, game('g:empty', 2, { moves: [] })];
    const failures = { 'g:mid': { tries: MAX_TRIES, version: '1.8.0' } };
    expect(workLeft(input({ games, analysedRules, failures }), RULES)).toEqual({
      done: 1,
      total: 2,
    });
  });
});
