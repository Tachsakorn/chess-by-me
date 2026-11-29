import { describe, expect, it } from 'vitest';
import { CLOCK_BUCKETS } from './clock';
import { PHASES } from './phase';
import { bandFor, priorOf, PRIOR_BANDS, type PriorBand, type PriorFile } from './prior';
import realPrior from './prior.json';

function band(
  from: number,
  to: number,
  fill: (phase: string, clock: string) => [number, number],
): PriorBand {
  const cells = Object.fromEntries(
    PHASES.map((phase) => [
      phase,
      Object.fromEntries(
        CLOCK_BUCKETS.map((clock) => {
          const [blunders, moves] = fill(phase, clock);
          return [clock, { blunders, moves }];
        }),
      ),
    ]),
  ) as PriorBand['cells'];
  const all = PHASES.flatMap((p) => CLOCK_BUCKETS.map((c) => cells[p][c]));
  return {
    from,
    to,
    games: 0,
    sides: 0,
    moves: all.reduce((s, c) => s + c.moves, 0),
    blunders: all.reduce((s, c) => s + c.blunders, 0),
    blunderLossQuantiles: [16, 19, 26, 38, 52, 88],
    meanLoss: 3,
    cells,
  };
}

describe('priorOf', () => {
  it('uses a cell with enough moves as it is', () => {
    const prior = priorOf(band(0, 1, () => [20, 400]));
    expect(prior('middlegame', 'over60')).toBe(0.05);
  });

  it('borrows the phase, then the whole band, for thin cells', () => {
    const b = band(0, 1, (phase, clock) =>
      phase === 'endgame' ? [1, 10] : clock === 'over60' ? [30, 300] : [0, 0],
    );
    const prior = priorOf(b);
    expect(prior('opening', 'under20')).toBe(0.1); // the opening row: 30 / 300
    expect(prior('endgame', 'under20')).toBe(b.blunders / b.moves); // endgame row is thin too
  });
});

describe('bandFor', () => {
  const file = { bands: PRIOR_BANDS.map((b) => band(b.from, b.to, () => [0, 0])) } as PriorFile;

  it('finds the band of a rating and takes the middle band for an unknown one', () => {
    expect(bandFor(file, 1450).from).toBe(1400);
    expect(bandFor(file, 2900).from).toBe(2600);
    expect(bandFor(file, null).from).toBe(1600);
  });
});

describe('prior.json (real Lichess sample)', () => {
  const file = realPrior as PriorFile;

  it('has every band, each with real games, and lower ratings blunder more', () => {
    expect(file.bands.map((b) => b.from)).toEqual(PRIOR_BANDS.map((b) => b.from));
    for (const b of file.bands) expect(b.games).toBeGreaterThan(50);
    const rate = (b: PriorBand) => b.blunders / b.moves;
    expect(rate(file.bands[0]!)).toBeGreaterThan(rate(file.bands[file.bands.length - 1]!));
  });
});
