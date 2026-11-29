import { describe, expect, it } from 'vitest';
import type { GameAnalysis, GameRecord } from '@/contract';
import { bookChoices } from './book';
import type { PriorFile } from './prior';
import prior from './prior.json';
import { buildProfile, TIER_MIN, tierFor, userColor, type ProfileInput } from './profile';
import { FIXTURES, fixture, pgnGame } from './testing';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const NOW = Date.parse('2026-11-27T00:00:00Z');
const DAY = 86_400_000;

const fixtures = FIXTURES.map((name) => fixture(name));
const games = fixtures.map((f) => f.game);
const analyses = new Map<string, GameAnalysis>(fixtures.map((f) => [f.game.id, f.analysis]));

function input(over: Partial<ProfileInput> = {}): ProfileInput {
  return {
    owner: 'lichess:ni5hu',
    username: 'ni5hu',
    games,
    analyses,
    prior: prior as PriorFile,
    previous: null,
    nowMs: NOW,
    ...over,
  };
}

describe('userColor', () => {
  it('finds the user by name, ignoring case, and null for a game of others', () => {
    const game = fixture('lichess-LAGvRNey').game;
    expect(userColor(game, 'NI5HU')).toBe('black');
    expect(userColor(game, 'ericrosen')).toBe('white');
    expect(userColor(game, 'someone')).toBeNull();
  });
});

describe('tierFor (brief tiers)', () => {
  it('reads its thresholds from TIER_MIN, the one place they are written', () => {
    expect(TIER_MIN).toEqual({ overall: 10, phase: 30, 'phase-clock': 100 });
    for (const [tier, min] of Object.entries(TIER_MIN)) {
      expect(tierFor(min)).toBe(tier);
      expect(tierFor(min - 1)).not.toBe(tier);
    }
  });

  it('is rough under 10 analysed games, then overall, phase from 30, phase x clock from 100', () => {
    expect(tierFor(9)).toBe('rough');
    expect(tierFor(29)).toBe('overall');
    expect(tierFor(99)).toBe('phase');
    expect(tierFor(10)).toBe('overall');
    expect(tierFor(30)).toBe('phase');
    expect(tierFor(100)).toBe('phase-clock');
  });
});

describe('buildProfile (three real games of ni5hu, all analysed)', () => {
  const profile = buildProfile(input());

  it('counts the games, the analysed ones, and says the mirror is rough', () => {
    expect(profile.confidence.games).toBe(3);
    expect(profile.confidence.analysedGames).toBe(3);
    expect(profile.confidence.tier).toBe('rough');
    expect(profile.countedGames.sort()).toEqual(games.map((g) => g.id).sort());
  });

  it('books both colours the user played', () => {
    expect(bookChoices(profile.book.all, START).total).toBeGreaterThan(0); // White in two games
    expect(Object.keys(profile.book.all.black).length).toBeGreaterThan(0);
  });

  it('takes the most common kind of game and the rating in the newest one', () => {
    // bullet 60+0, rapid 600+0, blitz 180+0: one each, so any of them; the rating matches it.
    const bucket = profile.confidence.mostCommonBucket;
    expect(bucket).not.toBeNull();
    expect(profile.currentRating).toBeGreaterThan(1500);
  });

  it('has an error model and time habits; no resign habit and no draw habit', () => {
    expect(profile.error?.moves).toBeGreaterThan(50);
    expect(profile.behaviour.resignBelow).toBeNull();
    expect(profile.behaviour.draws).toBeNull();
  });

  it('splits every blunder into hard to see or visible (version 2)', () => {
    const error = profile.error!;
    expect(profile.version).toBe(2);
    expect(error.hardLosses.length + error.visibleBlunders).toBe(error.blunderLosses.length);
  });

  it('has no error model without analysed games, but still a book', () => {
    const bare = buildProfile(input({ analyses: new Map() }));
    expect(bare.error).toBeNull();
    expect(bare.confidence.analysedGames).toBe(0);
    expect(Object.keys(bare.book.all.white).length).toBeGreaterThan(0);
  });
});

describe('buildProfile grows the book instead of rebuilding it', () => {
  const game = (moves: string, id: string, playedAt: string): GameRecord =>
    pgnGame(`[White "me"]\n[Black "x"]\n[TimeControl "600+0"]\n\n${moves} *`, {
      id,
      playedAt,
      source: 'lichess',
    });
  const today = new Date(NOW).toISOString();

  it('keeps a game that is no longer stored, decayed by the time passed', () => {
    const first = buildProfile(
      input({ username: 'me', games: [game('1. e4 e5', 'a', today)], analyses: new Map() }),
    );
    expect(bookChoices(first.book.all, START).moves).toEqual({ e2e4: 1 });

    // 180 days later: game "a" was dropped from the device, game "b" is new.
    const later = NOW + 180 * DAY;
    const second = buildProfile(
      input({
        username: 'me',
        games: [game('1. d4 d5', 'b', new Date(later).toISOString())],
        analyses: new Map(),
        previous: first,
        nowMs: later,
      }),
    );
    const moves = bookChoices(second.book.all, START).moves;
    expect(moves.e2e4).toBeCloseTo(0.5);
    expect(moves.d2d4).toBeCloseTo(1);
  });

  it('does not count the same game twice', () => {
    const one = [game('1. e4 e5', 'a', today)];
    const first = buildProfile(input({ username: 'me', games: one, analyses: new Map() }));
    const again = buildProfile(
      input({ username: 'me', games: one, analyses: new Map(), previous: first }),
    );
    expect(bookChoices(again.book.all, START).moves).toEqual({ e2e4: 1 });
  });
});
