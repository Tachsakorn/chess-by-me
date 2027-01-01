/**
 * BROWSER ONLY: `analyzeGame` wired to the real engine in a Web Worker and to
 * the opening book. This is what the screens call. The engine scripts are
 * served from `engines/` under the app's base URL (see scripts/copy-engines.mjs).
 *
 * The lite engine's WebAssembly file (about 7 MB) is downloaded here first, with progress, and
 * handed to the worker as a blob address after `#`, which the stockfish.js worker reads as the
 * place of its .wasm (Fable review A8-01). The engine's 30-second start limit then counts only
 * once the file is here, and a retry or the next game uses the same copy instead of downloading
 * it again. The full engine (split in parts) still loads itself.
 *
 * R4 (plan Task 2): `backgroundAnalyzeGame` is a second analyser with one engine for the
 * background analysis; it shares the device search store with the review's, and never downloads
 * the engine file. The engines handed to the reader (try, Analysis board, Mirror) are counted
 * (`userEngines.ts`) so the background yields while any is open.
 */
import type { AnalysisOptions, EngineVariant, GameRecord } from '@/contract';
import { createAnalyzeGame, type BatchAnalyzeGame } from './analyzeGame';
import { NOT_ON_DEVICE } from './background/engineFile';
import { loadOpeningBook } from './classify';
import { createWorkerTransport, engineScriptUrl, UciEngine } from './engine';
import { deviceEngineCount } from './engineCount';
import { createPositionEvaluator, type PositionEvaluator } from './positionEvaluator';
import { createLiveEvaluator, type LiveEvaluator } from './liveEvaluator';
import { perfMark } from './perfMark';
import { APP_ANALYSIS_OPTIONS } from './settings';
import { trackUserEngine } from './userEngines';
import { searchStore } from '@/data/searchStore';

const base = `${import.meta.env.BASE_URL}engines/`;

/** A download that receives nothing for this long is given up; the user can try again. */
const STALL_MS = 60_000;

type Progress = (loadedBytes: number, totalBytes: number | null, cached?: boolean) => void;

/**
 * True when the service worker has the file stored on this device (public/sw.js keeps the engine
 * in its own cache), so getting it is not a download (1.1.1: "Loading the engine…", not
 * "Downloading the engine… N%").
 */
async function storedOnDevice(url: string): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    return (await caches.match(url)) !== undefined;
  } catch {
    return false;
  }
}

/**
 * Hands the downloaded engine file to the service worker to keep, without downloading it twice.
 * For a first visit: the worker only sees requests of pages it controls, and a visitor who reviews
 * a game at once downloads the engine before that. Waits until there is a worker (in development
 * there never is one).
 */
async function keepOnDevice(url: string, file: Blob): Promise<void> {
  const { active } = await navigator.serviceWorker.ready;
  const path = new URL(url, window.location.href).pathname;
  active?.postMessage({ type: 'keep-engine', path, file });
}

/** The downloaded lite engine as a blob address: one download per session. */
let liteWasm: Promise<string> | null = null;
/** That download has finished this session. */
let liteReady = false;
/** Everyone waiting for that download, told of its progress. */
const watchers = new Set<Progress>();

async function download(url: string): Promise<string> {
  const cached = await storedOnDevice(url);
  // A service worker in control of the page stores the file itself as it passes (public/sw.js).
  const passesWorker = Boolean(navigator.serviceWorker?.controller);
  const controller = new AbortController();
  let stall = setTimeout(() => controller.abort(), STALL_MS);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
    const header = Number(res.headers.get('content-length'));
    const total = Number.isFinite(header) && header > 0 ? header : null;
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      clearTimeout(stall);
      stall = setTimeout(() => controller.abort(), STALL_MS);
      chunks.push(value);
      loaded += value.byteLength;
      for (const watch of watchers) watch(loaded, total, cached);
    }
    const file = new Blob(chunks as BlobPart[], { type: 'application/wasm' });
    if (!passesWorker && 'serviceWorker' in navigator) void keepOnDevice(url, file).catch(() => {});
    return URL.createObjectURL(file);
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error(`no data for ${STALL_MS / 1000} seconds`, { cause: error });
    }
    throw error;
  } finally {
    clearTimeout(stall);
  }
}

/** The worker script of each variant, once its files are ready. */
const scripts: Record<EngineVariant, string> = {
  lite: engineScriptUrl('lite', base),
  full: engineScriptUrl('full', base),
};

async function prepareEngine(variant: EngineVariant, progress: Progress): Promise<void> {
  if (variant !== 'lite') return;
  watchers.add(progress);
  try {
    liteWasm ??= download(scripts.lite.replace(/\.js$/, '.wasm')).catch((error: unknown) => {
      liteWasm = null; // the next try downloads again
      throw error;
    });
    const wasm = await liteWasm;
    liteReady = true;
    scripts.lite = `${engineScriptUrl('lite', base)}#${encodeURIComponent(wasm)}`;
  } finally {
    watchers.delete(progress);
  }
}

/**
 * The lite engine file is here without a download: fetched this session, or kept on the device
 * by the service worker (R4, owner question 6).
 */
export async function engineFileReady(): Promise<boolean> {
  if (liteReady) return true;
  return storedOnDevice(engineScriptUrl('lite', base).replace(/\.js$/, '.wasm'));
}

/** The background's preparation: refuses (NOT_ON_DEVICE) rather than download the file. */
async function backgroundPrepare(variant: EngineVariant, progress: Progress): Promise<void> {
  if (variant !== 'lite' || !(await engineFileReady())) throw new Error(NOT_ON_DEVICE);
  await prepareEngine(variant, progress);
}

const onResume = (listener: () => void) => {
  const onChange = () => {
    if (document.visibilityState === 'visible') listener();
  };
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
};

/**
 * The evaluator behind "try your own move" on the review screen (owner, 2026-11-16): one engine
 * of the app's own kind and settings (APP_ANALYSIS_OPTIONS), made when the first move is tried
 * and closed by the screen when it is left. It searches to `depth`, the depth the game itself was
 * analysed at (1.1: the depth is picked in Settings), so a tried move and the game move are
 * judged alike.
 */
export function createTryEvaluator(
  onChange: () => void,
  depth: number = APP_ANALYSIS_OPTIONS.depth,
): PositionEvaluator {
  return trackUserEngine(
    createPositionEvaluator(
      {
        prepareEngine,
        createEngine: (variant) => new UciEngine(createWorkerTransport(scripts[variant])),
        onResume,
      },
      { ...APP_ANALYSIS_OPTIONS, depth },
      onChange,
    ),
  );
}

/**
 * The engine lines of the analysis board (2026-11-26): one engine of the app's own kind showing
 * three lines, each position searched to `depth` or for `movetimeMs`, whichever comes first.
 */
export function createLiveBoardEvaluator(
  onChange: () => void,
  depth: number,
  movetimeMs: number,
): LiveEvaluator {
  return trackUserEngine(
    createLiveEvaluator(
      {
        prepareEngine,
        createEngine: (variant) => new UciEngine(createWorkerTransport(scripts[variant])),
      },
      { engine: APP_ANALYSIS_OPTIONS.engine, depth, movetimeMs },
      onChange,
    ),
  );
}

/**
 * A game-analysis engine that marks the moment it has started and each search it finishes (R1,
 * src/analysis/perfMark.ts): a position known already (kept on the device, or searched for an
 * earlier game) never reaches the engine, so this tells a real search from a known one.
 */
function markedEngine(variant: EngineVariant): UciEngine {
  const engine = new UciEngine(createWorkerTransport(scripts[variant]));
  const start = engine.start.bind(engine);
  engine.start = async (options) => {
    await start(options);
    perfMark('cbm:engine-started');
  };
  const evaluate = engine.evaluate.bind(engine);
  engine.evaluate = async (...search) => {
    const result = await evaluate(...search);
    perfMark('cbm:search');
    return result;
  };
  return engine;
}

export const analyzeGame: BatchAnalyzeGame = createAnalyzeGame({
  engines: deviceEngineCount(),
  prepareEngine: async (variant, progress) => {
    await prepareEngine(variant, progress);
    perfMark('cbm:engine-file');
  },
  createEngine: markedEngine,
  loadOpeningBook: async () => {
    const book = await loadOpeningBook();
    perfMark('cbm:book');
    return book;
  },
  onResume,
  // Results kept on the device between visits (speed round 1.4.1, A1).
  store: searchStore,
});

/**
 * The background analysis's analyser (R4): one engine, the review's settings and the same device
 * search store, so whichever of the two reaches a position first searches it for both. No R1
 * performance marks (they measure the review only). Its engine file must already be here.
 */
export const backgroundAnalyzeGame: BatchAnalyzeGame = createAnalyzeGame({
  engines: 1,
  prepareEngine: backgroundPrepare,
  createEngine: (variant) => new UciEngine(createWorkerTransport(scripts[variant])),
  loadOpeningBook,
  onResume,
  store: searchStore,
});

/**
 * The games the queue will analyse after the running one (speed round 1.4.1, A3): the engines
 * stay open between them and search ahead. An empty list closes them when the running game ends.
 */
export function lookAheadAnalysis(games: readonly GameRecord[], options: AnalysisOptions): void {
  analyzeGame.lookAhead(games, options);
}

/**
 * Gets the engine file ready before the user asks for an analysis (speed round 1.4.1, A5, owner:
 * the file only, no engine started): the Mirror page calls it when there are games to analyse,
 * so the first game of a batch does not wait for the download. Downloaded once per session (and
 * kept on the device by the service worker); a failure is left for the analysis to report.
 */
export function prefetchAnalysisEngine(): void {
  void prepareEngine(APP_ANALYSIS_OPTIONS.engine, () => {}).catch(() => {});
}

/** Nothing waits to be analysed: the engines are closed (see `BatchAnalyzeGame.release`). */
export function releaseAnalysis(): void {
  analyzeGame.release();
}

/**
 * The Mirror bot's engine (1.4): the lite engine of the app, MultiPV 6 and Hash 16 MB as measured
 * in docs/BENCHMARKS.md run 8, started and ready. The play screen closes it when it is left.
 */
export async function createMirrorEngine(
  multiPv: number,
  progress: Progress = () => {},
): Promise<UciEngine> {
  await prepareEngine('lite', progress);
  const engine = trackUserEngine(new UciEngine(createWorkerTransport(scripts.lite)));
  try {
    await engine.start({ multiPv, hashMb: 16 });
  } catch (error) {
    engine.close();
    throw error;
  }
  return engine;
}
