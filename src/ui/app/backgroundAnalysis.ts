/**
 * The background analysis (R4 Task 6): analyses the connected accounts' games one at a time with
 * one light engine while the reader does something else, so a review opens with nothing left to
 * analyse. The rules of when it runs are `backgroundState` (src/analysis/background/scheduler.ts);
 * the order of the games is `nextJob`. This file gathers the signals, runs the job, and saves it
 * as the review queue does.
 *
 * It shows nothing on screen, never marks the app busy (`setBusy`), and stops at once (in the same
 * task) when the review queue, the Analysis board, a tried move or Mirror needs the engine, when
 * the page is hidden, or when saved data is being deleted. One tab only (the `cbm-background`
 * Web Lock).
 *
 * On by default, in every build (owner, 2026-12-15); the reader turns it off in Settings ›
 * Analysis. The address flag (`?bg=on` / `?bg=off`) and the debug hook only where
 * `backgroundFlagAllowed` (the preview build and the dev server).
 *
 * Once every game is analysed and Study is short of puzzles, it asks the sites for one page of
 * the account's older games at a time (R4 Task 9, `backfillRequest`) and analyses them too.
 */
import { create } from 'zustand';
import {
  backgroundAnalyzeGame,
  engineFileReady,
  isNotOnDevice,
  onUserEngines,
  RULES_VERSION,
  userEnginesInUse,
} from '@/analysis';
import {
  advanceBackfill,
  BACKFILL_RECHECK_MS,
  backfillRequest,
  backfillStart,
  backgroundState,
  nextJob,
  restAfter,
  workLeft,
  type BackfillAccount,
  type BackfillPage,
  type BackgroundJob,
  type BackgroundSignals,
  type BackgroundState,
  type OrderInput,
  type Power,
} from '@/analysis/background';
import type { AnalysisHandle, GameAnalysis, GameRecord } from '@/contract';
import { fetchChessComMonth } from '@/data/chesscom';
import { fetchLichessOlder } from '@/data/lichess';
import { local, ownerKey, type BackgroundStore } from '@/data/local';
import { connectedAccounts } from '@/ui/model/accounts';
import { indexEntryFor, puzzlesFromIndex } from '@/ui/study/studyIndex';
import { openPuzzles } from '@/ui/study/studyText';
import { analysisOptions } from './analysisDepth';
import { useAnalysisQueue } from './analysisQueue';
import { accountsGeneration, useApp } from './appStore';
import { checkAfterLoadFailure } from './appUpdate';
import {
  applyBackgroundFlag,
  backgroundFlagAllowed,
  onBackgroundSetting,
  readBackground,
} from './backgroundSetting';
import { watchPower } from './devicePower';
import { loadCurrentAnalysis } from './savedAnalysis';
import { queuedGames } from './queuedGames';

/**
 * Why it waits or stopped, for the Settings line. Waiting (R4 Task 7, owner 2026-12-11, 2 (a)):
 * another tab holds the background, the engine file is not on the device, or a quiet period (or
 * the start) counts down. Blocked (Task 8, 1 (a)): a low battery, or Data Saver.
 */
export type BackgroundReason = 'start' | 'engine-file' | 'other-tab' | 'battery' | 'save-data';

interface BackgroundView {
  state: BackgroundState;
  /** Set while `state` is 'waiting' or 'blocked'. */
  reason: BackgroundReason | null;
  /** Games done under the current rules, of the games the background can do. */
  done: number;
  total: number;
  /** The game being analysed now. */
  current: string | null;
}

export const useBackground = create<BackgroundView>()(() => ({
  state: 'off',
  reason: null,
  done: 0,
  total: 0,
  current: null,
}));

/** How often the signals are read again while a quiet period or a rest counts down. */
const TICK_MS = 1_000;
const LOCK = 'cbm-background';

/** The dev server's fast mode for the e2e tests (`?bgFast=1`): short quiet periods, no rest. */
interface Timing {
  startDelayMs?: number;
  resumeQuietMs?: number;
  dutyCycle?: number;
  backfillRecheckMs?: number;
}

let started = false;
let timing: Timing = {};
let openedAt = 0;
let clearSince = 0;
let restUntil = 0;
let holdsLock = false;
let lockAsked = false;
/** The lock was asked for and another tab has it. */
let lockRefused = false;
let fileReady = false;
let fileChecking = false;
/** The engine file has been looked for at least once (until then, not known to be missing). */
let fileChecked = false;
/** The engine file could not be read this visit: wait for the next one. */
let loadFailed = false;
/** `stopBackground` was called: nothing starts again until the accounts change. */
let stopped = false;
let stoppedFor: unknown = null;
let visible = true;
/** The battery and Data Saver rule (Task 8): 'ok' until the browser answers, or where it cannot. */
let power: Power = 'ok';

/** Where it stands on the device (the game in progress, failures), read once per account set. */
let store: BackgroundStore | null = null;
/** Rules version of each saved analysis known at the start; later ones are current. */
let knownRules: Map<string, number | undefined> | null = null;
let knownIds: Set<string> = new Set();
let preparedFor: unknown = null;
let preparing: Promise<void> | null = null;

/** The job running now, and the token its events must carry to count. */
let job: BackgroundJob | null = null;
let handle: AnalysisHandle | null = null;
let token: object | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
/**
 * Engine time spent on each game so far, in this visit (duty cycle): a run stopped to yield or
 * pause adds its time, and the rest after the game counts all of it.
 */
const workSpent = new Map<string, number>();
/** When the engine run of the job started; null when none runs. */
let runStartedAt: number | null = null;

/**
 * The back-fill (R4 Task 9): 'asking' while a page of older games is on its way, 'off' for the
 * rest of the visit once a site refused or failed (the next visit asks again).
 */
type BackfillStatus = 'idle' | 'asking' | 'off';
let backfill: BackfillStatus = 'idle';
/** Pages asked for in this visit (the debug hook: the e2e tests count them). */
let backfillAsked = 0;
let backfillAbort: AbortController | null = null;
/** When it last looked, and what it looked at: it looks again when these change, or after a while. */
let backfillCheckedAt = 0;
let backfillSeen: readonly unknown[] = [];
/** Chess.com's list of an account's months, read once a visit. */
const chessComArchives = new Map<string, string[]>();

/** Adds the time of the run in progress to its game, and returns that game's total. */
function addWork(gameId: string): number {
  const total =
    (workSpent.get(gameId) ?? 0) + (runStartedAt === null ? 0 : Date.now() - runStartedAt);
  runStartedAt = null;
  workSpent.set(gameId, total);
  return total;
}

function enabled(): boolean {
  return readBackground();
}

/** Reads what is saved once per set of accounts: the state on the device and the rules versions. */
function prepare(): Promise<void> {
  const { accounts } = useApp.getState();
  if (preparedFor === accounts && preparing) return preparing;
  preparedFor = accounts;
  store = null;
  knownRules = null;
  let mine: Promise<void> | null = null;
  mine = preparing = (async () => {
    const [saved, summaries, index] = await Promise.all([
      local.getBackgroundState(),
      local.listSummaries(),
      local.getStudyIndex(),
    ]);
    const rules = new Map<string, number | undefined>();
    const missing: string[] = [];
    for (const { gameId } of summaries) {
      const entry = index.entries[gameId] as { rulesVersion?: number } | undefined;
      if (entry && typeof entry === 'object') rules.set(gameId, entry.rulesVersion);
      else missing.push(gameId);
    }
    // Analyses the Study index has not seen yet: read once, and added to the index for the hub.
    if (missing.length > 0) {
      const games = new Map(useApp.getState().games.map((game) => [game.id, game]));
      const analyses = await local.getAnalyses(missing);
      const entries: Record<string, unknown> = {};
      for (const analysis of analyses) {
        rules.set(analysis.gameId, analysis.rulesVersion);
        const game = games.get(analysis.gameId);
        const entry = game ? indexEntryFor(game, analysis, accounts) : null;
        if (entry) entries[analysis.gameId] = entry;
      }
      if (Object.keys(entries).length > 0) {
        await local.addStudyIndexEntries(entries).catch(() => {});
      }
    }
    if (preparing !== mine) return;
    store = saved;
    knownRules = rules;
    knownIds = new Set(summaries.map((summary) => summary.gameId));
  })().catch(() => {
    // Storage could not be read: tried again at the next tick.
    if (preparing === mine) preparing = null;
  });
  return mine;
}

function orderInput(): OrderInput | null {
  if (!store || !knownRules) return null;
  const { games, summaries, progress } = useApp.getState();
  const analysedRules = new Map<string, number | undefined>();
  for (const id of Object.keys(summaries)) {
    // Analysed since the start (the review, a rebuild, the background): current rules.
    analysedRules.set(id, knownIds.has(id) ? knownRules.get(id) : RULES_VERSION);
  }
  return {
    games,
    analysedRules,
    opened: new Set(Object.keys(progress)),
    failures: store.failures,
    appVersion: __APP_VERSION__,
    current: store.current,
  };
}

function askLock(): void {
  if (holdsLock || lockAsked) return;
  if (typeof navigator === 'undefined' || !navigator.locks) {
    holdsLock = true; // no Web Locks (older Safari): this tab is the only one that can tell
    return;
  }
  lockAsked = true;
  void navigator.locks
    .request(LOCK, { ifAvailable: true }, (lock) => {
      lockAsked = false;
      if (!lock) {
        lockRefused = true;
        return;
      }
      lockRefused = false;
      holdsLock = true;
      evaluate();
      // Kept until the page closes: one tab is the background's.
      return new Promise<void>(() => {});
    })
    .catch(() => {
      lockAsked = false;
    });
}

function queueBusy(): boolean {
  const { running, waiting, held } = useAnalysisQueue.getState();
  return running !== null || waiting.length > 0 || held;
}

/** Reads every signal, decides, and starts or stops the job. */
function evaluate(): void {
  const now = Date.now();
  const on = enabled() && !stopped;
  const app = useApp.getState();
  const engines = userEnginesInUse();
  const busy = queueBusy();
  if (!visible || busy || engines > 0) clearSince = now;
  if (on) {
    askLock();
    if (!fileReady && !loadFailed && !fileChecking) {
      fileChecking = true;
      void engineFileReady()
        .catch(() => false)
        .then((ready) => {
          fileChecking = false;
          if (!fileChecked) {
            fileChecked = true;
            if (!ready) evaluate();
          }
          if (ready && !fileReady) {
            fileReady = true;
            evaluate();
          }
        });
    }
  }
  const signals: BackgroundSignals = {
    enabled: on,
    loaded: app.loaded,
    hasAccounts: app.accounts !== null,
    syncing: app.refresh === 'loading',
    visible,
    queueBusy: busy,
    userEngines: engines,
    holdsLock,
    engineFileReady: fileReady && !loadFailed,
    power,
    hasWork: true,
    openedAt,
    clearSince,
    restUntil,
    now,
    startDelayMs: timing.startDelayMs,
    resumeQuietMs: timing.resumeQuietMs,
  };
  // What is saved is read only once it could run (after the start delay and the quiet period):
  // nothing is read at the app's start, and it may read every analysis once (the Study index).
  if (
    backgroundState(signals) === 'running' &&
    app.accounts &&
    (!preparing || preparedFor !== app.accounts)
  ) {
    void prepare().then(evaluate);
  }
  const input = orderInput();
  const next = input ? nextJob(input, RULES_VERSION) : null;
  const state = backgroundState({
    ...signals,
    loaded: app.loaded && input !== null,
    hasWork: input === null || next !== null || job !== null,
  });
  if (state !== 'running') stopJob();
  else if (!job && next) runJob(next);
  // Every game done and nothing in the way: Study may want older games.
  if (
    state === 'done' &&
    input !== null &&
    !job &&
    backgroundState({ ...signals, loaded: app.loaded, hasWork: true }) === 'running'
  ) {
    maybeBackfill(now);
  }
  const left = input ? workLeft(input, RULES_VERSION) : { done: 0, total: 0 };
  const view = useBackground.getState();
  const current = job?.gameId ?? null;
  const reason: BackgroundReason | null =
    state === 'blocked'
      ? power === 'save-data'
        ? 'save-data'
        : 'battery'
      : state !== 'waiting'
        ? null
        : lockRefused && !holdsLock
          ? 'other-tab'
          : loadFailed || (fileChecked && !fileReady)
            ? 'engine-file'
            : 'start';
  if (
    view.state !== state ||
    view.reason !== reason ||
    view.done !== left.done ||
    view.total !== left.total ||
    view.current !== current
  ) {
    useBackground.setState({ state, reason, done: left.done, total: left.total, current });
  }
  schedule();
}

/** Keeps the tick going while it may still start by itself (a countdown, a lock, the file). */
function schedule(): void {
  const on = enabled() && !stopped;
  if (on && timer === undefined) timer = setInterval(evaluate, TICK_MS);
  else if (!on && timer !== undefined) {
    clearInterval(timer);
    timer = undefined;
  }
}

/** Stops the running job: nothing of it is saved. The engine closes now. */
function stopJob(): void {
  if (!job) return;
  addWork(job.gameId);
  const stoppedHandle = handle;
  job = null;
  handle = null;
  token = null;
  stoppedHandle?.cancel();
  backgroundAnalyzeGame.release();
}

async function saveStore(change: (state: BackgroundStore) => void): Promise<void> {
  if (!store) return;
  change(store);
  await local.setBackgroundState(store).catch(() => {});
}

async function keepIndexEntry(game: GameRecord, analysis: GameAnalysis): Promise<void> {
  const entry = indexEntryFor(game, analysis, useApp.getState().accounts);
  if (entry) await local.putStudyIndexEntry(game.id, entry).catch(() => {});
}

function runJob(next: BackgroundJob): void {
  const game = useApp.getState().games.find((candidate) => candidate.id === next.gameId);
  if (!game) return;
  const mine = {};
  token = mine;
  job = next;
  const finish = () => {
    if (token !== mine) return;
    job = null;
    handle = null;
    token = null;
    void saveStore((state) => {
      state.current = null;
    }).then(evaluate);
  };
  void saveStore((state) => {
    state.current = game.id;
  });
  if (next.kind === 'rebuild') {
    // Saved under older rules: rebuilt from its own evaluations, no engine, no rest.
    void loadCurrentAnalysis(game).then(
      async (rebuilt) => {
        if (token !== mine) return;
        if (rebuilt) {
          await keepIndexEntry(game, rebuilt);
          knownRules?.set(game.id, RULES_VERSION);
          finish();
        } else analyse(game, mine, finish);
      },
      () => finish(),
    );
    return;
  }
  analyse(game, mine, finish);
}

function analyse(game: GameRecord, mine: object, finish: () => void): void {
  runStartedAt = Date.now();
  handle = backgroundAnalyzeGame(game, analysisOptions(), (event) => {
    if (token !== mine) return;
    if (event.type === 'completed') {
      const workMs = addWork(game.id);
      workSpent.delete(game.id);
      handle = null;
      void (async () => {
        try {
          await local.putAnalysis(event.analysis, game);
        } catch {
          if (token !== mine) return;
          await saveStore((state) => fail(state, game.id, 'save-failed'));
          finish();
          return;
        }
        if (token !== mine) return;
        // Before the summary, which makes the Study hub read the index again.
        await keepIndexEntry(game, event.analysis);
        await local.addBackgroundAnalysed(game.id).catch(() => {});
        if (token !== mine) return;
        knownRules?.set(game.id, RULES_VERSION);
        useApp.getState().addSummary({
          gameId: game.id,
          white: event.analysis.white.accuracy,
          black: event.analysis.black.accuracy,
        });
        restUntil = Date.now() + restAfter(workMs, timing.dutyCycle);
        finish();
      })();
    } else if (event.type === 'failed') {
      handle = null;
      const { code, detail } = event.error;
      if (code === 'cancelled') return;
      addWork(game.id);
      if (code === 'engine-load-failed') {
        // Not on the device after all, or it would not start: not counted against the game.
        if (isNotOnDevice(event.error)) fileReady = false;
        loadFailed = true;
        void checkAfterLoadFailure(event.error);
        finish();
        return;
      }
      void saveStore((state) => fail(state, game.id, detail ? `${code}: ${detail}` : code)).then(
        finish,
      );
    }
  });
}

/** Asks for older games when it is time to look again (R4 Task 9). */
function maybeBackfill(now: number): void {
  if (backfill !== 'idle') return;
  const { accounts, games, summaries } = useApp.getState();
  const seen = [accounts, games, summaries];
  const changed = seen.some((value, i) => value !== backfillSeen[i]);
  const recheck = timing.backfillRecheckMs ?? BACKFILL_RECHECK_MS;
  if (!changed && now - backfillCheckedAt < recheck) return;
  backfillSeen = seen;
  backfillCheckedAt = now;
  backfill = 'asking';
  const controller = new AbortController();
  backfillAbort = controller;
  void askOlder(controller.signal)
    .catch((): 'failed' => 'failed')
    .then((outcome) => {
      if (backfillAbort !== controller) return;
      backfillAbort = null;
      backfill = outcome === 'failed' ? 'off' : 'idle';
      // A page left unstored (a sync, a change of accounts), or one with nothing new: looks
      // again at once (once the sync is over).
      if (outcome === 'dropped' || outcome === 'moved') backfillSeen = [];
      evaluate();
    });
}

/**
 * One page of older games: counts the open puzzles, picks the account and the page
 * (`backfillRequest`), reads it, and stores what is new. Nothing is stored once the accounts
 * changed (Clear saved data, Disconnect), while an update from the sites runs, or once stopped.
 */
async function askOlder(
  signal: AbortSignal,
): Promise<'none' | 'stored' | 'moved' | 'dropped' | 'failed'> {
  const started = accountsGeneration();
  const app = useApp.getState();
  /** The accounts are as they were and nothing stopped it: writes may go on. */
  const alive = () =>
    !signal.aborted &&
    accountsGeneration() === started &&
    useApp.getState().accounts === app.accounts;
  /** And no update from the sites runs: a page may be stored. */
  const holds = () => alive() && useApp.getState().refresh !== 'loading';
  const [index, results, analysedByBackground] = await Promise.all([
    local.getStudyIndex(),
    local.getStudyResults(),
    local.getBackgroundAnalysed(),
  ]);
  const { list } = puzzlesFromIndex(
    index,
    new Map(app.games.map((game) => [game.id, game])),
    app.accounts,
  );
  const rows = await Promise.all(
    connectedAccounts(app.accounts).map(async ({ source, username }) => {
      const owner = ownerKey(source, username);
      const [games, cursor] = await Promise.all([local.listGames(owner), local.getBackfill(owner)]);
      const account: BackfillAccount = {
        site: source,
        cursor,
        start: backfillStart(games, analysedByBackground),
        stored: games.length,
      };
      return { owner, username, known: new Set(games.map((game) => game.id)), account };
    }),
  );
  const pick = backfillRequest({
    accounts: rows.map((row) => row.account),
    openPuzzles: openPuzzles(list.puzzles, results),
    allAnalysed: true,
    now: Date.now(),
  });
  if (!pick || !holds()) return 'none';
  backfillAsked += 1;
  const row = rows[pick.index]!;
  const { request } = pick;
  let fresh: GameRecord[];
  let page: BackfillPage;
  if (request.site === 'lichess') {
    const got = await fetchLichessOlder(row.username, request, { signal });
    if (signal.aborted) return 'dropped';
    if (!got.ok) return 'failed';
    fresh = got.games.filter((game) => !row.known.has(game.id));
    page = { site: 'lichess', stored: [], oldest: got.oldest, full: got.full };
  } else {
    const archives = chessComArchives.get(row.username);
    const got = await fetchChessComMonth(
      row.username,
      { ...request, known: row.known, ...(archives ? { archives } : {}) },
      { signal },
    );
    if (signal.aborted) return 'dropped';
    if (!got.ok) return 'failed';
    chessComArchives.set(row.username, got.archives);
    fresh = got.games.filter((game) => !row.known.has(game.id));
    page = { site: 'chesscom', stored: [], month: got.month, olderLeft: got.olderLeft };
  }
  if (!holds()) return 'dropped';
  page.stored = fresh.map((game) => game.id);
  // The cursor is saved before the trim: the games it lists keep their places (`gamesToDrop`).
  const cursor = advanceBackfill(row.account.cursor, page, new Set([...row.known, ...page.stored]));
  if (fresh.length > 0) await local.putGames(fresh, row.owner);
  if (!alive()) return 'dropped';
  await local.setBackfill(row.owner, cursor);
  // Nothing new on the page (games already stored, variants): on to the next one.
  if (fresh.length === 0) return 'moved';
  if (!alive()) return 'dropped';
  await local.trimOwner(row.owner, queuedGames()).catch(() => {});
  if (!alive()) return 'dropped';
  await useApp.getState().reloadGames();
  return 'stored';
}

function fail(state: BackgroundStore, gameId: string, code: string): void {
  const before = state.failures[gameId];
  const tries = before && before.version === __APP_VERSION__ ? before.tries : 0;
  state.failures = {
    ...state.failures,
    [gameId]: {
      tries: tries + 1,
      code,
      version: __APP_VERSION__,
      at: Date.now(),
    },
  };
}

/**
 * Starts watching once, when the app starts. Reads the address flag where it is allowed, and on
 * the dev server the fast mode of the e2e tests.
 */
export function startBackground(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  const allowed = backgroundFlagAllowed();
  applyBackgroundFlag(location.search, allowed);
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('bgFast')) {
    timing = { startDelayMs: 1_000, resumeQuietMs: 1_000, dutyCycle: 1, backfillRecheckMs: 1_000 };
  }
  openedAt = Date.now();
  clearSince = openedAt;
  visible = document.visibilityState === 'visible';
  document.addEventListener('visibilitychange', () => {
    visible = document.visibilityState === 'visible';
    evaluate();
  });
  // Leaving the page stops the engine; a page brought back from the back/forward cache waits.
  window.addEventListener('pagehide', () => {
    visible = false;
    stopJob();
  });
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    visible = document.visibilityState === 'visible';
    clearSince = Date.now();
    evaluate();
  });
  useAnalysisQueue.subscribe(evaluate);
  useApp.subscribe((state, before) => {
    if (state.accounts !== before.accounts && stopped && state.accounts !== stoppedFor) {
      stopped = false;
    }
    if (
      state.accounts !== before.accounts ||
      state.loaded !== before.loaded ||
      state.refresh !== before.refresh ||
      state.games !== before.games ||
      state.summaries !== before.summaries ||
      state.progress !== before.progress
    ) {
      evaluate();
    }
  });
  onUserEngines(() => evaluate());
  onBackgroundSetting(() => evaluate());
  // Chromium tells the battery and Data Saver; elsewhere this stays 'ok' (Task 8).
  watchPower((verdict) => {
    power = verdict;
    evaluate();
  });
  if (allowed) {
    // For the e2e tests and for watching it on the preview build (Settings shows only a line).
    (window as unknown as { __cbmBackground?: () => object }).__cbmBackground = () => ({
      ...useBackground.getState(),
      fileReady,
      backfill,
      backfillAsked,
    });
  }
  evaluate();
}

/**
 * Stops the running game at once, before saved data is deleted (Disconnect, Clear saved data):
 * nothing of it is written afterwards. It starts again only once the accounts have changed.
 */
export function stopBackground(): void {
  stopped = true;
  stoppedFor = useApp.getState().accounts;
  stopJob();
  // A page of older games on its way is dropped, not stored.
  backfillAbort?.abort();
  backfillAbort = null;
  backfill = 'idle';
  preparing = null;
  preparedFor = null;
  store = null;
  knownRules = null;
  evaluate();
}
