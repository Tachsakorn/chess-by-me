/**
 * The whole analysis of one game, as the contract's `AnalyzeGame`: the opening
 * is looked up, every position is evaluated (cloud first when asked, then the
 * local engine), each move is reviewed as soon as the positions on both sides
 * of it are known, and the finished `GameAnalysis` is delivered at the end.
 *
 * Everything that touches the outside world comes in through `AnalyzeGameDeps`,
 * so the same code runs in the browser (see ./browser.ts), in Node tests and in
 * the fixture builder.
 *
 * Every position is searched from a cleared engine (`ucinewgame` before each search), by up to
 * `deps.engines` engines at once; the result is the same whatever their number.
 *
 * Events: `started`, `opening` (once), then for each position a `position` and,
 * from the first move on, the `move` review it completes; finally exactly one
 * of `completed` or `failed`, and nothing after it. `engine-loading` comes between
 * `opening` and the first position while `prepareEngine` downloads the engine.
 */
import type {
  AnalysisError,
  AnalysisEvent,
  AnalysisOptions,
  AnalyzeGame,
  EngineInfo,
  EngineVariant,
  GameAnalysis,
  GameRecord,
  OpeningInfo,
  PositionEval,
} from '@/contract';
import { buildAnalysis, reviewMove } from './buildAnalysis';
import { expectedPoints, findOpening, moveInputAt, type OpeningBook } from './classify';
import {
  ENGINE_VERSION,
  EngineError,
  evaluateGame,
  fetchCloudEval,
  needsSearch,
  type RawEval,
} from './engine';
import { EnginePool } from './enginePool';
import { SearchCache, searchKey } from './searchCache';
import { searchTimeoutMs as searchTimeoutFor } from './searchTimeout';

/** What `analyzeGame` needs from an engine; `UciEngine` fits. */
export interface AnalysisEngine {
  start(options: { multiPv: number; hashMb?: number }): Promise<void>;
  newGame(): void;
  evaluate(fen: string, depth: number, signal?: AbortSignal): Promise<RawEval>;
  close(): void;
  /**
   * Whether the engine still answers within `waitMs`, even in the middle of a search (1.1.1,
   * Fable review 1.1 B2-03). An engine without it is judged by the clock alone, as before.
   */
  ping?(waitMs: number): Promise<boolean>;
}

export interface AnalyzeGameDeps {
  /**
   * A fresh engine. Up to `engines` of them are made for one game, each when a position first
   * needs it (none when every position is already known); all are closed when the game is done,
   * failed or cancelled.
   */
  createEngine(variant: EngineVariant): AnalysisEngine;
  /**
   * How many engines search at once, each its own position (default 1). Every position is searched
   * from a cleared engine, so the result does not depend on this number (owner, 2026-11-15,
   * speed round, choice A).
   */
  engines?: number;
  loadOpeningBook(): Promise<OpeningBook>;
  /** Used for Lichess cloud eval only. Defaults to the global `fetch`. */
  fetch?: typeof fetch;
  now?: () => Date;
  /**
   * A single search that takes longer than this counts as a dead engine. Default: by depth
   * (the table in `searchTimeout.ts`).
   */
  searchTimeoutMs?: number;
  /**
   * Gets the engine's files ready before `createEngine` (the browser downloads them, reporting
   * progress), so the engine's own 30-second start limit counts only once they are here
   * (Fable review A8-01). A failure fails the run with `engine-load-failed`.
   */
  prepareEngine?(
    variant: EngineVariant,
    /** `cached`: the files come from this device's storage, not the network (1.1.1). */
    progress: (loadedBytes: number, totalBytes: number | null, cached?: boolean) => void,
  ): Promise<void>;
  /**
   * Calls `listener` when the page comes back from the background; returns how to stop. A phone
   * suspends the engine with the page, so the search in progress then gets its full time again
   * (Fable review A8-02).
   */
  onResume?(listener: () => void): () => void;
  /**
   * Search results kept on this device between visits (speed round 1.4.1, A1). Read when a
   * position is not in the session's cache, before searching it; every new result is written.
   * The key holds everything a result depends on (`storedKey`). Left out: nothing outlives the
   * session. A failure reads as "not kept".
   */
  store?: {
    get(key: string): Promise<unknown>;
    put(key: string, value: RawEval): Promise<void> | void;
  };
}

/** Two lines per position: a Great move is recognised by how much worse the second choice is. */
export const MULTI_PV = 2;
/**
 * Hash of every engine, in MB: Stockfish's default, set explicitly so that every engine of every
 * device searches with the same table (the size can change a result). Small enough for four
 * engines on a phone.
 */
export const ENGINE_HASH_MB = 16;
const STANDARD_START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/**
 * The key of a result kept on the device: the session key (engine, its version, depth, position
 * without the move number) plus the two settings fixed for game analysis, so a result is never
 * read back by a search made with other ones.
 */
export function storedKey(key: string): string {
  return `${key}|pv${MULTI_PV}|h${ENGINE_HASH_MB}`;
}

/** A value read from the device is used only if it has the shape of an engine result. */
function isRawEval(value: unknown): value is RawEval {
  if (typeof value !== 'object' || value === null) return false;
  const { depth, lines } = value as Partial<RawEval>;
  return (
    typeof depth === 'number' &&
    Array.isArray(lines) &&
    lines.length > 0 &&
    lines.every(
      (line) =>
        typeof line === 'object' &&
        line !== null &&
        typeof line.rank === 'number' &&
        typeof line.score === 'object' &&
        line.score !== null &&
        (line.score.kind === 'cp' || line.score.kind === 'mate') &&
        typeof line.score.value === 'number' &&
        Array.isArray(line.pv) &&
        line.pv.every((move) => typeof move === 'string'),
    )
  );
}

/** The result kept on the device under the session key `key`, if any (and kept for the session). */
async function fromDevice(
  store: AnalyzeGameDeps['store'],
  kept: SearchCache,
  key: string,
): Promise<RawEval | undefined> {
  if (!store) return undefined;
  const found = await store.get(storedKey(key)).catch(() => undefined);
  if (!isRawEval(found)) return undefined;
  kept.set(key, found);
  return found;
}

/** Writes a new result to the device, if there is a store; a failure is ignored. */
function toDevice(store: AnalyzeGameDeps['store'], key: string, value: RawEval): void {
  if (!store) return;
  try {
    void Promise.resolve(store.put(storedKey(key), value)).catch(() => {});
  } catch {
    // not kept
  }
}

function toAnalysisError(error: unknown): AnalysisError {
  if (error instanceof EngineError) return { code: error.code, detail: error.detail };
  return { code: 'engine-crashed', detail: error instanceof Error ? error.message : String(error) };
}

/** What one run shares between its steps and its `cancel`. */
interface Run {
  signal: AbortSignal;
  emit(event: AnalysisEvent): void;
}

/**
 * `AnalyzeGame` for a batch of games (speed round 1.4.1, A3): told which games come next, the
 * analyser keeps its engines between games and lets an engine with nothing left to search in the
 * running game search the next games' positions. Their results wait in the session's cache, so
 * the next game takes them from there, exactly as if it had searched them itself.
 */
export interface BatchAnalyzeGame extends AnalyzeGame {
  /**
   * The games that will be analysed after the running one, in order, and with what options.
   * An empty list (the default) means none: the engines are closed when the running game ends,
   * as for a single game.
   */
  lookAhead(games: readonly GameRecord[], options: AnalysisOptions): void;
  /** Nothing more to analyse for now: forget the next games and close every idle engine. */
  release(): void;
}

/**
 * Results that arrive together (searched ahead, kept, read from the device) are turned into lines
 * and labels one after another; past this many milliseconds of that, the next one waits for a new
 * task so the page can draw in between (speed round 1.4.1: up to 300 ms in one piece otherwise,
 * measured on the 30-game benchmark).
 */
const SLICE_MS = 16;

/** Resolves in a new task of the event loop (not a timer: tests with fake timers still run). */
function nextTask(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });
}

/** Engines kept for the next game are closed if it has not started after this long. */
const KEEP_IDLE_MS = 30_000;

/** Everything of one analyser that outlives a run. */
interface Session {
  /**
   * Every search of this session, by position, engine and depth (perf round, 2026-11-28; before
   * it only the searches of the last unfinished game were kept, Fable review 1.1 B2-02): a retry,
   * another game through the same opening, or the same game again does not search a position
   * twice. Every search starts from a cleared engine, so a kept result is exactly what a new
   * search would give (docs/perf-analysis.md).
   */
  kept: SearchCache;
  /** Searches in progress by key: a second search of the same position waits for the first. */
  inflight: Map<string, Promise<RawEval>>;
  pool: EnginePool<AnalysisEngine>;
  /** The next games, see `lookAhead`. */
  ahead: { games: readonly GameRecord[]; options: AnalysisOptions } | null;
  /** Searches that may start on idle engines for the next games, see `lookAhead`. */
  fill: (() => void) | null;
  /** Where looking ahead stands in `ahead`: positions before it are done or not to search. */
  cursor: { game: number; ply: number };
}

/**
 * The next position of the announced games to search ahead, in game order and ply order, or
 * null when there is none. The running game is skipped: its own searches are under way.
 */
function nextAhead(
  ahead: NonNullable<Session['ahead']>,
  running: string,
  session: Session,
): { key: string; fen: string; depth: number } | null {
  const { cursor, kept, inflight } = session;
  const { engine, depth } = ahead.options;
  for (; cursor.game < ahead.games.length; cursor.game += 1, cursor.ply = 0) {
    const game = ahead.games[cursor.game]!;
    if (game.id === running || game.initialFen !== STANDARD_START) continue;
    for (; cursor.ply <= game.moves.length; cursor.ply += 1) {
      const fen = cursor.ply === 0 ? game.initialFen : game.moves[cursor.ply - 1]!.fenAfter;
      const key = searchKey(engine, depth, fen);
      if (kept.has(key) || inflight.has(key) || !needsSearch(fen)) continue;
      cursor.ply += 1;
      return { key, fen, depth };
    }
  }
  return null;
}

export function createAnalyzeGame(deps: AnalyzeGameDeps): BatchAnalyzeGame {
  const session: Session = {
    kept: new SearchCache(),
    inflight: new Map(),
    pool: new EnginePool((variant) => deps.createEngine(variant), {
      multiPv: MULTI_PV,
      hashMb: ENGINE_HASH_MB,
    }),
    ahead: null,
    fill: null,
    cursor: { game: 0, ply: 0 },
  };
  let running = false;
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  /**
   * Between runs: with `now`, or when a run ends with no next game announced, every engine is
   * closed; otherwise they are kept for the next game, but not for longer than KEEP_IDLE_MS.
   */
  const settle = (now: boolean) => {
    clearTimeout(idleTimer);
    if (running) return;
    if (now) {
      session.pool.closeAll();
      return;
    }
    idleTimer = setTimeout(() => {
      if (!running) session.pool.closeAll();
    }, KEEP_IDLE_MS);
  };

  const analyzeGame = ((game, options, onEvent) => {
    const controller = new AbortController();
    let finished = false;
    running = true;
    clearTimeout(idleTimer);

    const run: Run = {
      signal: controller.signal,
      emit(event) {
        if (finished) return;
        if (event.type === 'completed' || event.type === 'failed') {
          finished = true;
          running = false;
          session.fill = null;
          // Before the last event, so a listener that starts the next game on it finds the
          // engines kept (next games told) or closed (none).
          if (event.type === 'failed') session.pool.closeAll();
          settle(!session.ahead);
        }
        onEvent(event);
      },
    };

    analyze(deps, game, options, run, session).catch((error: unknown) => {
      run.emit({ type: 'failed', error: toAnalysisError(error) });
    });

    return {
      cancel() {
        if (finished) return;
        controller.abort();
        run.emit({ type: 'failed', error: { code: 'cancelled', detail: null } });
      },
    };
  }) as BatchAnalyzeGame;

  analyzeGame.lookAhead = (games, options) => {
    session.ahead = games.length > 0 && !options.useCloudEval ? { games, options } : null;
    session.cursor = { game: 0, ply: 0 };
    // No next game: the engines close when the running game ends, or, between games, once the
    // game about to start has had its time (it may be waiting for searches already under way).
    if (session.ahead) session.fill?.();
    else settle(false);
  };
  analyzeGame.release = () => {
    session.ahead = null;
    settle(true);
  };
  return analyzeGame;
}

/** The beat of the heartbeat, and the gap between beats that means the page was asleep. */
const HEARTBEAT_MS = 1_000;
const HEARTBEAT_GAP_MS = 5_000;
/** How often a searching engine is asked whether it is alive, and how long it has to answer. */
const LIVENESS_EVERY_MS = 10_000;
const PING_WAIT_MS = 5_000;
/** How many times a time limit is started again for an engine that still answers. */
const MAX_EXTENSIONS = 3;

async function analyze(
  deps: AnalyzeGameDeps,
  game: GameRecord,
  options: AnalysisOptions,
  run: Run,
  /** What this analyser keeps between runs (see `createAnalyzeGame`). */
  session: Session,
): Promise<void> {
  const { kept, inflight, pool } = session;
  // Let the caller receive its handle before the first event arrives.
  await Promise.resolve();
  if (run.signal.aborted) return;

  if (game.moves.length === 0) throw new EngineError('unsupported-game', 'the game has no moves');
  if (game.initialFen !== STANDARD_START) {
    throw new EngineError('unsupported-game', 'the game does not start from the standard position');
  }

  const engineInfo: EngineInfo = {
    name: 'Stockfish',
    version: ENGINE_VERSION,
    variant: options.engine,
    depth: options.depth,
    multiPv: MULTI_PV,
  };
  run.emit({ type: 'started', gameId: game.id, engine: engineInfo, total: game.moves.length + 1 });

  // Without the book the moves would lose their Book label and the result would be kept that
  // way for good, so a book that cannot be loaded fails the run; the user can try again
  // (Fable review A1-03).
  const book = await deps.loadOpeningBook().catch((error: unknown) => {
    throw new EngineError(
      'engine-load-failed',
      `opening book: ${error instanceof Error ? error.message : String(error)}`,
    );
  });
  const opening: OpeningInfo | null = findOpening(
    book,
    game.moves.map((move) => move.fenAfter),
  );
  if (run.signal.aborted) return;
  run.emit({ type: 'opening', opening });
  const lastBookPly = opening?.lastBookPly ?? 0;

  if (deps.prepareEngine) {
    await deps
      .prepareEngine(options.engine, (loadedBytes, totalBytes, cached) => {
        if (!run.signal.aborted) {
          run.emit({
            type: 'engine-loading',
            loadedBytes,
            totalBytes,
            ...(cached ? { cached } : {}),
          });
        }
      })
      .catch((error: unknown) => {
        throw new EngineError(
          'engine-load-failed',
          `engine download: ${error instanceof Error ? error.message : String(error)}`,
        );
      });
    if (run.signal.aborted) return;
  }

  const count = Math.max(1, Math.floor(deps.engines ?? 1));
  // Engines come from the analyser's pool (speed round 1.4.1): each is started when a position
  // first needs it, not before (A2: a game whose positions are all known starts none), and the
  // engines of the previous game are used again when the next games were announced (A3).
  const acquire = () => pool.acquire(options.engine, count);
  /** How many more engines may be started to stand in for one that stopped answering (B2-02). */
  let spare = count;

  const searchTimeoutMs = deps.searchTimeoutMs ?? searchTimeoutFor(options.depth);
  /** Restart the time limits of the searches in progress. */
  const restarts = new Set<() => void>();
  const restartAll = () => {
    for (const restart of restarts) restart();
  };
  const stopListening = deps.onResume?.(restartAll) ?? (() => {});
  // A heartbeat (1.1.1, Fable review 1.1 B2-03): a computer that sleeps with the page in front
  // sends no "visible again", but its timers stop with it. A long gap between beats means the page
  // was asleep, engines included: the searches get their full time again.
  let lastBeat = Date.now();
  const heartbeat = setInterval(() => {
    const now = Date.now();
    if (now - lastBeat > HEARTBEAT_GAP_MS) restartAll();
    lastBeat = now;
  }, HEARTBEAT_MS);
  const stopWatching = () => {
    stopListening();
    clearInterval(heartbeat);
  };
  /** True when more time passed than `expected` could explain: the page slept in between. */
  const slept = (since: number, expected: number) =>
    Date.now() - since > expected + HEARTBEAT_GAP_MS;

  /**
   * One search on `engine`, from a cleared engine (`ucinewgame` first, by the caller), so the
   * result depends on the position alone. `dead` when the engine stopped answering (B2-02: the
   * caller hands the position to another engine). An engine without `ping` is judged by the clock
   * alone, as before 1.1.1.
   */
  const searchOn = (
    engine: AnalysisEngine,
    fen: string,
    depth: number,
    signal?: AbortSignal,
  ): Promise<RawEval | 'dead'> =>
    new Promise<RawEval | 'dead'>((resolve, reject) => {
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let check: ReturnType<typeof setInterval> | undefined;
      let timerStarted = 0;
      let extensions = 0;
      const stop = () => {
        settled = true;
        clearTimeout(timer);
        clearInterval(check);
        restarts.delete(startTimers);
      };
      /** Asks the engine whether it is alive; null when the page slept meanwhile (no verdict). */
      const alive = async (ping: (waitMs: number) => Promise<boolean>): Promise<boolean | null> => {
        const asked = Date.now();
        const answered = await ping.call(engine, PING_WAIT_MS);
        return answered || !slept(asked, PING_WAIT_MS) ? answered : null;
      };
      const onTimeout = async () => {
        if (settled) return;
        // Overdue because the page slept: not the engine's fault.
        if (slept(timerStarted, searchTimeoutMs)) {
          startTimers();
          return;
        }
        if (!engine.ping) {
          stop();
          reject(
            new EngineError(
              'engine-crashed',
              `no answer from the engine within ${searchTimeoutMs} ms`,
            ),
          );
          return;
        }
        // Not on the clock alone: an engine that still answers is slow, not dead.
        const verdict = await alive(engine.ping);
        if (settled) return;
        if (verdict === null || (verdict && extensions < MAX_EXTENSIONS)) {
          if (verdict) extensions += 1;
          startTimers();
          return;
        }
        stop();
        resolve('dead');
      };
      const startTimers = () => {
        clearTimeout(timer);
        clearInterval(check);
        timerStarted = Date.now();
        timer = setTimeout(() => void onTimeout(), searchTimeoutMs);
        // An engine that stops answering is found within LIVENESS_EVERY_MS + PING_WAIT_MS, long
        // before the time limit (B2-02), instead of after it.
        const ping = engine.ping;
        if (ping) {
          check = setInterval(() => {
            void alive(ping).then((verdict) => {
              if (verdict !== false || settled) return;
              stop();
              resolve('dead');
            });
          }, LIVENESS_EVERY_MS);
        }
      };
      startTimers();
      restarts.add(startTimers);
      engine.evaluate(fen, depth, signal).then(
        (result) => {
          if (settled) return;
          stop();
          resolve(result);
        },
        (error: unknown) => {
          if (settled) return;
          stop();
          reject(error);
        },
      );
    });

  /**
   * One search on a cleared engine of the pool, and the result kept. `dead` engines are closed
   * and the position goes to a newly started one, while there are spares.
   */
  const search = async (fen: string, depth: number, signal?: AbortSignal): Promise<RawEval> => {
    let engine = await acquire();
    for (;;) {
      if (run.signal.aborted) {
        pool.giveBack(engine);
        throw new EngineError('cancelled');
      }
      engine.newGame();
      const result = await searchOn(engine, fen, depth, signal);
      if (result !== 'dead') {
        pool.giveBack(engine);
        const key = searchKey(options.engine, depth, fen);
        kept.set(key, result);
        toDevice(deps.store, key, result);
        session.fill?.();
        return result;
      }
      pool.discard(engine);
      if (spare <= 0) throw new EngineError('engine-crashed', 'the engine stopped answering');
      spare -= 1;
      engine = await acquire();
    }
  };

  /**
   * One position's search result. A position already searched in this session with the same
   * engine and depth is not searched again (B2-02, perf round), nor one being searched right now
   * (looked ahead for this game, A3): its result is awaited instead.
   */
  const evaluate = async (fen: string, depth: number, signal?: AbortSignal): Promise<RawEval> => {
    const key = searchKey(options.engine, depth, fen);
    const saved = kept.get(key);
    if (saved) return saved;
    const pending = inflight.get(key);
    if (pending) {
      try {
        return await pending;
      } catch {
        // That search failed (its engine closed or dead): search it here.
        if (run.signal.aborted) throw new EngineError('cancelled');
      }
    }
    const mine = fromDevice(deps.store, kept, key).then(
      (found) => found ?? search(fen, depth, signal),
    );
    inflight.set(key, mine);
    try {
      return await mine;
    } finally {
      if (inflight.get(key) === mine) inflight.delete(key);
    }
  };

  /**
   * Looking ahead (A3): an engine with nothing left to search in this game searches the next
   * announced game's positions, in their order, so the engines never wait at the end of a game.
   * Run after the current tasks, so a search this game asks for right away gets the engine
   * first. Only positions the engine would search: not over by the rules, not known, not in
   * progress, at the depth and engine the next game will use.
   */
  let filling = false;
  const fillNow = () => {
    filling = false;
    const ahead = session.ahead;
    if (run.signal.aborted || !ahead || ahead.options.engine !== options.engine) return;
    while (pool.hasIdle) {
      const next = nextAhead(ahead, game.id, session);
      if (!next) return;
      const engine = pool.takeIdle();
      if (!engine) return;
      const key = next.key;
      const search = (async () => {
        const found = await fromDevice(deps.store, kept, key);
        if (found || run.signal.aborted) {
          pool.giveBack(engine);
          session.fill?.();
          if (found) return found;
          throw new EngineError('cancelled');
        }
        engine.newGame();
        const result = await searchOn(engine, next.fen, next.depth);
        if (result === 'dead') {
          pool.discard(engine);
          throw new EngineError('engine-crashed', 'the engine stopped answering');
        }
        pool.giveBack(engine);
        kept.set(key, result);
        toDevice(deps.store, key, result);
        session.fill?.();
        return result;
      })();
      inflight.set(key, search);
      search
        .catch(() => {})
        .finally(() => {
          if (inflight.get(key) === search) inflight.delete(key);
        });
    }
  };
  session.fill = () => {
    if (filling) return;
    filling = true;
    setTimeout(fillNow, 0);
  };

  const cloud = options.useCloudEval
    ? (fen: string) =>
        fetchCloudEval(fen, {
          multiPv: MULTI_PV,
          minDepth: options.depth,
          fetch: deps.fetch,
          signal: run.signal,
        })
    : undefined;

  /** When the current piece of work on the page began (see SLICE_MS). */
  let sliceStart = performance.now();
  const paced = async (fen: string, depth: number, signal?: AbortSignal): Promise<RawEval> => {
    const result = await evaluate(fen, depth, signal);
    if (performance.now() - sliceStart > SLICE_MS) {
      await nextTask();
      sliceStart = performance.now();
    }
    return result;
  };

  const known: PositionEval[] = [];
  const positions = await evaluateGame(
    game,
    { depth: options.depth, multiPv: MULTI_PV, concurrency: count },
    { engine: { evaluate: paced }, cloud, whiteExpected: expectedPoints },
    (position, done, total) => {
      known.push(position);
      run.emit({ type: 'position', position, done, total });

      // The move that led here can be reviewed now: both of its positions are known. Built by
      // the same function as the finished analysis, so the label shown now is the final one.
      const input = moveInputAt(game, known, position.ply - 1, lastBookPly);
      if (input) run.emit({ type: 'move', review: reviewMove(input) });
    },
    run.signal,
  ).finally(stopWatching);

  let analysis: GameAnalysis;
  try {
    analysis = buildAnalysis({
      game,
      positions,
      opening,
      engine: engineInfo,
      createdAt: (deps.now ?? (() => new Date()))().toISOString(),
    });
  } catch (error) {
    throw new EngineError('unsupported-game', error instanceof Error ? error.message : null);
  }
  run.emit({ type: 'completed', analysis });
}
