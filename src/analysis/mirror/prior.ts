/**
 * The prior for mirror mode: how often players of a rating band blunder, per phase and clock
 * bucket, and their mean loss on other moves. From a small sample of real Lichess games that carry
 * Lichess's own evaluations (CC0), made by scripts/mirror-prior.script.ts; counts per band are in
 * prior.json and docs/sources/mirror.md.
 *
 * Used twice: as the prior of the shrinkage in the user's error model, and as the whole error model
 * of the "level" bot for users without an account or analysed games.
 */
import type { ClockBucket } from './clock';
import type { Phase } from './phase';
import type { Prior } from './errorModel';

/** Rating bands of the prior: [from, to). */
export const PRIOR_BANDS: ReadonlyArray<{ from: number; to: number }> = [
  { from: 0, to: 1000 },
  { from: 1000, to: 1200 },
  { from: 1200, to: 1400 },
  { from: 1400, to: 1600 },
  { from: 1600, to: 1800 },
  { from: 1800, to: 2000 },
  { from: 2000, to: 2200 },
  // The top split in three (owner, 2026-11-27, F1): strong players were all one band.
  { from: 2200, to: 2400 },
  { from: 2400, to: 2600 },
  { from: 2600, to: 4000 },
];

/** A cell with fewer moves than this borrows the band's rate for that phase, then the band's. */
export const MIN_CELL_MOVES = 200;

export interface PriorBand {
  from: number;
  to: number;
  games: number;
  sides: number;
  moves: number;
  blunders: number;
  /** Win% lost by the blunders of the band at each of BLUNDER_LOSS_QUANTILES. */
  blunderLossQuantiles: number[];
  /**
   * The same quantiles per phase (F2): a strong player's opening blunders are smaller. Null for a
   * phase with fewer than MIN_PHASE_BLUNDERS blunders in the band.
   */
  phaseLossQuantiles?: Record<Phase, number[] | null>;
  meanLoss: number;
  cells: Record<Phase, Record<ClockBucket, { blunders: number; moves: number }>>;
}

/** Fewer blunders than this in a phase of a band: no quantiles of its own for that phase. */
export const MIN_PHASE_BLUNDERS = 30;

/** The quantiles of blunder losses kept per band; the last is the "no free queen" cap. */
export const BLUNDER_LOSS_QUANTILES = [0.1, 0.25, 0.5, 0.75, 0.9, 0.99] as const;

export interface PriorFile {
  generatedFrom: string;
  generatedAt: string;
  compressedMegabytesRead: number;
  gamesScanned: number;
  rejected: Record<string, number>;
  blunderThreshold: number;
  bands: PriorBand[];
}

/** The rating read for an unknown one: the band it always was, 1600-1800 (est.). */
export const UNKNOWN_RATING = 1700;

/** The band a rating falls in; that of UNKNOWN_RATING for an unknown or impossible rating. */
export function bandFor(file: PriorFile, rating: number | null): PriorBand {
  const find = (r: number) => file.bands.find((band) => r >= band.from && r < band.to);
  return (rating === null ? undefined : find(rating)) ?? find(UNKNOWN_RATING) ?? file.bands[0]!;
}

/**
 * The prior rate of each cell of a band, falling back to the phase, then the whole band; times
 * `scale` (`trendScale`, 1 inside the table).
 */
export function priorOf(band: PriorBand, scale = 1): Prior {
  const whole = band.moves === 0 ? 0 : band.blunders / band.moves;
  return (phase: Phase, clock: ClockBucket) => {
    const cell = band.cells[phase][clock];
    if (cell.moves >= MIN_CELL_MOVES) return (scale * cell.blunders) / cell.moves;
    const row = Object.values(band.cells[phase]);
    const moves = row.reduce((sum, c) => sum + c.moves, 0);
    if (moves >= MIN_CELL_MOVES)
      return (scale * row.reduce((sum, c) => sum + c.blunders, 0)) / moves;
    return scale * whole;
  };
}

/** Bands with at least this many player sides take part in the trend past the top (est.). */
export const TREND_MIN_SIDES = 100;
/** Past the top band, rates never fall below this share of the top band's (est.). */
export const TREND_FLOOR = 0.25;

/** The rating a band stands for: its middle, or 100 over its start for the open top (est.). */
function bandMiddle(band: PriorBand): number {
  return band.to - band.from > 400 ? band.from + 100 : (band.from + band.to) / 2;
}

/**
 * Past the top band (owner, 2026-11-27, F1): how much less a rating blunders than the top band's
 * players, following the bands' own trend, a straight line through the log of each band's blunder
 * rate against its rating (least squares), never below TREND_FLOOR. 1 at or below the top band's
 * rating, and when the bands do not fall with rating. An estimate (est.), docs/sources/mirror.md.
 */
export function trendScale(file: PriorFile, rating: number | null): number {
  const top = file.bands[file.bands.length - 1]!;
  const from = bandMiddle(top);
  if (rating === null || rating <= from) return 1;
  const points = file.bands
    .filter((b) => b.sides >= TREND_MIN_SIDES && b.blunders > 0)
    .map((b) => [bandMiddle(b), Math.log(b.blunders / b.moves)] as const);
  if (points.length < 2) return 1;
  const mx = points.reduce((s, [x]) => s + x, 0) / points.length;
  const my = points.reduce((s, [, y]) => s + y, 0) / points.length;
  const slope =
    points.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0) /
    points.reduce((s, [x]) => s + (x - mx) ** 2, 0);
  if (!(slope < 0)) return 1;
  return Math.max(TREND_FLOOR, Math.exp(slope * (rating - from)));
}
