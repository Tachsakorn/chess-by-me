/**
 * Mirror mode M6 (docs/mirror-m6-plan.md): the Mirror is nudged after Serious games against it.
 *
 * - One `step` per account and time-control bucket, in [-MAX_STEPS, MAX_STEPS]; + = stronger.
 *   The bot's everyday loss (the picker's target mean loss, so its T) and its blunder chance h are
 *   both scaled by m(step) = 1 - STEP_SIZE x step. Nothing else of the model changes: the quick
 *   look, no free material, blunder sizes and the blunder debt stay as they are (plan section 3).
 * - Blocks of WINDOW Serious games against the user's own Mirror at the current step (owner,
 *   2026-11-29, Q1): score above HIGH% -> one step stronger, below LOW% -> one step weaker; then the
 *   block starts empty either way. Exactly HIGH% or LOW% changes nothing (half-points, integers).
 * - When the Mirror is rebuilt into a rather different bot, the count starts again and the step is
 *   kept (owner, 2026-11-29, Q2).
 *
 * Pure: storage is in src/data/local.ts, the wiring in src/ui/mirror/.
 */
import { CLOCK_BUCKETS } from './clock';
import { PHASES } from './phase';
import type { BotModel } from './picker';
import type { Tier } from './profile';
import { TC_BUCKETS, type TcBucket } from './timeBucket';

/** How much one step scales the everyday loss and the blunder chance (est.). */
export const STEP_SIZE = 0.1;
/** Steps either way at most: ±30% with STEP_SIZE (est.). */
export const MAX_STEPS = 3;
/** Serious games in a block. */
export const WINDOW = 10;
/** Score above this percentage: the Mirror is too weak. */
export const HIGH = 65;
/** Score below this percentage: the Mirror is too strong. */
export const LOW = 35;
/** A rebuilt Mirror whose mean loss or blunder chance moved more than this is another bot (est.). */
export const BASE_CHANGE = 0.25;

export type Outcome = 'win' | 'loss' | 'draw';
export type Direction = 'stronger' | 'weaker';

/** What M6 reads of a saved Mirror game (src/ui/mirror/mirrorGames.ts writes them). */
export interface CountedGame {
  mode: 'practice' | 'serious';
  /** The mirrored account; null for a level bot. */
  owner: string | null;
  level: number | null;
  outcome: Outcome;
  /** ISO UTC, when the game started. */
  playedAt: string;
  /** Missing on games saved before M6: those never count. */
  bucket?: TcBucket;
  /** The step the bot played at. */
  step?: number;
}

/** The Mirror before any step, to tell whether a rebuild made it another bot. */
export interface BaseSnapshot {
  tier: Tier;
  meanLoss: number;
  /** Average blunder chance over all phase x clock cells. */
  rate: number;
}

export interface LastChange {
  /** ISO UTC. */
  at: string;
  wins: number;
  draws: number;
  losses: number;
  direction: Direction;
}

export interface BucketAdjust {
  step: number;
  /** ISO UTC: only games started after this count; null: every game of the M6 era. */
  since: string | null;
  base: BaseSnapshot | null;
  last: LastChange | null;
}

export interface MirrorAdjustment {
  version: 1;
  owner: string;
  /** The Auto-adjust switch. Off: nothing counts and the step is not played. */
  enabled: boolean;
  /** ISO UTC of the last time the switch was turned on: games before it don't count. */
  enabledAt: string | null;
  byBucket: Partial<Record<TcBucket, BucketAdjust>>;
}

export function emptyAdjustment(owner: string): MirrorAdjustment {
  return { version: 1, owner, enabled: true, enabledAt: null, byBucket: {} };
}

const isIso = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const TIERS: readonly Tier[] = ['rough', 'overall', 'phase', 'phase-clock'];

function parseBase(v: unknown): BaseSnapshot | null {
  if (!v || typeof v !== 'object') return null;
  const b = v as BaseSnapshot;
  return TIERS.includes(b.tier) && isNumber(b.meanLoss) && isNumber(b.rate)
    ? { tier: b.tier, meanLoss: b.meanLoss, rate: b.rate }
    : null;
}

function parseLast(v: unknown): LastChange | null {
  if (!v || typeof v !== 'object') return null;
  const l = v as LastChange;
  const counts = [l.wins, l.draws, l.losses];
  return isIso(l.at) &&
    counts.every((n) => Number.isInteger(n) && n >= 0) &&
    (l.direction === 'stronger' || l.direction === 'weaker')
    ? { at: l.at, wins: l.wins, draws: l.draws, losses: l.losses, direction: l.direction }
    : null;
}

/** A stored adjustment of `owner`; anything else (missing, malformed, another owner): a fresh one. */
export function parseAdjustment(value: unknown, owner: string): MirrorAdjustment {
  const fresh = emptyAdjustment(owner);
  if (!value || typeof value !== 'object') return fresh;
  const v = value as Partial<MirrorAdjustment>;
  if (v.version !== 1 || v.owner !== owner || typeof v.enabled !== 'boolean') return fresh;
  const byBucket: MirrorAdjustment['byBucket'] = {};
  for (const bucket of TC_BUCKETS) {
    const b = (v.byBucket as Record<string, unknown> | undefined)?.[bucket] as
      Partial<BucketAdjust> | undefined;
    if (!b || !Number.isInteger(b.step) || Math.abs(b.step!) > MAX_STEPS) continue;
    byBucket[bucket] = {
      step: b.step!,
      since: isIso(b.since) ? b.since : null,
      base: parseBase(b.base),
      last: parseLast(b.last),
    };
  }
  return {
    version: 1,
    owner,
    enabled: v.enabled,
    enabledAt: isIso(v.enabledAt) ? v.enabledAt : null,
    byBucket,
  };
}

/** The factor on the everyday loss and the blunder chance at `step`. */
export function multiplier(step: number): number {
  return 1 - STEP_SIZE * step;
}

/** The same model with its everyday loss and blunder chance scaled; every other field as it is. */
export function adjustModel(model: BotModel, step: number): BotModel {
  if (step === 0) return model;
  const m = multiplier(step);
  return {
    ...model,
    meanLoss: model.meanLoss * m,
    blunderRate: (phase, clock) => model.blunderRate(phase, clock) * m,
  };
}

/** The step the bot plays at in `bucket`: 0 when Auto-adjust is off. */
export function stepFor(adjust: MirrorAdjustment, bucket: TcBucket): number {
  return adjust.enabled ? (adjust.byBucket[bucket]?.step ?? 0) : 0;
}

/** The snapshot of an unadjusted model. */
export function baseOf(model: BotModel, tier: Tier): BaseSnapshot {
  let total = 0;
  for (const phase of PHASES)
    for (const clock of CLOCK_BUCKETS) total += model.blunderRate(phase, clock);
  return { tier, meanLoss: model.meanLoss, rate: total / (PHASES.length * CLOCK_BUCKETS.length) };
}

const moved = (before: number, after: number) =>
  before === 0 ? after !== 0 : Math.abs(after / before - 1) > BASE_CHANGE;

/** Whether a rebuilt Mirror is another bot: another tier, or a big move in loss or blunder chance. */
export function baseChanged(before: BaseSnapshot, after: BaseSnapshot): boolean {
  return (
    before.tier !== after.tier ||
    moved(before.meanLoss, after.meanLoss) ||
    moved(before.rate, after.rate)
  );
}

export interface Tally {
  wins: number;
  draws: number;
  losses: number;
  /** 2 x wins + draws. */
  halfPoints: number;
}

export function tally(games: readonly Pick<CountedGame, 'outcome'>[]): Tally {
  const wins = games.filter((g) => g.outcome === 'win').length;
  const draws = games.filter((g) => g.outcome === 'draw').length;
  return { wins, draws, losses: games.length - wins - draws, halfPoints: 2 * wins + draws };
}

/** Which way a block of `games` games scoring `halfPoints` moves the Mirror; null: neither. */
export function verdict(halfPoints: number, games: number): Direction | null {
  if (halfPoints * 100 > HIGH * 2 * games) return 'stronger';
  if (halfPoints * 100 < LOW * 2 * games) return 'weaker';
  return null;
}

const later = (a: string | null, b: string | null) =>
  a === null ? b : b === null || a > b ? a : b;

/** The games of the current block of `bucket`, oldest first. */
export function windowOf(
  adjust: MirrorAdjustment,
  games: readonly CountedGame[],
  bucket: TcBucket,
): CountedGame[] {
  if (!adjust.enabled) return [];
  const state = adjust.byBucket[bucket];
  const step = state?.step ?? 0;
  const from = later(state?.since ?? null, adjust.enabledAt);
  return games
    .filter(
      (g) =>
        g.mode === 'serious' &&
        g.level === null &&
        g.owner === adjust.owner &&
        g.bucket === bucket &&
        g.step === step &&
        (from === null || g.playedAt > from),
    )
    .sort((a, b) => (a.playedAt < b.playedAt ? -1 : a.playedAt > b.playedAt ? 1 : 0));
}

const withBucket = (
  adjust: MirrorAdjustment,
  bucket: TcBucket,
  state: BucketAdjust,
): MirrorAdjustment => ({ ...adjust, byBucket: { ...adjust.byBucket, [bucket]: state } });

/**
 * The adjustment after looking at `bucket` again (after a Serious game, or when the Mirror is
 * loaded): a rebuild into another bot restarts the count, keeping the step; a full block moves the
 * step one way or not, then starts empty. `base` is the unadjusted Mirror now.
 */
export function nextAdjustment(
  adjust: MirrorAdjustment,
  games: readonly CountedGame[],
  bucket: TcBucket,
  base: BaseSnapshot,
  nowIso: string,
): MirrorAdjustment {
  if (!adjust.enabled) return adjust;
  let state: BucketAdjust = adjust.byBucket[bucket] ?? {
    step: 0,
    since: null,
    base: null,
    last: null,
  };
  if (state.base === null) state = { ...state, base };
  else if (baseChanged(state.base, base)) {
    return withBucket(adjust, bucket, { ...state, since: nowIso, base });
  }
  const block = windowOf(withBucket(adjust, bucket, state), games, bucket).slice(0, WINDOW);
  if (block.length < WINDOW) return withBucket(adjust, bucket, state);
  const counts = tally(block);
  const direction = verdict(counts.halfPoints, WINDOW);
  const step = Math.max(
    -MAX_STEPS,
    Math.min(
      MAX_STEPS,
      state.step + (direction === 'stronger' ? 1 : direction === 'weaker' ? -1 : 0),
    ),
  );
  const last =
    direction !== null && step !== state.step
      ? { at: nowIso, wins: counts.wins, draws: counts.draws, losses: counts.losses, direction }
      : state.last;
  return withBucket(adjust, bucket, { step, since: nowIso, base, last });
}

/** Reset adjustment: back to the Mirror as built, the count starting again. */
export function resetBucket(
  adjust: MirrorAdjustment,
  bucket: TcBucket,
  nowIso: string,
): MirrorAdjustment {
  const base = adjust.byBucket[bucket]?.base ?? null;
  return withBucket(adjust, bucket, { step: 0, since: nowIso, base, last: null });
}

/** The Auto-adjust switch. Turned on, only games from now on count. */
export function setEnabled(
  adjust: MirrorAdjustment,
  enabled: boolean,
  nowIso: string,
): MirrorAdjustment {
  if (adjust.enabled === enabled) return adjust;
  return { ...adjust, enabled, enabledAt: enabled ? nowIso : adjust.enabledAt };
}
