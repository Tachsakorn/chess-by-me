/**
 * Analyses games one at a time (BRIEF-UI 6.3: "Analyze" starts the analysis without leaving the
 * list; more requests wait their turn). The game opened on the review screen goes first
 * (BRIEF-UI 6.2: "starts at once"): the run in progress is stopped and put back at the head of
 * the line. Each finished analysis is checked against the contract and saved on the device.
 *
 * While a game runs, its `AnalysisState` (src/ui/review/analysisState.ts) is kept here, so the
 * review screen shows every move as it arrives, whichever screen started the run. Once a game is
 * finished and saved only the latest one is kept (Fable review A8-03); the review screen keeps
 * its own copy of the game it shows.
 *
 * The depth comes from Settings (`analysisDepth.ts`) and is read when a game starts.
 *
 * A run stopped because another game was opened is not done again later unless the user asked
 * for it with Analyze (or opens it again): nobody may come back to it (A8-03).
 */
import { create } from 'zustand';
import { analyzeGame, lookAheadAnalysis, releaseAnalysis } from '@/analysis';
import type { AnalysisEvent, AnalysisHandle, GameAnalysis, GameRecord } from '@/contract';
import { local } from '@/data/local';
import {
  analysisReducer,
  initialAnalysisState,
  type AnalysisState,
} from '@/ui/review/analysisState';
import { deviceEngineCount } from '@/analysis/engineCount';
import { perfMark } from '@/analysis/perfMark';
import { analysisOptions } from './analysisDepth';
import { recordRate } from './analysisRate';
import { useApp } from './appStore';
import { checkAfterLoadFailure, setBusy } from './appUpdate';
import { setQueuedGames } from './queuedGames';
import { indexEntryFor } from '@/ui/study/studyIndex';

interface QueueState {
  /** The game being analysed now. */
  running: string | null;
  /** 0..100: positions done of the running game. */
  percent: number;
  /**
   * Getting the engine ready for the running game: 0..100 while it is downloaded, `device` while
   * it is read from this device's storage (1.1.1: no "Downloading" for a file already here); null
   * otherwise.
   */
  download: EngineLoad;
  waiting: string[];
  /** Games whose last run failed. */
  failed: string[];
  /** Why each of those failed (Fable review 1.1 B8-01): shown as "Details" under the retry line. */
  errors: Record<string, Failure>;
  /** The state of the running game, and of the last one finished here. */
  live: Record<string, AnalysisState>;
  /** Adds a game to the end of the line, or with `first` puts it ahead of everything. */
  enqueue(game: GameRecord, options?: { first?: boolean }): void;
  /**
   * Stops the running game and empties the line; nothing of them is saved afterwards, even an
   * answer already on its way (Fable review 1.1 B4-01: Disconnect, Clear saved data).
   */
  stopAll(): void;
  /**
   * Takes these games out of the line, and stops the running game if it is one of them (Cancel
   * of Analyse games on the Mirror page, 2026-11-28). Other games are not touched.
   */
  dropMany(ids: readonly string[]): void;
  /** True while a Mirror game uses the engine: nothing is analysed (1.4). */
  held: boolean;
  /** Stops the running game, which goes back first in line, and starts nothing until `release`. */
  hold(): void;
  release(): void;
}

/** Why a run failed: an engine error of the contract, or `save-failed` when it could not be kept. */
export interface Failure {
  code: string;
  detail: string | null;
}

/** The last failure of this session, for the Contact e-mail (B8-01). Nothing is sent anywhere. */
let lastFailure: Failure | null = null;
export function lastAnalysisFailure(): Failure | null {
  return lastFailure;
}

/** The shortest gap between two progress updates of the screen (A6: at most four a second). */
export const UPDATE_MS = 250;

/** The mark set by the first event of each of these kinds in a run (src/analysis/perfMark.ts). */
const FIRST_MARKS: Partial<Record<AnalysisEvent['type'], string>> = {
  started: 'cbm:started',
  opening: 'cbm:opening',
  position: 'cbm:first-position',
  move: 'cbm:first-move',
};

/** See `QueueState.download`. */
export type EngineLoad = number | 'device' | null;

const games = new Map<string, GameRecord>();
/** Games the user asked for with Analyze in a list: put back in line if another game cuts in. */
const asked = new Set<string>();
let handle: AnalysisHandle | null = null;
/** The run whose events count; a run stopped to let another game go first is ignored. */
let token: object | null = null;

export const useAnalysisQueue = create<QueueState>()((set, get) => {
  function start() {
    if (get().held) return;
    // A game no longer known (finished or dropped meanwhile) is passed over, never the whole
    // line with it (code review 2026-12-09, #3).
    const queued = get().waiting;
    const at = queued.findIndex((waiting) => games.has(waiting));
    const id = at < 0 ? undefined : queued[at];
    const game = id === undefined ? undefined : games.get(id);
    const rest = at < 0 ? [] : queued.slice(at + 1);
    if (id === undefined || !game) {
      set({ running: null, percent: 0, download: null, waiting: [] });
      return;
    }
    set({
      running: id,
      percent: 0,
      download: null,
      waiting: rest,
      live: { ...get().live, [id]: initialAnalysisState(game) },
    });
    const mine = {};
    token = mine;
    // The depth picked in Settings is read here, as each game starts: a game already running
    // keeps the depth it started with (owner, 1.1 round 1).
    const options = analysisOptions();
    const startedAt = Date.now();
    // Where the first result spends its time (R1): the first event of each kind of this run.
    perfMark('cbm:enqueue');
    const marked = new Set<string>();
    // Progress reaches the screen at most every UPDATE_MS (speed round 1.4.1, A6): an analysis
    // sends several events a second per engine, and each update draws the screen again. The
    // events of the gap are applied together, in order, so nothing is lost; a new stage (download,
    // first position) and the end of a game are applied at once.
    let pending: AnalysisEvent[] = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastUpdate = -Infinity;
    const update = () => {
      clearTimeout(timer);
      timer = undefined;
      lastUpdate = Date.now();
      const events = pending;
      pending = [];
      if (token !== mine || events.length === 0) return;
      const state = get().live[id];
      const changes: Partial<QueueState> = {};
      if (state) changes.live = { ...get().live, [id]: events.reduce(analysisReducer, state) };
      for (const event of events) {
        if (event.type === 'engine-loading') {
          const share = event.totalBytes ? event.loadedBytes / event.totalBytes : 0;
          changes.download = event.cached ? 'device' : Math.min(99, Math.floor(share * 100));
        } else if (event.type === 'position') {
          changes.percent = Math.floor((event.done / event.total) * 100);
          changes.download = null;
        }
      }
      set(changes);
    };
    /** The stage of the last event: a new stage (the download, the first position) shows at once. */
    let stage: string | null = null;
    handle = analyzeGame(game, options, (event) => {
      if (token !== mine) return;
      const first = FIRST_MARKS[event.type];
      if (first && !marked.has(first)) {
        marked.add(first);
        perfMark(first);
      }
      pending.push(event);
      const last = event.type === 'completed' || event.type === 'failed';
      const now = event.type === 'move' ? 'position' : event.type;
      const newStage = now !== stage;
      stage = now;
      if (last || newStage || Date.now() - lastUpdate >= UPDATE_MS) update();
      else timer ??= setTimeout(update, UPDATE_MS - (Date.now() - lastUpdate));
      if (event.type === 'completed') {
        handle = null;
        token = null;
        // How fast this device analyses, for the estimates of Analyse games on the Mirror page.
        void recordRate(
          deviceEngineCount(),
          options.depth,
          Date.now() - startedAt,
          event.analysis.positions.length,
        );
        void local
          .putAnalysis(event.analysis, game)
          .then(async () => {
            // Before the summary, which makes the Study hub read the index again.
            await keepStudyEntry(game, event.analysis);
            useApp.getState().addSummary({
              gameId: id,
              white: event.analysis.white.accuracy,
              black: event.analysis.black.accuracy,
            });
          })
          .catch((error: unknown) =>
            fail(id, {
              code: 'save-failed',
              detail: error instanceof Error ? error.message : String(error),
            }),
          )
          .finally(() => finish(id));
      } else if (event.type === 'failed') {
        handle = null;
        token = null;
        fail(id, { code: event.error.code, detail: event.error.detail });
        // An opening book of an older build that is no longer on the server (B1-02).
        void checkAfterLoadFailure(event.error);
        finish(id);
      }
    });
  }

  function fail(id: string, failure: Failure) {
    lastFailure = failure;
    set({ failed: [...get().failed, id], errors: { ...get().errors, [id]: failure } });
  }

  function finish(id: string) {
    games.delete(id);
    asked.delete(id);
    // Keep only the state of the game just finished (and of a game running meanwhile).
    const running = get().running;
    set({
      live: Object.fromEntries(
        Object.entries(get().live).filter(([key]) => key === id || key === running),
      ),
    });
    // Unless another game was put first meanwhile and is already running.
    if (get().running === id) start();
  }

  // Leaving the page stops every engine at once (speed round: up to four run per game). If the
  // browser keeps the page and brings it back (back/forward cache), the game starts again.
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', () => {
      const { running, waiting } = get();
      const stopped = handle;
      handle = null;
      token = null;
      stopped?.cancel();
      // A game whose analysis is done and only being saved (no run left) is not put back.
      if (running)
        set({
          running: null,
          percent: 0,
          download: null,
          waiting: stopped ? [running, ...waiting] : waiting,
        });
    });
    window.addEventListener('pageshow', (event) => {
      if (event.persisted && !get().running && get().waiting.length > 0) start();
    });
  }

  return {
    running: null,
    percent: 0,
    download: null,
    waiting: [],
    failed: [],
    errors: {},
    live: {},
    held: false,
    hold() {
      const { running, waiting } = get();
      const stopped = handle;
      handle = null;
      token = null;
      stopped?.cancel();
      set({
        held: true,
        running: null,
        percent: 0,
        download: null,
        // Only a game still being analysed goes back first; one that is done and only being
        // saved would be forgotten once saved, and must not wait in line (code review #3).
        waiting:
          running && stopped ? [running, ...waiting.filter((id) => id !== running)] : waiting,
      });
    },
    release() {
      set({ held: false });
      if (!get().running && get().waiting.length > 0) start();
    },
    stopAll() {
      const stopped = handle;
      handle = null;
      token = null;
      stopped?.cancel();
      games.clear();
      asked.clear();
      set({
        running: null,
        percent: 0,
        download: null,
        waiting: [],
        failed: [],
        errors: {},
        live: {},
      });
    },
    dropMany(ids) {
      const drop = new Set(ids);
      for (const id of drop) {
        games.delete(id);
        asked.delete(id);
      }
      const { running, waiting } = get();
      set({ waiting: waiting.filter((id) => !drop.has(id)) });
      if (running === null || !drop.has(running)) return;
      const stopped = handle;
      handle = null;
      token = null;
      stopped?.cancel();
      set({
        running: null,
        percent: 0,
        download: null,
        live: Object.fromEntries(Object.entries(get().live).filter(([key]) => key !== running)),
      });
      start();
    },
    enqueue(game, options = {}) {
      const { running, waiting, failed } = get();
      if (running === game.id) return;
      games.set(game.id, game);
      const others = waiting.filter((id) => id !== game.id);
      const cleared = failed.filter((id) => id !== game.id);
      if (!options.first) {
        asked.add(game.id);
        if (waiting.includes(game.id)) return;
        set({ waiting: [...others, game.id], failed: cleared });
        if (!running) start();
        return;
      }
      // First in line. A run in progress steps back to second place and starts over later only
      // if the user asked for it with Analyze; otherwise it is dropped until opened again.
      const paused = running && handle && asked.has(running) ? [running] : [];
      if (running && !paused.includes(running)) {
        games.delete(running);
        set({
          live: Object.fromEntries(Object.entries(get().live).filter(([key]) => key !== running)),
        });
      }
      const stopped = handle;
      handle = null;
      token = null;
      stopped?.cancel();
      set({ waiting: [game.id, ...paused, ...others], failed: cleared, running: null });
      start();
    },
  };
});

// Games in the queue are never deleted when an account's old games are trimmed (appStore), and
// a new version does not reload the page while one is analysed (appUpdate, B1-02).
useAnalysisQueue.subscribe((state, previous) => {
  if (state.running !== previous.running || state.waiting !== previous.waiting) {
    setQueuedGames(state.running, state.waiting);
    setBusy('analysis', state.running !== null || state.waiting.length > 0);
  }
  if (
    state.running !== previous.running ||
    state.waiting !== previous.waiting ||
    state.held !== previous.held
  ) {
    tellAnalyserWhatIsNext(state);
  }
});

/**
 * The analyser keeps its engines between games and searches the next games' positions while the
 * running one ends (speed round 1.4.1, A3), so it is told which games come next, in order. With
 * nothing running (on hold, or the line is empty) it closes its engines.
 */
function tellAnalyserWhatIsNext(state: QueueState): void {
  if (state.held || state.running === null) {
    releaseAnalysis();
    return;
  }
  const next = state.waiting.flatMap((id) => {
    const game = games.get(id);
    return game ? [game] : [];
  });
  lookAheadAnalysis(next, analysisOptions());
}

/**
 * The game's Study puzzles, kept in the Study index (R4 Task 5). Not kept (a full device): the hub
 * reads the analysis instead, and adds the entry then.
 */
async function keepStudyEntry(game: GameRecord, analysis: GameAnalysis): Promise<void> {
  const entry = indexEntryFor(game, analysis, useApp.getState().accounts);
  if (entry) await local.putStudyIndexEntry(game.id, entry).catch(() => {});
}
