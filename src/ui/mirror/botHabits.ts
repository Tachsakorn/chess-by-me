/**
 * The Mirror bot's habits during a game (1.4): how long it thinks, when it resigns, and whether it
 * takes a draw. Pure; the numbers marked (est.) are recorded in docs/sources/mirror.md.
 */
import { TIME_QUANTILES, type Behaviour } from '@/analysis/mirror/behaviour';
import type { Phase } from '@/analysis/mirror/phase';

/** Share of the clock per move without a habit for the phase (about 40 moves a game, est.). */
export const FALLBACK_SHARE = 0.025;
/** Bounds of one move's thinking time (est.). */
export const MIN_THINK_MS = 250;
export const MAX_THINK_MS = 30_000;
/** Win% below which the bot resigns when the user has no resigning habit (est.). */
export const FALLBACK_RESIGN_BELOW = 2;
/** The bot takes a draw at or below this win% (the brief: when the engine says it is equal, est.). */
export const DRAW_ACCEPT_AT_OR_BELOW = 55;

/** The share at probability `u`, straight between the kept quantiles, flat beyond them. */
export function shareAt(quantiles: readonly number[], u: number): number {
  const qs = TIME_QUANTILES;
  if (u <= qs[0]) return quantiles[0]!;
  for (let i = 1; i < qs.length; i++) {
    if (u <= qs[i]!) {
      const t = (u - qs[i - 1]!) / (qs[i]! - qs[i - 1]!);
      return quantiles[i - 1]! + t * (quantiles[i]! - quantiles[i - 1]!);
    }
  }
  return quantiles.at(-1)!;
}

export function thinkMs(input: {
  moveTime: Behaviour['moveTime'];
  phase: Phase;
  clockMs: number;
  random: () => number;
}): number {
  const quantiles = input.moveTime?.[input.phase];
  const share = quantiles ? shareAt(quantiles, input.random()) : FALLBACK_SHARE;
  const ms = Math.round(share * input.clockMs);
  return Math.max(MIN_THINK_MS, Math.min(ms, input.clockMs / 4, MAX_THINK_MS));
}

/** `win` is the bot's own win%, 0..100, after its best move. */
export function resignsAt(win: number, behaviour: Pick<Behaviour, 'resignBelow'>): boolean {
  return win < (behaviour.resignBelow ?? FALLBACK_RESIGN_BELOW);
}

export function acceptsDraw(win: number): boolean {
  return win <= DRAW_ACCEPT_AT_OR_BELOW;
}
