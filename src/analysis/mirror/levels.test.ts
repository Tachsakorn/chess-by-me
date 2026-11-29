import { describe, expect, it } from 'vitest';
import type { GameAnalysis } from '@/contract';
import { multiplier } from './adjust';
import { CLOCK_BUCKETS } from './clock';
import { LEVELS, modelForLevel, modelFromProfile, profileRating, STRONG_RATING } from './levels';
import { PHASES } from './phase';
import { PRIOR_BANDS, TREND_FLOOR, trendScale, type PriorFile } from './prior';
import priorJson from './prior.json';
import { buildProfile } from './profile';
import { FIXTURES, fixture } from './testing';

const prior = priorJson as PriorFile;

describe('modelForLevel', () => {
  it('has one level in every prior band', () => {
    expect(LEVELS).toHaveLength(PRIOR_BANDS.length);
    LEVELS.forEach((level, i) => {
      expect(level).toBeGreaterThanOrEqual(PRIOR_BANDS[i]!.from);
      expect(level).toBeLessThan(PRIOR_BANDS[i]!.to);
    });
  });

  it('blunders more at a lower level, never beyond the band cap', () => {
    const low = modelForLevel(prior, 800);
    const high = modelForLevel(prior, 2300);
    expect(low.blunderRate('middlegame', 'over60')).toBeGreaterThan(
      high.blunderRate('middlegame', 'over60'),
    );
    expect(low.maxLoss).toBe(prior.bands[0]!.blunderLossQuantiles.at(-1));
    expect(low.book).toBeNull();
  });
});

describe('modelFromProfile', () => {
  const fixtures = FIXTURES.map((name) => fixture(name));
  const input = {
    owner: 'lichess:ni5hu',
    username: 'ni5hu',
    games: fixtures.map((f) => f.game),
    prior,
    previous: null,
    nowMs: Date.parse('2026-11-27T00:00:00Z'),
  };

  it('uses the user book and, with few own blunders, the band for blunder sizes', () => {
    const analyses = new Map<string, GameAnalysis>(fixtures.map((f) => [f.game.id, f.analysis]));
    const profile = buildProfile({ ...input, analyses });
    const model = modelFromProfile(profile, prior, 'rapid');
    expect(model.book?.all).toBe(profile.book.all);
    expect(profile.error!.blunderLosses.length).toBeLessThan(5);
    expect(model.blunderLosses.length).toBe(5);
    expect(model.meanLoss).toBe(profile.error!.meanLoss);
    // Rough tier: everything pooled, shrunk to the prior; a valid probability.
    const rate = model.blunderRate('endgame', 'under20');
    expect(rate).toBeGreaterThan(0);
    expect(rate).toBeLessThan(0.5);
  });

  it('with enough hard-to-see blunders of the user, plays those sizes and caps at the largest', () => {
    const analyses = new Map<string, GameAnalysis>(fixtures.map((f) => [f.game.id, f.analysis]));
    const profile = buildProfile({ ...input, analyses });
    const hard = [16, 22, 31, 40, 47];
    const error = { ...profile.error!, hardLosses: hard, blunderLosses: [...hard, 60, 85] };
    const model = modelFromProfile({ ...profile, error }, prior, 'rapid');
    expect(model.blunderLosses).toEqual(hard);
    expect(model.maxLoss).toBe(47);
    expect(model.noFreeMaterial).toBeUndefined();
  });

  it('falls back to the level of the user rating without analysed games, keeping the book', () => {
    const profile = buildProfile({ ...input, analyses: new Map() });
    const model = modelFromProfile(profile, prior, null);
    expect(model.meanLoss).toBe(modelForLevel(prior, profile.currentRating!).meanLoss);
    expect(model.book?.all).toBe(profile.book.all);
  });
});

describe('modelFromProfile at an M6 step', () => {
  const fixtures = FIXTURES.map((name) => fixture(name));
  const analyses = new Map<string, GameAnalysis>(fixtures.map((f) => [f.game.id, f.analysis]));
  const build = (nowMs: number) =>
    buildProfile({
      owner: 'lichess:ni5hu',
      username: 'ni5hu',
      games: fixtures.map((f) => f.game),
      analyses,
      prior,
      previous: null,
      nowMs,
    });
  const profile = build(Date.parse('2026-11-27T00:00:00Z'));
  const cells = PHASES.flatMap((phase) => CLOCK_BUCKETS.map((clock) => [phase, clock] as const));

  it('is the mirror as built at step 0', () => {
    expect(modelFromProfile(profile, prior, 'rapid', 0).meanLoss).toBe(profile.error!.meanLoss);
  });

  it('scales the everyday loss and the blunder chance of every cell by m(step)', () => {
    const built = modelFromProfile(profile, prior, 'rapid');
    const stronger = modelFromProfile(profile, prior, 'rapid', 1);
    expect(stronger.meanLoss).toBeCloseTo(built.meanLoss * multiplier(1), 12);
    for (const [phase, clock] of cells) {
      expect(stronger.blunderRate(phase, clock)).toBeCloseTo(
        built.blunderRate(phase, clock) * multiplier(1),
        12,
      );
    }
    expect(stronger.blunderLosses).toEqual(built.blunderLosses);
    expect(stronger.maxLoss).toBe(built.maxLoss);
  });

  it('gives the same numbers after a rebuild with the same games and step', () => {
    const rebuilt = build(Date.parse('2026-11-29T00:00:00Z'));
    const before = modelFromProfile(profile, prior, 'blitz', -2);
    const after = modelFromProfile(rebuilt, prior, 'blitz', -2);
    expect(after.meanLoss).toBe(before.meanLoss);
    for (const [phase, clock] of cells) {
      expect(after.blunderRate(phase, clock)).toBe(before.blunderRate(phase, clock));
    }
  });
});

describe('profileRating (F0, owner 2026-11-27)', () => {
  const profile = (owner: string, rating: number) =>
    ({
      owner,
      currentRating: rating,
      confidence: { mostCommonBucket: 'blitz' },
    }) as unknown as Parameters<typeof profileRating>[0];

  it('puts a Chess.com rating on the Lichess scale of the prior, and leaves Lichess alone', () => {
    expect(profileRating(profile('chesscom:hikaru', 1095))).toBe(1500);
    expect(profileRating(profile('lichess:ni5hu', 1095))).toBe(1095);
  });
});

describe('strong players with no blunders of their own (owner, 2026-11-27, F1-F4)', () => {
  it('keep blundering less past the top band, never below the floor', () => {
    expect(trendScale(prior, 2650)).toBe(1);
    const higher = trendScale(prior, 3100);
    expect(higher).toBeLessThan(1);
    expect(trendScale(prior, 3500)).toBeLessThan(higher);
    expect(trendScale(prior, 9000)).toBe(TREND_FLOOR);
    const top = modelForLevel(prior, 2700);
    const past = modelForLevel(prior, 3300);
    expect(past.blunderRate('opening', '20to60')).toBeLessThan(
      top.blunderRate('opening', '20to60'),
    );
    expect(past.meanLoss).toBeLessThan(top.meanLoss);
  });

  it('use the blunder sizes of the phase from the table (F2)', () => {
    const model = modelForLevel(prior, 2700);
    const top = prior.bands.at(-1)!;
    expect(model.phaseLosses?.opening?.cap).toBe(top.phaseLossQuantiles!.opening!.at(-1));
  });

  it('never give material away in the opening, and nowhere from 2300 (F3, answer 2a)', () => {
    const club = modelForLevel(prior, 1500);
    expect(club.noFreeMaterial?.('opening')).toBe(true);
    expect(club.noFreeMaterial?.('middlegame')).toBe(false);
    const strong = modelForLevel(prior, STRONG_RATING);
    expect(strong.noFreeMaterial?.('endgame')).toBe(true);
  });

  it("Hikaru's case: Chess.com blitz 3460, no analysed game", () => {
    const fixtures = FIXTURES.map((name) => fixture(name));
    const profile = buildProfile({
      owner: 'chesscom:hikaru',
      username: 'nobody',
      games: fixtures.map((f) => f.game),
      analyses: new Map(),
      prior,
      previous: null,
      nowMs: Date.parse('2026-11-27T00:00:00Z'),
    });
    const strong = {
      ...profile,
      currentRating: 3460,
      confidence: { ...profile.confidence, mostCommonBucket: 'blitz' as const },
    };
    const model = modelFromProfile(strong, prior, 'blitz');
    expect(profileRating(strong)).toBeGreaterThan(3000);
    expect(model.noFreeMaterial?.('middlegame')).toBe(true);
    // Fewer opening slips than the 2600+ band's own players, which already blunder least.
    expect(model.blunderRate('opening', 'over60')).toBeLessThan(
      modelForLevel(prior, 2700).blunderRate('opening', 'over60'),
    );
  });
});
