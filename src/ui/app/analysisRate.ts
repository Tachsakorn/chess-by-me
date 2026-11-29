/**
 * How fast this device analyses a game (Analyse games on the Mirror page, 2026-11-28): every game
 * analysis that completes records its seconds per position, by engine count and depth, in the
 * device's storage. The Mirror page estimates a batch from the median of the last 20. The app kept
 * no timings before this, so a device starts with the defaults of `src/ui/mirror/analysePlan.ts`.
 */
import { local } from '@/data/local';

export const RATE_SAMPLES = 20;

export function rateKey(engines: number, depth: number): string {
  return `analysisRate:${engines}:${depth}`;
}

/** Seconds per position of one finished game; null when it cannot count. */
export function secondsPerPosition(elapsedMs: number, positions: number): number | null {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0 || positions <= 0) return null;
  return elapsedMs / 1000 / positions;
}

export function addSample(samples: readonly number[], value: number): number[] {
  return [...samples, value].slice(-RATE_SAMPLES);
}

export function median(samples: readonly number[]): number | null {
  if (samples.length === 0) return null;
  const sorted = [...samples].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

/** Records one finished game. A failure to store is not an error: the estimate stays as it was. */
export async function recordRate(
  engines: number,
  depth: number,
  elapsedMs: number,
  positions: number,
): Promise<void> {
  const rate = secondsPerPosition(elapsedMs, positions);
  if (rate === null) return;
  try {
    const key = rateKey(engines, depth);
    await local.setAnalysisRates(key, addSample(await local.getAnalysisRates(key), rate));
  } catch {
    // Nothing to do: the next game records again.
  }
}

/** The median seconds per position measured on this device; null before the first game. */
export async function measuredRate(engines: number, depth: number): Promise<number | null> {
  try {
    return median(await local.getAnalysisRates(rateKey(engines, depth)));
  } catch {
    return null;
  }
}
