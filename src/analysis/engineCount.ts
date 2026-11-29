/**
 * How many engines analyse a game at once (speed round, owner 2026-11-15): one per processor core
 * but one, at most four, at least one. Single-threaded engines only: a multi-threaded Stockfish
 * does not give the same result twice.
 *
 * Each engine holds about 60 MB (Stockfish 17.1 lite's WebAssembly memory, the same whatever its
 * hash; measured in Node, docs/BENCHMARKS.md). On a device that reports 2 GB of memory or less
 * (`navigator.deviceMemory`, Chrome only) at most two run.
 *
 * A computer that reports at least 8 GB and 12 threads may use up to eight (owner, 2026-11-28,
 * perf round): only Chromium (Chrome, Edge) reports memory, so phones on Safari, iPads, Safari and
 * Firefox keep to four, and so does an eight-core phone. The result does not depend on the number.
 */
export const MAX_ENGINES = 4;
export const LOW_MEMORY_GB = 2;
export const LOW_MEMORY_MAX_ENGINES = 2;
export const BIG_MACHINE_MAX_ENGINES = 8;
export const BIG_MACHINE_MEMORY_GB = 8;
export const BIG_MACHINE_THREADS = 12;

export function engineCount(cores: number | undefined, memoryGb?: number): number {
  const big =
    cores !== undefined &&
    cores >= BIG_MACHINE_THREADS &&
    memoryGb !== undefined &&
    memoryGb >= BIG_MACHINE_MEMORY_GB;
  const cap = big ? BIG_MACHINE_MAX_ENGINES : MAX_ENGINES;
  const byCores = Math.min(cap, Math.max(1, Math.floor((cores ?? 2) - 1)));
  if (memoryGb !== undefined && memoryGb <= LOW_MEMORY_GB) {
    return Math.min(byCores, LOW_MEMORY_MAX_ENGINES);
  }
  return byCores;
}

/**
 * The number of engines the game analysis uses on this device and browser (`engineCount` of what
 * the browser reports; 1 outside a browser).
 */
export function deviceEngineCount(): number {
  if (typeof navigator === 'undefined') return engineCount(undefined);
  // Chromium reports deviceMemory (GB, rounded down); other browsers leave it out.
  return engineCount(
    navigator.hardwareConcurrency,
    (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
  );
}
