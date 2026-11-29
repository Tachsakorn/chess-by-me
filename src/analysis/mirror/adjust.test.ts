import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { gameFromPgn } from '@/data/pgn';
import {
  adjustModel,
  baseChanged,
  baseOf,
  emptyAdjustment,
  MAX_STEPS,
  multiplier,
  nextAdjustment,
  parseAdjustment,
  resetBucket,
  setEnabled,
  STEP_SIZE,
  stepFor,
  tally,
  verdict,
  windowOf,
  type BaseSnapshot,
  type CountedGame,
  type MirrorAdjustment,
  type Outcome,
} from './adjust';
import type { BotModel } from './picker';
import { tcBucketOfGame } from './timeBucket';

const OWNER = 'chesscom:someone';
const BASE: BaseSnapshot = { tier: 'phase', meanLoss: 2, rate: 0.07 };
const NOW = '2026-11-29T12:00:00.000Z';

/** Games one minute apart from 2026-11-29T10:00Z, all Serious blitz games against the Mirror. */
function games(outcomes: readonly Outcome[], over: Partial<CountedGame> = {}): CountedGame[] {
  return outcomes.map((outcome, i) => ({
    mode: 'serious',
    owner: OWNER,
    level: null,
    outcome,
    playedAt: new Date(Date.parse('2026-11-29T10:00:00Z') + i * 60_000).toISOString(),
    bucket: 'blitz',
    step: 0,
    ...over,
  }));
}

const of = (w: number, d: number, l: number): Outcome[] => [
  ...Array<Outcome>(w).fill('win'),
  ...Array<Outcome>(d).fill('draw'),
  ...Array<Outcome>(l).fill('loss'),
];

const next = (adjust: MirrorAdjustment, played: CountedGame[], base = BASE) =>
  nextAdjustment(adjust, played, 'blitz', base, NOW);

const stepAfter = (played: CountedGame[], adjust = emptyAdjustment(OWNER)) =>
  next(adjust, played).byBucket.blitz?.step;

const at = (step: number): MirrorAdjustment => ({
  ...emptyAdjustment(OWNER),
  byBucket: { blitz: { step, since: null, base: BASE, last: null } },
});

describe('the score of a block', () => {
  it('counts a draw as half a point', () => {
    expect(tally(games(of(6, 1, 3)))).toEqual({ wins: 6, draws: 1, losses: 3, halfPoints: 13 });
  });

  it('moves only strictly past 65% and 35%', () => {
    expect(verdict(13, 10)).toBeNull(); // 65%
    expect(verdict(14, 10)).toBe('stronger'); // 70%
    expect(verdict(7, 10)).toBeNull(); // 35%
    expect(verdict(6, 10)).toBe('weaker'); // 30%
  });
});

describe('nextAdjustment', () => {
  it('leaves the step at exactly 65% (6 wins, 1 draw, 3 losses)', () => {
    expect(stepAfter(games(of(6, 1, 3)))).toBe(0);
  });

  it('makes the Mirror stronger at 70%', () => {
    const after = next(emptyAdjustment(OWNER), games(of(7, 0, 3)));
    expect(after.byBucket.blitz).toMatchObject({
      step: 1,
      since: NOW,
      last: { wins: 7, draws: 0, losses: 3, direction: 'stronger', at: NOW },
    });
  });

  it('leaves the step at exactly 35% (3 wins, 1 draw, 6 losses)', () => {
    expect(stepAfter(games(of(3, 1, 6)))).toBe(0);
  });

  it('makes the Mirror weaker at 30%', () => {
    expect(stepAfter(games(of(3, 0, 7)))).toBe(-1);
  });

  it('waits for 10 games', () => {
    const after = next(emptyAdjustment(OWNER), games(of(9, 0, 0)));
    expect(after.byBucket.blitz).toMatchObject({ step: 0, since: null, last: null });
  });

  it('stays at the limit', () => {
    expect(stepAfter(games(of(8, 0, 2), { step: MAX_STEPS }), at(MAX_STEPS))).toBe(MAX_STEPS);
    expect(stepAfter(games(of(1, 0, 9), { step: -MAX_STEPS }), at(-MAX_STEPS))).toBe(-MAX_STEPS);
  });

  it('starts a new block after a block in range (blocks, not a sliding window)', () => {
    const first = games(of(6, 1, 3));
    const after = next(emptyAdjustment(OWNER), first);
    expect(after.byBucket.blitz!.since).toBe(NOW);
    // The next 9 games are all wins, but only 9 games after the block: no change yet.
    const more = games(of(9, 0, 0)).map((g, i) => ({
      ...g,
      playedAt: new Date(Date.parse(NOW) + (i + 1) * 60_000).toISOString(),
    }));
    expect(next(after, [...first, ...more]).byBucket.blitz!.step).toBe(0);
  });

  it('judges only the first 10 games of a block', () => {
    expect(stepAfter(games([...of(3, 1, 6), 'win', 'win']))).toBe(0);
  });

  it('ignores Practice games, level bots, other accounts, other buckets and other steps', () => {
    const wins = of(10, 0, 0);
    expect(stepAfter(games(wins, { mode: 'practice' }))).toBe(0);
    expect(stepAfter(games(wins, { level: 1500, owner: null }))).toBe(0);
    expect(stepAfter(games(wins, { owner: 'lichess:another' }))).toBe(0);
    expect(stepAfter(games(wins, { bucket: 'rapid' }))).toBe(0);
    expect(stepAfter(games(wins, { step: 1 }))).toBe(0);
  });

  it('ignores games saved before M6 (no bucket, no step)', () => {
    const old = games(of(10, 0, 0)).map((g) => {
      const copy: CountedGame = { ...g };
      delete copy.bucket;
      delete copy.step;
      return copy;
    });
    expect(stepAfter(old)).toBe(0);
  });

  it('ignores games started before the block', () => {
    const adjust: MirrorAdjustment = {
      ...emptyAdjustment(OWNER),
      byBucket: { blitz: { step: 0, since: '2026-11-29T11:00:00.000Z', base: BASE, last: null } },
    };
    expect(windowOf(adjust, games(of(10, 0, 0)), 'blitz')).toEqual([]);
  });

  it('restarts the count and keeps the step when the Mirror is rebuilt into another bot', () => {
    const adjust: MirrorAdjustment = {
      ...at(2),
      byBucket: { blitz: { step: 2, since: null, base: BASE, last: null } },
    };
    const rebuilt = { ...BASE, tier: 'phase-clock' as const };
    const after = next(adjust, games(of(10, 0, 0), { step: 2 }), rebuilt);
    expect(after.byBucket.blitz).toMatchObject({ step: 2, since: NOW, base: rebuilt });
  });

  it('counts nothing while Auto-adjust is off', () => {
    const off = setEnabled(emptyAdjustment(OWNER), false, NOW);
    expect(next(off, games(of(10, 0, 0)))).toBe(off);
    expect(windowOf(off, games(of(10, 0, 0)), 'blitz')).toEqual([]);
  });

  it('counts only games after Auto-adjust is turned back on', () => {
    const on = setEnabled(setEnabled(emptyAdjustment(OWNER), false, NOW), true, NOW);
    expect(on.enabledAt).toBe(NOW);
    expect(windowOf(on, games(of(10, 0, 0)), 'blitz')).toEqual([]);
  });
});

describe('a rebuild into another bot', () => {
  it('is another tier', () => {
    expect(baseChanged(BASE, { ...BASE, tier: 'overall' })).toBe(true);
  });

  it('is a move of more than 25% in mean loss or blunder chance', () => {
    expect(baseChanged(BASE, { ...BASE, meanLoss: 2 * 1.26 })).toBe(true);
    expect(baseChanged(BASE, { ...BASE, meanLoss: 2 * 1.24 })).toBe(false);
    expect(baseChanged(BASE, { ...BASE, rate: 0.07 * 0.74 })).toBe(true);
    expect(baseChanged(BASE, { ...BASE, rate: 0.07 * 0.76 })).toBe(false);
  });
});

describe('reset, the switch and the step played', () => {
  it('resets to step 0 and starts the count again', () => {
    const reset = resetBucket(at(2), 'blitz', NOW);
    expect(reset.byBucket.blitz).toEqual({ step: 0, since: NOW, base: BASE, last: null });
  });

  it('plays no step while Auto-adjust is off, and keeps it for later', () => {
    const off = setEnabled(at(2), false, NOW);
    expect(stepFor(off, 'blitz')).toBe(0);
    expect(stepFor(setEnabled(off, true, NOW), 'blitz')).toBe(2);
    expect(stepFor(at(2), 'rapid')).toBe(0);
  });
});

describe('the multipliers', () => {
  const model: BotModel = {
    book: null,
    meanLoss: 2,
    blunderThreshold: 15,
    blunderRate: (phase) => (phase === 'opening' ? 0.02 : 0.08),
    blunderLosses: [20, 30],
    maxLoss: 40,
    pieces: { q: 1 },
  };

  it('keeps STEP_SIZE as the one scale: ±30% at the limit', () => {
    expect(STEP_SIZE).toBe(0.1);
    expect(multiplier(MAX_STEPS)).toBeCloseTo(0.7);
    expect(multiplier(-MAX_STEPS)).toBeCloseTo(1.3);
  });

  it('scales the everyday loss and the blunder chance only', () => {
    const stronger = adjustModel(model, 1);
    expect(stronger.meanLoss).toBeCloseTo(1.8);
    expect(stronger.blunderRate('middlegame', 'over60')).toBeCloseTo(0.072);
    expect(stronger.blunderLosses).toBe(model.blunderLosses);
    expect(stronger.maxLoss).toBe(40);
    expect(adjustModel(model, 0)).toBe(model);
  });

  it('snapshots the average blunder chance over the 12 cells', () => {
    // opening 0.02 in 4 cells, middlegame and endgame 0.08 in 8.
    expect(baseOf(model, 'phase').rate).toBeCloseTo((4 * 0.02 + 8 * 0.08) / 12);
  });
});

describe('parseAdjustment', () => {
  it('gives a fresh one for anything malformed or of another account', () => {
    expect(parseAdjustment(null, OWNER)).toEqual(emptyAdjustment(OWNER));
    expect(parseAdjustment({ version: 2 }, OWNER)).toEqual(emptyAdjustment(OWNER));
    expect(parseAdjustment(at(1), 'lichess:another')).toEqual(emptyAdjustment('lichess:another'));
  });

  it('keeps a stored one and drops a bucket out of range', () => {
    const stored = { ...at(2), byBucket: { ...at(2).byBucket, rapid: { step: 9, since: null } } };
    expect(parseAdjustment(JSON.parse(JSON.stringify(stored)), OWNER)).toEqual(at(2));
  });
});

describe('real Serious games (fixtures/mirror-m6)', () => {
  const text = readFileSync(
    new URL('../../../fixtures/mirror-m6/serious-games.pgn', import.meta.url),
    'utf8',
  );
  // Read with the app's own importer, as the review screen opens them.
  const records = text
    .split(/\n\n(?=\[Event )/)
    .map((pgn) => gameFromPgn(pgn))
    .filter((r) => r !== null);

  /** What the play screen would have saved for the human side of a recorded Mirror game. */
  const counted = (record: (typeof records)[number]): CountedGame => {
    const color = record.white.name.startsWith('Mirror of ') ? 'black' : 'white';
    const won = record.result === (color === 'white' ? '1-0' : '0-1');
    return {
      mode: /Serious/.test(record.pgn) ? 'serious' : 'practice',
      owner: OWNER,
      level: null,
      outcome: record.result === '1/2-1/2' ? 'draw' : won ? 'win' : 'loss',
      playedAt: record.playedAt!,
      bucket: tcBucketOfGame(record)!,
      step: 0,
    };
  };

  it('maps the owner’s 3+0 loss to 0 points in blitz and the friend’s 10+0 win to 1 in rapid', () => {
    expect(records).toHaveLength(2);
    const [loss, win] = records.map(counted);
    expect(loss).toMatchObject({ mode: 'serious', bucket: 'blitz', outcome: 'loss' });
    expect(tally([loss!]).halfPoints).toBe(0);
    expect(win).toMatchObject({ mode: 'serious', bucket: 'rapid', outcome: 'win' });
    expect(tally([win!]).halfPoints).toBe(2);
    expect(windowOf(emptyAdjustment(OWNER), [loss!, win!], 'blitz')).toEqual([loss]);
    expect(windowOf(emptyAdjustment(OWNER), [loss!, win!], 'rapid')).toEqual([win]);
  });
});
