/**
 * Mirror mode M3: the BotModel the picker plays from.
 *
 * - `modelFromProfile`: the user's mirror. The blunder rate is read at the detail the tier allows
 *   (rough/overall: all moves pooled; phase: per phase; phase-clock: per cell), always shrunk
 *   towards the prior of the same cell. With fewer than MIN_OWN_BLUNDERS real blunders the size of
 *   the bot's blunders comes from the user's rating band instead of their own few.
 * - `modelForLevel`: no account, or no analysed game: the prior band of a chosen rating is the whole
 *   error model. The levels are the prior bands (docs/sources/mirror.md): never UCI_LimitStrength
 *   or Skill Level. A level is never adjusted (M6): "1500" keeps meaning the 1500 band.
 * - M6: the user's mirror takes the step of Serious games (adjust.ts) on top of what it was built to.
 */
import { adjustModel } from './adjust';
import type { Book } from './book';
import { CLOCK_BUCKETS, type ClockBucket } from './clock';
import { SHRINK_M, BLUNDER_THRESHOLD } from './errorModel';
import { PHASES, type Phase } from './phase';
import type { BotModel } from './picker';
import { bandFor, priorOf, trendScale, type PriorBand, type PriorFile } from './prior';
import type { MirrorProfile } from './profile';
import { priorRating } from './ratingScale';
import type { TcBucket } from './timeBucket';

export const MIN_OWN_BLUNDERS = 5;

/** The ratings offered when there is no mirror; one in each prior band. */
export const LEVELS = [800, 1100, 1300, 1500, 1700, 1900, 2100, 2300, 2500, 2700] as const;

/**
 * From this rating (Lichess scale), a bot with no blunders of the user's own never gives material
 * away in any phase; below it, only in the opening (owner, 2026-11-27, F3 answer 2a).
 */
export const STRONG_RATING = 2300;

/** The blunder sizes and cap of each phase of a band that has its own (F2). */
function phaseLosses(band: PriorBand): BotModel['phaseLosses'] {
  const out: NonNullable<BotModel['phaseLosses']> = {};
  for (const phase of PHASES) {
    const q = band.phaseLossQuantiles?.[phase];
    if (q) out[phase] = { losses: q.slice(0, -1), cap: q[q.length - 1]! };
  }
  return out;
}

/** F3: never give material away in the opening, or anywhere for a strong rating. */
function noFreeMaterial(rating: number | null): (phase: Phase) => boolean {
  return (phase) => phase === 'opening' || (rating ?? 0) >= STRONG_RATING;
}

function bandLosses(band: PriorBand): { losses: number[]; cap: number } {
  const quantiles = band.blunderLossQuantiles;
  return { losses: quantiles.slice(0, -1), cap: quantiles[quantiles.length - 1]! };
}

export function modelForLevel(
  prior: PriorFile,
  rating: number,
  book: Book | null = null,
): BotModel {
  const band = bandFor(prior, rating);
  // Past the top band, fewer and smaller everyday losses too (F1, F4: close to the engine; est.).
  const scale = trendScale(prior, rating);
  const { losses, cap } = bandLosses(band);
  return {
    book: book ? { bucket: null, all: book } : null,
    meanLoss: band.meanLoss * scale,
    blunderThreshold: prior.blunderThreshold,
    blunderRate: priorOf(band, scale),
    blunderLosses: losses,
    maxLoss: cap,
    pieces: {},
    phaseLosses: phaseLosses(band),
    noFreeMaterial: noFreeMaterial(rating),
  };
}

/** The profile's rating on the Lichess scale of the prior (F0): Chess.com ratings converted. */
export function profileRating(profile: MirrorProfile): number | null {
  const site = profile.owner.startsWith('chesscom:') ? 'chesscom' : 'lichess';
  return priorRating(site, profile.currentRating, profile.confidence.mostCommonBucket);
}

/** The user's mirror, at `step` of M6 (0: as built from the games). */
export function modelFromProfile(
  profile: MirrorProfile,
  prior: PriorFile,
  bucket: TcBucket | null,
  step = 0,
): BotModel {
  return adjustModel(builtModel(profile, prior, bucket), step);
}

function builtModel(profile: MirrorProfile, prior: PriorFile, bucket: TcBucket | null): BotModel {
  const bucketBook = bucket ? (profile.book.byBucket[bucket] ?? null) : null;
  const book = { bucket: bucketBook, all: profile.book.all };
  const error = profile.error;
  if (!error) {
    return { ...modelForLevel(prior, profileRating(profile) ?? 1500), book };
  }
  const rating = profileRating(profile);
  const band = bandFor(prior, rating);
  const cellPrior = priorOf(band, trendScale(prior, rating));
  const tier = profile.confidence.tier;
  const blunderRate = (phase: Phase, clock: ClockBucket): number => {
    const cells =
      tier === 'phase-clock'
        ? [error.rates[phase][clock]]
        : tier === 'phase'
          ? CLOCK_BUCKETS.map((c) => error.rates[phase][c])
          : PHASES.flatMap((p) => CLOCK_BUCKETS.map((c) => error.rates[p][c]));
    const blunders = cells.reduce((sum, cell) => sum + cell.blunders, 0);
    const moves = cells.reduce((sum, cell) => sum + cell.moves, 0);
    return (blunders + SHRINK_M * cellPrior(phase, clock)) / (moves + SHRINK_M);
  };
  // The bot only plays blunders a quick look does not see (owner, 2026-11-28): their sizes are the
  // user's hard-to-see ones, and the cap the largest of those.
  const own = error.hardLosses.length >= MIN_OWN_BLUNDERS;
  const fromBand = bandLosses(band);
  return {
    book,
    meanLoss: error.meanLoss,
    blunderThreshold: error.blunderThreshold ?? BLUNDER_THRESHOLD,
    blunderRate,
    blunderLosses: own ? error.hardLosses : fromBand.losses,
    maxLoss: own ? error.hardLosses.at(-1)! : Math.max(error.maxLoss, fromBand.cap),
    pieces: error.pieces,
    // With fewer than MIN_OWN_BLUNDERS of the user's own, the table's sizes per phase and no free
    // material (F2, F3); with enough, the user's own behaviour as it is (owner, 2026-11-27, C).
    ...(own ? {} : { phaseLosses: phaseLosses(band), noFreeMaterial: noFreeMaterial(rating) }),
  };
}
