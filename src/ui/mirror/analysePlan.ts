/**
 * Analyse games on the Mirror page (owner, 2026-11-28; docs/mirror-analyse-plan.md): which games a
 * batch takes, the three buttons, and how long it should take. Pure.
 */
import type { GameRecord } from '@/contract';
import { tierFor, type Tier } from '@/analysis/mirror/profile';
import { tcBucketOfGame, type TcBucket } from '@/analysis/mirror/timeBucket';

/** 200 added by the owner (2026-11-28): the whole 200 games the app keeps. */
export const BATCH_SIZES = [15, 30, 100, 200] as const;

function mostPlayed(games: readonly GameRecord[]): TcBucket | null {
  const counts = new Map<TcBucket, number>();
  for (const game of games) {
    const bucket = tcBucketOfGame(game);
    if (bucket) counts.set(bucket, (counts.get(bucket) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/**
 * The games a batch analyses: not analysed yet, the account's most played time control first,
 * then the rest, each newest first (`games` comes newest first, as the app keeps them).
 */
export function pickGames(
  games: readonly GameRecord[],
  analysed: ReadonlySet<string>,
  count: number,
): GameRecord[] {
  const open = games.filter((game) => !analysed.has(game.id));
  const main = mostPlayed(games);
  const first = open.filter((game) => main !== null && tcBucketOfGame(game) === main);
  const rest = open.filter((game) => !(main !== null && tcBucketOfGame(game) === main));
  return [...first, ...rest].slice(0, count);
}

export interface BatchButton {
  /** The size on the button when enough games are left. */
  size: number;
  /** How many games tapping it analyses. */
  count: number;
  /** True for the button that analyses all that is left ("12 left"). */
  left: boolean;
  enabled: boolean;
}

/**
 * Owner Q1: the first size over what is left analyses what is left; larger ones are disabled. When
 * a size is exactly what is left, that button already does it and no "left" button is added.
 */
export function batchButtons(available: number): BatchButton[] {
  let offeredLeft = (BATCH_SIZES as readonly number[]).includes(available);
  return BATCH_SIZES.map((size) => {
    if (size <= available) return { size, count: size, left: false, enabled: true };
    if (!offeredLeft && available > 0) {
      offeredLeft = true;
      return { size, count: available, left: true, enabled: true };
    }
    return { size, count: size, left: false, enabled: false };
  });
}

/** What the Mirror would be after a batch (owner, 2026-11-28). */
export interface Outcome {
  /** Analysed games once the batch is done: now + min(count, available). */
  resulting: number;
  tier: Tier;
  /** The batch moves the Mirror to another tier. */
  changes: boolean;
  /** When it does not: the smallest batch that would, from the buttons; null when none can. */
  next: number | null;
}

const ORDER: readonly Tier[] = ['rough', 'overall', 'phase', 'phase-clock'];

/** `analysedNow` games analysed, a batch of `count` with `available` games not analysed yet. */
export function outcomeOf(analysedNow: number, count: number, available: number): Outcome {
  const resulting = analysedNow + Math.min(count, available);
  const now = tierFor(analysedNow);
  const tier = tierFor(resulting);
  const changes = tier !== now;
  const next = changes
    ? null
    : (batchButtons(available).find(
        (button) =>
          button.enabled &&
          ORDER.indexOf(tierFor(analysedNow + Math.min(button.count, available))) >
            ORDER.indexOf(now),
      )?.count ?? null);
  return { resulting, tier, changes, next };
}

/** Every position of the games: the start and the one after each move. */
export function positionsOf(games: readonly Pick<GameRecord, 'moves'>[]): number {
  return games.reduce((sum, game) => sum + game.moves.length + 1, 0);
}

/**
 * Seconds per position before this device has measured itself. Measured in Edge on the owner's
 * laptop (docs/perf-analysis.md): 0.135 s with 8 engines, 0.25 s with 4, rounded up; phones and
 * tablets 0.8 s (owner Q3, from BENCHMARKS run 4: 100-140 s a game on one engine). Depths 20 and 22
 * as measured (BENCHMARKS run 7: 2.2 and 4.6 times 18); 14 and 16 were not measured and count as 18.
 */
export function defaultRate(engines: number, phone: boolean, depth: number): number {
  const base = phone ? 0.8 : engines >= 8 ? 0.14 : (0.26 * 4) / Math.max(1, Math.min(4, engines));
  const byDepth = depth >= 22 ? 4.6 : depth >= 20 ? 2.2 : 1;
  return base * byDepth;
}

export function estimateSeconds(positions: number, secondsPerPosition: number): number {
  return positions * secondsPerPosition;
}

/** During a batch: the rate of this batch once a game is done, else the estimate's. */
export function timeLeftSeconds(
  positionsLeft: number,
  batchRate: number | null,
  estimateRate: number,
): number {
  return positionsLeft * (batchRate ?? estimateRate);
}

/** At least a minute; to the minute under 10 min, to 5 min under an hour, to 10 min above. */
export function friendlyDuration(seconds: number): { hours: number; minutes: number } {
  const minutes = Math.max(1, seconds / 60);
  const step = minutes < 10 ? 1 : minutes < 60 ? 5 : 10;
  const rounded = Math.max(1, Math.round(minutes / step) * step);
  return { hours: Math.floor(rounded / 60), minutes: rounded % 60 };
}

/**
 * A phone or a tablet: what the browser says (`navigator.userAgentData.mobile`, Chromium), else a
 * touch screen with no fine pointer (an iPad reports itself as a Mac).
 */
export function isPhoneOrTablet(device: {
  mobile?: boolean;
  touch: boolean;
  finePointer: boolean;
}): boolean {
  if (device.mobile !== undefined) return device.mobile;
  return device.touch && !device.finePointer;
}
