import type { AnalysisOptions } from '@/contract';

/**
 * The analysis setting of the app (owner, 2026-11-14): Stockfish 17.1 lite,
 * depth 18, no Lichess cloud eval, the same on every device. The measurements
 * behind it are in docs/BENCHMARKS.md. Since 1.1 the user may pick another depth
 * in Settings (14 to 22, src/ui/app/analysisDepth.ts); 18 stays the default.
 */
export const APP_ANALYSIS_OPTIONS: AnalysisOptions = Object.freeze({
  engine: 'lite',
  depth: 18,
  // Must stay false (security audit 2026-11-29, S-04, settings.test.ts): cloud eval sends every
  // position to Lichess, including pasted and Mirror games that exist only on the device, which
  // breaks the promise that games stay in the browser. Only the owner may change this, together
  // with the Privacy page.
  useCloudEval: false,
});
