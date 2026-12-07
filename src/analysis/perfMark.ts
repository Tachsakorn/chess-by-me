/**
 * Named moments on the browser's performance timeline (R1, 2026-12-07): where the first result
 * of an analysis spends its time, from the tap on a game to the first move label. Read by
 * scripts/time-first-result.mjs, or by anyone in the browser's developer tools
 * (`performance.getEntriesByType('mark')`). A mark costs next to nothing, shows nothing and
 * leaves the device with nothing; outside a browser (tests, Node scripts) it does nothing. Only
 * the latest mark of each name is kept, so a long session does not pile them up (one is set per
 * search); to see every one, watch with a `PerformanceObserver`.
 *
 * Names: `cbm:enqueue`, `cbm:started`, `cbm:opening`, `cbm:book`, `cbm:engine-file`,
 * `cbm:engine-started`, `cbm:search` (each finished engine search), `cbm:first-position`,
 * `cbm:first-move`.
 */
export function perfMark(name: string): void {
  if (typeof performance === 'undefined' || typeof performance.mark !== 'function') return;
  try {
    performance.clearMarks(name);
    performance.mark(name);
  } catch {
    // A timeline that refuses a mark is no reason to stop an analysis.
  }
}
