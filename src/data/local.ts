/**
 * What the app keeps on this device (BRIEF-UI section 1: no accounts, everything local), in
 * IndexedDB through `idb`. Added for the redesign as its own module.
 *
 * - `games`: every game the app has seen, with the account it came from, or `OTHER_GAMES` for a
 *   game opened from Search, a link or pasted PGN. Version 1 kept null there, which IndexedDB
 *   cannot index, so those games could not be listed (Fable review A6-06); version 2 moves them.
 * - `analyses`: finished analyses, checked against the contract before they are saved.
 * - `summaries`: the two accuracies of each analysed game, small enough to read all at once for
 *   the lists.
 * - `kv`: the connected accounts, the last ratings seen, where the user stopped in each game, the
 *   mirror profile of each account (`mirror:<owner>`, 1.4) and its M6 adjustment
 *   (`mirror-adjust:<owner>`), which saved games are Mirror games
 *   (`mirrorGames`, 1.4), the
 *   Chess.com months already stored, how each account's games were imported (`import:<owner>`),
 *   the result of each Study puzzle tried (`study:results`, R2), and the background analysis (R4):
 *   where it stands (`background:state`) and which games it analysed (`background:analysed`); the
 *   Study puzzles of each analysed game (`study:index`, R4 Task 5), kept as given; how far
 *   back each account's older games have been read (`backfill:<owner>`, R4 Task 9); and the public
 *   puzzles of each topic opened (`public:puzzles:<topic>`, R5), kept as given.
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { validateGameAnalysis, type GameAnalysis, type GameRecord } from '@/contract';
import { validPlayedAt, withValidDate } from './dates';
import type { ImportSummary } from './importSummary';
import { BACKGROUND_KEEP, gamesToDrop, KEEP_PER_ACCOUNT } from './keep';
import { mirrorEntriesOf } from './mirrorOwner';
import type { AccountSource, RatedClass } from './ratings';

export interface Accounts {
  lichess: string | null;
  chesscom: string | null;
  /** The account Home and My Games show: the first one connected. */
  primary: AccountSource;
}

export interface RatingShown {
  rating: number | null;
  /** Change to show next to it; null for none or unknown. */
  change: number | null;
}
export type RatingsShown = Record<RatedClass, RatingShown>;

export interface ReviewProgress {
  ply: number;
  flipped: boolean;
  /** ms since 1970: when the user last left this game. */
  at: number;
}

/** How a Study puzzle went the last time it was tried (R2). Puzzle ids are `<gameId>#<ply>`. */
export interface StudyResult {
  result: 'solved' | 'failed' | 'shown';
  /** When, in milliseconds since 1970. */
  at: number;
  tries: number;
  /** A hint was asked for on the way (Study, owner 2026-12-07); solved still counts as solved. */
  hint?: true;
}

export interface AnalysisSummary {
  gameId: string;
  white: number;
  black: number;
}

/**
 * Where the background analysis stands (R4), kept so a closed app continues at the next open
 * (decision 12). `current`: the game it was analysing. `failures`: games that failed, per game, so
 * one that fails twice in the same app version is skipped (`nextJob`).
 */
export interface BackgroundStore {
  current: string | null;
  failures: Record<string, BackgroundFailure>;
}

/**
 * How far back the background has read an account's older games (R4 Task 9, `backfill:<owner>`).
 * Its own record, not the sync's: the sync's `dropped:` ids and `chesscom-months:` would hide
 * exactly these games (spec 6).
 */
export interface BackfillCursor {
  /** Lichess: the next page holds games started before this (ms). Null: from the account's start. */
  before: number | null;
  /** Chess.com: the archive month read last, `YYYY/MM`. Null: none yet. */
  month: string | null;
  /** Nothing older within the limit: the account is not asked again. */
  exhausted: boolean;
  /**
   * The games the back-fill stored, while they are stored. Until analysed they keep their places
   * in the trim ahead of other unanalysed games; Mirror never learns from them (owner, 2026-12-14).
   */
  added: string[];
}

export const EMPTY_BACKFILL: BackfillCursor = {
  before: null,
  month: null,
  exhausted: false,
  added: [],
};

/** What was stored under `backfill:<owner>`, or the empty cursor for anything malformed. */
export function backfillOf(value: unknown): BackfillCursor {
  if (typeof value !== 'object' || value === null) return { ...EMPTY_BACKFILL, added: [] };
  const { before, month, exhausted, added } = value as Partial<BackfillCursor>;
  return {
    before: typeof before === 'number' && Number.isFinite(before) ? before : null,
    month: typeof month === 'string' && /^\d{4}\/\d{2}$/.test(month) ? month : null,
    exhausted: exhausted === true,
    added: Array.isArray(added) ? added.filter((id): id is string => typeof id === 'string') : [],
  };
}

export interface BackgroundFailure {
  tries: number;
  /** The `AnalysisError` code of the last failure. */
  code: string;
  /** The app version it failed in. */
  version: string;
  /** When, in milliseconds since 1970. */
  at: number;
}

/** The owner of games opened from Search, a link or pasted PGN: no connected account. */
export const OTHER_GAMES = 'other';

interface StoredGame {
  id: string;
  /** `ownerKey(...)` of an account, or OTHER_GAMES. */
  owner: string;
  playedAt: string | null;
  /** ms since 1970: when the user last opened it. Other games only. */
  openedAt?: number;
  game: GameRecord;
}

interface Schema extends DBSchema {
  games: { key: string; value: StoredGame; indexes: { owner: string } };
  analyses: { key: string; value: GameAnalysis };
  summaries: { key: string; value: AnalysisSummary };
  kv: { key: string; value: unknown };
}

/** "lichess:ni5hu": the key of one account's games. */
export function ownerKey(source: AccountSource, username: string): string {
  return `${source}:${username.trim().toLowerCase()}`;
}

/**
 * Told when a write fails (Fable review A6-01): a full device, or storage taken away after the app
 * opened. The screens show a note; the failed call still rejects for its caller.
 */
const writeFailureListeners = new Set<() => void>();
export function onWriteFailure(listener: () => void): () => void {
  writeFailureListeners.add(listener);
  return () => writeFailureListeners.delete(listener);
}
/** Errors of writes, told to the listeners once the write has failed for good (below). */
const failedWrites = new WeakSet<object>();
async function writing<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (typeof error === 'object' && error !== null) failedWrites.add(error);
    throw error;
  }
}

function tellWriteFailure(error: unknown): void {
  if (typeof error === 'object' && error !== null && failedWrites.has(error)) {
    for (const listener of writeFailureListeners) listener();
  }
}

/**
 * The browser closed the app's connection (Fable review 1.1 B4-05): site data cleared or evicted
 * while the app is open, or the connection closed for another reason. The error names differ:
 * "The database connection is closing" (InvalidStateError), "Connection is closing because of…"
 * (UnknownError).
 */
function lostConnection(error: unknown): boolean {
  if (!(error instanceof Error) && !(error instanceof DOMException)) return false;
  return (
    error.name === 'InvalidStateError' ||
    // A transaction under way when the connection went is aborted; a full device aborts one
    // too, and then fails again on the new connection, which is when it is reported.
    error.name === 'AbortError' ||
    /connection is clos|database is clos|connection was closed/i.test(error.message)
  );
}

/** The waits before opening again after `openedAfterClose` below, in ms. */
const REOPEN_WAITS = [20, 100, 400];

/**
 * An open asked for while the browser is still closing the old connection is refused with
 * AbortError ("The connection was closed"), though the next one works (measured in Edge,
 * 2026-12-31). `reopening` opens in that very moment and tries once, so a close while the app was
 * starting ended on the screen that says the browser blocks saving. Any other refusal is real.
 */
async function openedAfterClose<T>(open: () => Promise<T>): Promise<T> {
  for (const wait of REOPEN_WAITS) {
    try {
      return await open();
    } catch (error) {
      if (!(error instanceof DOMException) || error.name !== 'AbortError') throw error;
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
  return open();
}

let opening: Promise<IDBPDatabase<Schema>> | null = null;
function db(): Promise<IDBPDatabase<Schema>> {
  if (opening) return opening;
  // A refused open is not kept, so "Try again" can open again.
  const thisOpen: Promise<IDBPDatabase<Schema>> = openedAfterClose(() =>
    openDB<Schema>('chessbyme', 2, {
      // Closed by the browser: the next use opens it again (Fable review 1.1 B4-05).
      terminated() {
        if (opening === thisOpen) opening = null;
      },
      // A newer version of the app (another tab) needs the database: let it go, open again later.
      blocking(_current, _blocked, event) {
        (event.target as IDBDatabase).close();
        if (opening === thisOpen) opening = null;
      },
      async upgrade(database, oldVersion, _newVersion, transaction) {
        if (oldVersion < 1) {
          const games = database.createObjectStore('games', { keyPath: 'id' });
          games.createIndex('owner', 'owner');
          database.createObjectStore('analyses', { keyPath: 'gameId' });
          database.createObjectStore('summaries', { keyPath: 'gameId' });
          database.createObjectStore('kv');
        }
        if (oldVersion === 1) {
          // Version 1 kept other games with owner null, outside the owner index.
          let cursor = await transaction.objectStore('games').openCursor();
          while (cursor) {
            if ((cursor.value.owner as string | null) === null) {
              await cursor.update({ ...cursor.value, owner: OTHER_GAMES });
            }
            cursor = await cursor.continue();
          }
        }
      },
    }),
  ).catch((error: unknown) => {
    if (opening === thisOpen) opening = null;
    throw error;
  });
  opening = thisOpen;
  return thisOpen;
}

/** How many ids of games dropped by `trimOwner` are remembered per account. */
const DROPPED_KEPT = 1000;

/** The results of the Study puzzles, in `kv`. Kept when an account is removed: the ids of games
 *  no longer stored simply never come up. */
const STUDY_RESULTS = 'study:results';

/** Where the background analysis stands, in `kv` (R4). */
const BACKGROUND_STATE = 'background:state';
/** The ids of the games the background analysed, in `kv` (R4): the keep cap applies to them. */
const BACKGROUND_ANALYSED = 'background:analysed';

/** What was stored under BACKGROUND_STATE, or the empty state for anything else. */
function backgroundStateOf(value: unknown): BackgroundStore {
  if (typeof value !== 'object' || value === null) return { current: null, failures: {} };
  const { current, failures } = value as Partial<BackgroundStore>;
  return {
    current: typeof current === 'string' ? current : null,
    failures: typeof failures === 'object' && failures !== null ? { ...failures } : {},
  };
}

function backgroundAnalysedOf(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
}

/**
 * The Study puzzle index (R4 Task 5, `src/ui/study/studyIndex.ts`): one entry per analysed game,
 * kept as given. An entry goes when its analysis is saved again or its game is deleted.
 */
const STUDY_INDEX = 'study:index';
const STUDY_INDEX_VERSION = 1;

export interface StoredStudyIndex {
  version: typeof STUDY_INDEX_VERSION;
  entries: Record<string, unknown>;
}

function studyIndexOf(value: unknown): StoredStudyIndex {
  const stored = value as Partial<StoredStudyIndex> | undefined;
  return stored?.version === STUDY_INDEX_VERSION &&
    typeof stored.entries === 'object' &&
    stored.entries !== null
    ? { version: STUDY_INDEX_VERSION, entries: { ...stored.entries } }
    : { version: STUDY_INDEX_VERSION, entries: {} };
}

/** Takes these games' entries out of the Study index, in the caller's transaction. */
async function dropStudyEntries(
  kv: { get(key: string): Promise<unknown>; put(value: unknown, key: string): Promise<unknown> },
  ids: ReadonlySet<string>,
): Promise<void> {
  const stored = await kv.get(STUDY_INDEX);
  if (stored === undefined) return;
  const index = studyIndexOf(stored);
  if (!Object.keys(index.entries).some((id) => ids.has(id))) return;
  for (const id of ids) delete index.entries[id];
  await kv.put(index, STUDY_INDEX);
}

/** Set in `kv` once the stored dates have been checked (1.1.1). */
const DATES_REPAIRED = 'repaired:dates';

/** The row with an impossible date read as no date, in the row and in its game (B4-04). */
function validRow(row: StoredGame): StoredGame {
  const playedAt = validPlayedAt(row.playedAt);
  const game = withValidDate(row.game);
  return playedAt === row.playedAt && game === row.game ? row : { ...row, playedAt, game };
}

function newestFirst(a: StoredGame, b: StoredGame): number {
  return (b.playedAt ?? '').localeCompare(a.playedAt ?? '');
}

const store = {
  async getAccounts(): Promise<Accounts | null> {
    return ((await (await db()).get('kv', 'accounts')) as Accounts | undefined) ?? null;
  },
  async setAccounts(accounts: Accounts | null): Promise<void> {
    await writing(async () => {
      const d = await db();
      if (accounts) await d.put('kv', accounts, 'accounts');
      else await d.delete('kv', 'accounts');
    });
  },

  async listGames(owner: string): Promise<GameRecord[]> {
    const rows = (await (await db()).getAllFromIndex('games', 'owner', owner)).map(validRow);
    return rows.sort(newestFirst).map((row) => row.game);
  },
  /**
   * Games opened from Search, a link or pasted PGN: the one opened last first. "Opened" is the
   * later of when it was saved from those places and when the user last left its review (a game
   * reopened from the list is not saved again).
   */
  async listOtherGames(): Promise<GameRecord[]> {
    const d = await db();
    const [rows, progress] = await Promise.all([
      d.getAllFromIndex('games', 'owner', OTHER_GAMES),
      d.get('kv', 'progress') as Promise<Record<string, ReviewProgress> | undefined>,
    ]);
    const opened = (row: StoredGame) => Math.max(row.openedAt ?? 0, progress?.[row.id]?.at ?? 0);
    return rows
      .map(validRow)
      .sort((a, b) => opened(b) - opened(a) || newestFirst(a, b))
      .map((row) => row.game);
  },
  /**
   * The ids of the games of an account the app has: stored, or dropped by `trimOwner` as too old
   * to keep. Read without the games themselves (Fable review 1.1 B5-01).
   */
  async knownGameIds(owner: string): Promise<string[]> {
    const d = await db();
    const [stored, dropped] = await Promise.all([
      d.getAllKeysFromIndex('games', 'owner', owner),
      d.get('kv', `dropped:${owner}`) as Promise<string[] | undefined>,
    ]);
    return [...stored, ...(dropped ?? [])];
  },
  async getGame(id: string): Promise<GameRecord | null> {
    const row = await (await db()).get('games', id);
    return row ? validRow(row).game : null;
  },
  /**
   * Stores "no date" for every game saved with a date that is not a real one (1.1.1, Fable review
   * 1.1 B4-04: a pasted `[Date "2024.00.00"]` was kept as `2024-00-00T00:00:00Z` and broke
   * My Games › Others). The lists already read such a date as none; this fixes what is stored,
   * once per device (a mark in `kv`). Returns how many games were repaired.
   */
  async repairDates(): Promise<number> {
    const d = await db();
    if (await d.get('kv', DATES_REPAIRED)) return 0;
    return writing(async () => {
      const tx = d.transaction(['games', 'kv'], 'readwrite');
      let repaired = 0;
      let cursor = await tx.objectStore('games').openCursor();
      while (cursor) {
        const fixed = validRow(cursor.value);
        if (fixed !== cursor.value) {
          await cursor.update(fixed);
          repaired += 1;
        }
        cursor = await cursor.continue();
      }
      await tx.objectStore('kv').put(true, DATES_REPAIRED);
      await tx.done;
      return repaired;
    });
  },
  /**
   * Saves games under an account, or (owner null) as games the user opened: those are kept under
   * OTHER_GAMES and marked opened now. A game already kept under an account stays under it.
   */
  async putGames(games: readonly GameRecord[], owner: string | null): Promise<void> {
    await writing(async () => {
      const tx = (await db()).transaction('games', 'readwrite');
      const now = Date.now();
      for (const record of games) {
        const game = withValidDate(record);
        const before = await tx.store.get(game.id);
        const kept = owner ?? before?.owner ?? OTHER_GAMES;
        const openedAt = owner === null ? now : before?.openedAt;
        await tx.store.put({
          id: game.id,
          owner: kept,
          playedAt: game.playedAt,
          ...(kept === OTHER_GAMES && openedAt !== undefined ? { openedAt } : {}),
          game,
        });
      }
      await tx.done;
    });
  },

  /**
   * Keeps an account's newest `keep` games (Fable review A6-02) and deletes older ones, except
   * games that are analysed, that the user has opened, or that are in `protect` (waiting to be
   * analysed). Games the background analysed (R4) and the user has not opened are kept up to the
   * newest `BACKGROUND_KEEP`; older ones go with their analysis. Returns how many were deleted.
   */
  async trimOwner(
    owner: string,
    protect: ReadonlySet<string> = new Set(),
    keep: number = KEEP_PER_ACCOUNT,
  ): Promise<number> {
    return writing(async () => {
      const tx = (await db()).transaction(['games', 'analyses', 'summaries', 'kv'], 'readwrite');
      const games = tx.objectStore('games');
      const rows = await games.index('owner').getAll(owner);
      let drop: string[] = [];
      if (rows.length > Math.min(keep, BACKGROUND_KEEP)) {
        const kv = tx.objectStore('kv');
        const progress = ((await kv.get('progress')) as Record<string, ReviewProgress>) ?? {};
        const background = new Set(backgroundAnalysedOf(await kv.get(BACKGROUND_ANALYSED)));
        const kept = new Set<string>(protect);
        for (const id of Object.keys(progress)) kept.add(id);
        for (const id of await tx.objectStore('analyses').getAllKeys()) {
          if (!background.has(id)) kept.add(id);
        }
        // Older games the back-fill brought wait first, within the same places (R4 Task 9).
        const waiting = new Set(backfillOf(await kv.get(`backfill:${owner}`)).added);
        drop = gamesToDrop(rows, kept, keep, { ids: background, cap: BACKGROUND_KEEP }, waiting);
        for (const id of drop) await games.delete(id);
        const dropped = new Set(drop);
        if ([...background].some((id) => dropped.has(id))) {
          // A background analysis goes with its game: the cap is there to save room.
          for (const id of drop) {
            if (!background.has(id)) continue;
            await tx.objectStore('analyses').delete(id);
            await tx.objectStore('summaries').delete(id);
          }
          await kv.put(
            [...background].filter((id) => !dropped.has(id)),
            BACKGROUND_ANALYSED,
          );
          await dropStudyEntries(kv, dropped);
        }
        if (drop.length > 0) {
          // Remembered, so the site's copy of a dropped game is not read again at every update
          // (Fable review 1.1 B5-01). The newest DROPPED_KEPT only: older ones are in no month the
          // app reads.
          const key = `dropped:${owner}`;
          const before = ((await kv.get(key)) as string[] | undefined) ?? [];
          await kv.put([...new Set([...drop, ...before])].slice(0, DROPPED_KEPT), key);
        }
      }
      await tx.done;
      return drop.length;
    });
  },

  /**
   * How many of an account's games count towards KEEP_PER_ACCOUNT: the ones not analysed by the
   * user, not opened and not in `protect`. The import walks back until this plus the new games
   * reaches the limit (docs/import-depth-plan.md, risk "trim fights the walk"). Games the
   * background analysed (R4) count: else, once it had analysed them all, every update would walk
   * further back for games to fill their places (spec 4.3).
   */
  async keptCount(owner: string, protect: ReadonlySet<string> = new Set()): Promise<number> {
    const d = await db();
    const [ids, analysed, progress, background] = await Promise.all([
      d.getAllKeysFromIndex('games', 'owner', owner),
      d.getAllKeys('analyses'),
      d.get('kv', 'progress') as Promise<Record<string, ReviewProgress> | undefined>,
      d.get('kv', BACKGROUND_ANALYSED),
    ]);
    const byBackground = new Set(backgroundAnalysedOf(background));
    const kept = new Set<string>([
      ...protect,
      ...analysed.filter((id) => !byBackground.has(id)),
      ...Object.keys(progress ?? {}),
    ]);
    return ids.filter((id) => !kept.has(id)).length;
  },

  /** How an account's games were imported (import depth, `import:<owner>`). */
  async getImportSummary(owner: string): Promise<ImportSummary | null> {
    return ((await (await db()).get('kv', `import:${owner}`)) as ImportSummary | undefined) ?? null;
  },
  async setImportSummary(owner: string, summary: ImportSummary): Promise<void> {
    await writing(async () => {
      await (await db()).put('kv', summary, `import:${owner}`);
    });
  },

  /** The Chess.com months of an account whose games are stored and no longer change. */
  async getChessComMonths(owner: string): Promise<string[]> {
    return ((await (await db()).get('kv', `chesscom-months:${owner}`)) as string[]) ?? [];
  },
  async addChessComMonths(owner: string, months: readonly string[]): Promise<void> {
    if (months.length === 0) return;
    await writing(async () => {
      const tx = (await db()).transaction('kv', 'readwrite');
      const key = `chesscom-months:${owner}`;
      const before = ((await tx.store.get(key)) as string[] | undefined) ?? [];
      await tx.store.put([...new Set([...before, ...months])], key);
      await tx.done;
    });
  },

  async getAnalysis(gameId: string): Promise<GameAnalysis | null> {
    return (await (await db()).get('analyses', gameId)) ?? null;
  },
  /**
   * Keeps a finished analysis; refuses one that breaks the contract. The game's Study index entry
   * goes with the old analysis (`putStudyIndexEntry` writes the new one).
   */
  async putAnalysis(analysis: GameAnalysis, game: GameRecord): Promise<void> {
    const problems = validateGameAnalysis(analysis, game);
    if (problems.length > 0) throw new Error(`Analysis fails the contract: ${problems[0]}`);
    await writing(async () => {
      const tx = (await db()).transaction(['analyses', 'summaries', 'kv'], 'readwrite');
      await tx.objectStore('analyses').put(analysis);
      await tx.objectStore('summaries').put({
        gameId: analysis.gameId,
        white: analysis.white.accuracy,
        black: analysis.black.accuracy,
      });
      // Its Study puzzles are of the analysis before: made again from this one.
      await dropStudyEntries(tx.objectStore('kv'), new Set([analysis.gameId]));
      await tx.done;
    });
  },
  /** The analyses kept for these games, read in one go; games without one are left out. */
  async getAnalyses(gameIds: readonly string[]): Promise<GameAnalysis[]> {
    const tx = (await db()).transaction('analyses');
    const found = await Promise.all(gameIds.map((id) => tx.store.get(id)));
    await tx.done;
    return found.filter((analysis): analysis is GameAnalysis => analysis !== undefined);
  },

  /**
   * Seconds per position of the last games analysed on this device, under `key` (Analyse games,
   * 2026-11-28, `src/ui/app/analysisRate.ts`). Empty when none.
   */
  async getAnalysisRates(key: string): Promise<number[]> {
    const value: unknown = await (await db()).get('kv', key);
    return Array.isArray(value) ? value.filter((n): n is number => typeof n === 'number') : [];
  },
  async setAnalysisRates(key: string, values: readonly number[]): Promise<void> {
    await writing(async () => {
      await (await db()).put('kv', [...values], key);
    });
  },
  /**
   * The mirror profile of an account (mirror mode 1.4, `src/analysis/mirror/profile.ts`), kept as
   * it is given: this layer does not know its shape. Null when there is none.
   */
  async getMirrorProfile(owner: string): Promise<unknown> {
    return (await (await db()).get('kv', `mirror:${owner}`)) ?? null;
  },
  async setMirrorProfile(owner: string, profile: unknown): Promise<void> {
    await writing(async () => {
      await (await db()).put('kv', profile, `mirror:${owner}`);
    });
  },
  /**
   * Which saved games are Mirror games (1.4, plan M5): the games themselves are PGN games of
   * Others; this list, kept as given, tells them apart without a contract change.
   */
  async listMirrorGames(): Promise<unknown[]> {
    const value = await (await db()).get('kv', 'mirrorGames');
    return Array.isArray(value) ? value : [];
  },
  async addMirrorGame(entry: unknown): Promise<void> {
    await writing(async () => {
      const tx = (await db()).transaction('kv', 'readwrite');
      const value = await tx.store.get('mirrorGames');
      await tx.store.put([...(Array.isArray(value) ? value : []), entry], 'mirrorGames');
      await tx.done;
    });
  },
  /**
   * The M6 adjustment of an account's mirror (`src/analysis/mirror/adjust.ts`), kept as given.
   * Its own key, so building the profile again never touches it. Null when there is none.
   */
  async getMirrorAdjust(owner: string): Promise<unknown> {
    return (await (await db()).get('kv', `mirror-adjust:${owner}`)) ?? null;
  },
  async setMirrorAdjust(owner: string, adjust: unknown): Promise<void> {
    await writing(async () => {
      await (await db()).put('kv', adjust, `mirror-adjust:${owner}`);
    });
  },
  /** The next build starts from nothing, and the M6 adjustment goes with the profile. */
  async deleteMirrorProfile(owner: string): Promise<void> {
    await writing(async () => {
      const tx = (await db()).transaction('kv', 'readwrite');
      await tx.store.delete(`mirror:${owner}`);
      await tx.store.delete(`mirror-adjust:${owner}`);
      await tx.done;
    });
  },

  async listSummaries(): Promise<AnalysisSummary[]> {
    return (await db()).getAll('summaries');
  },

  async getRatings(owner: string): Promise<RatingsShown | null> {
    return ((await (await db()).get('kv', `ratings:${owner}`)) as RatingsShown | undefined) ?? null;
  },
  async setRatings(owner: string, ratings: RatingsShown): Promise<void> {
    await writing(async () => {
      await (await db()).put('kv', ratings, `ratings:${owner}`);
    });
  },

  async getProgress(): Promise<Record<string, ReviewProgress>> {
    return ((await (await db()).get('kv', 'progress')) as Record<string, ReviewProgress>) ?? {};
  },
  async setProgress(gameId: string, progress: ReviewProgress): Promise<void> {
    await writing(async () => {
      const tx = (await db()).transaction('kv', 'readwrite');
      const all = ((await tx.store.get('progress')) as Record<string, ReviewProgress>) ?? {};
      all[gameId] = progress;
      await tx.store.put(all, 'progress');
      await tx.done;
    });
  },

  async getStudyResults(): Promise<Record<string, StudyResult>> {
    return ((await (await db()).get('kv', STUDY_RESULTS)) as Record<string, StudyResult>) ?? {};
  },
  /** One puzzle's result, read and written in one transaction so another puzzle's is kept. */
  async setStudyResult(puzzleId: string, result: StudyResult): Promise<void> {
    await writing(async () => {
      const tx = (await db()).transaction('kv', 'readwrite');
      const all = ((await tx.store.get(STUDY_RESULTS)) as Record<string, StudyResult>) ?? {};
      all[puzzleId] = result;
      await tx.store.put(all, STUDY_RESULTS);
      await tx.done;
    });
  },

  /**
   * The public puzzle file of a topic (R5, `publicPuzzles.ts`), kept as it was fetched; undefined
   * when there is none. They name no account, so only `clearAll` deletes them.
   */
  async getPublicPuzzles(topic: string): Promise<unknown> {
    return (await db()).get('kv', `public:puzzles:${topic}`);
  },
  async setPublicPuzzles(topic: string, value: unknown): Promise<void> {
    await writing(async () => {
      await (await db()).put('kv', value, `public:puzzles:${topic}`);
    });
  },

  /** Where the background analysis stands (R4); the empty state when nothing is kept. */
  async getBackgroundState(): Promise<BackgroundStore> {
    return backgroundStateOf(await (await db()).get('kv', BACKGROUND_STATE));
  },
  async setBackgroundState(state: BackgroundStore): Promise<void> {
    await writing(async () => {
      await (await db()).put('kv', state, BACKGROUND_STATE);
    });
  },
  /** The games the background analysed (R4). */
  async getBackgroundAnalysed(): Promise<Set<string>> {
    return new Set(backgroundAnalysedOf(await (await db()).get('kv', BACKGROUND_ANALYSED)));
  },
  /** Adds one game, read and written in one transaction so another write is not lost. */
  async addBackgroundAnalysed(gameId: string): Promise<void> {
    await writing(async () => {
      const tx = (await db()).transaction('kv', 'readwrite');
      const before = backgroundAnalysedOf(await tx.store.get(BACKGROUND_ANALYSED));
      if (!before.includes(gameId)) await tx.store.put([...before, gameId], BACKGROUND_ANALYSED);
      await tx.done;
    });
  },

  /** The Study puzzle index (R4 Task 5); empty when none, or of another version. */
  /** How far back an account's older games have been read (R4 Task 9). */
  async getBackfill(owner: string): Promise<BackfillCursor> {
    return backfillOf(await (await db()).get('kv', `backfill:${owner}`));
  },
  async setBackfill(owner: string, cursor: BackfillCursor): Promise<void> {
    await writing(async () => {
      await (await db()).put('kv', backfillOf(cursor), `backfill:${owner}`);
    });
  },

  async getStudyIndex(): Promise<StoredStudyIndex> {
    return studyIndexOf(await (await db()).get('kv', STUDY_INDEX));
  },
  /** One game's entry, written over the one before (its analysis was just saved). */
  async putStudyIndexEntry(gameId: string, entry: unknown): Promise<void> {
    await writing(async () => {
      const tx = (await db()).transaction('kv', 'readwrite');
      const index = studyIndexOf(await tx.store.get(STUDY_INDEX));
      index.entries[gameId] = entry;
      await tx.store.put(index, STUDY_INDEX);
      await tx.done;
    });
  },
  /**
   * Entries made from saved analyses (the hub, for games it has none of), each written only if
   * the game still has none: an analysis saved meanwhile wrote its own, newer one.
   */
  async addStudyIndexEntries(entries: Record<string, unknown>): Promise<void> {
    if (Object.keys(entries).length === 0) return;
    await writing(async () => {
      const tx = (await db()).transaction('kv', 'readwrite');
      const index = studyIndexOf(await tx.store.get(STUDY_INDEX));
      for (const [id, entry] of Object.entries(entries)) {
        if (!(id in index.entries)) index.entries[id] = entry;
      }
      await tx.store.put(index, STUDY_INDEX);
      await tx.done;
    });
  },

  /**
   * Deletes everything kept for one account (Fable review A2-02): its games, their analyses,
   * its ratings, where the user stopped in its games, and which Chess.com months were stored.
   * Also the Mirror games played against its mirror and their `mirrorGames` entries: they are
   * saved as Others games, but their PGN names the account (security audit 2026-11-29, S-01).
   * Its games also leave the background analysis's state and list, and the Study index (R4).
   */
  async deleteOwner(owner: string): Promise<void> {
    const tx = (await db()).transaction(['games', 'analyses', 'summaries', 'kv'], 'readwrite');
    const kv = tx.objectStore('kv');
    const listed = await kv.get('mirrorGames');
    const mirror = mirrorEntriesOf(Array.isArray(listed) ? listed : [], owner);
    if (Array.isArray(listed) && mirror.kept.length !== listed.length) {
      await kv.put(mirror.kept, 'mirrorGames');
    }
    const ids = [
      ...(await tx.objectStore('games').index('owner').getAllKeys(owner)),
      ...mirror.gameIds,
    ];
    for (const id of ids) {
      await tx.objectStore('games').delete(id);
      await tx.objectStore('analyses').delete(id);
      await tx.objectStore('summaries').delete(id);
    }
    await kv.delete(`ratings:${owner}`);
    // Else a reconnected account would skip the months it no longer has, or games it never got.
    await kv.delete(`chesscom-months:${owner}`);
    await kv.delete(`dropped:${owner}`);
    await kv.delete(`import:${owner}`);
    await kv.delete(`backfill:${owner}`);
    // The mirror of the account is learnt from its games (mirror mode 1.4).
    await kv.delete(`mirror:${owner}`);
    await kv.delete(`mirror-adjust:${owner}`);
    const progress = ((await kv.get('progress')) as Record<string, ReviewProgress>) ?? {};
    const gone = new Set<string>(ids);
    await kv.put(
      Object.fromEntries(Object.entries(progress).filter(([id]) => !gone.has(id))),
      'progress',
    );
    const background = await kv.get(BACKGROUND_STATE);
    if (background !== undefined) {
      const state = backgroundStateOf(background);
      await kv.put(
        {
          current: state.current !== null && gone.has(state.current) ? null : state.current,
          failures: Object.fromEntries(
            Object.entries(state.failures).filter(([id]) => !gone.has(id)),
          ),
        } satisfies BackgroundStore,
        BACKGROUND_STATE,
      );
    }
    const analysed = await kv.get(BACKGROUND_ANALYSED);
    if (analysed !== undefined) {
      await kv.put(
        backgroundAnalysedOf(analysed).filter((id) => !gone.has(id)),
        BACKGROUND_ANALYSED,
      );
    }
    await dropStudyEntries(kv, gone);
    await tx.done;
  },

  /** Deletes everything the app keeps in this database, accounts included (Settings › Storage). */
  async clearAll(): Promise<void> {
    const tx = (await db()).transaction(['games', 'analyses', 'summaries', 'kv'], 'readwrite');
    await Promise.all([
      tx.objectStore('games').clear(),
      tx.objectStore('analyses').clear(),
      tx.objectStore('summaries').clear(),
      tx.objectStore('kv').clear(),
      tx.done,
    ]);
  },
};

/**
 * Every call of `store`, done once more on a newly opened connection when the browser closed the
 * one in use (Fable review 1.1 B4-05). Each call is safe to repeat: reads, puts of the same rows,
 * deletes.
 */
function reopening<T extends Record<string, (...args: never[]) => Promise<unknown>>>(calls: T): T {
  const wrapped: Record<string, unknown> = {};
  for (const [name, call] of Object.entries(calls)) {
    wrapped[name] = async (...args: never[]) => {
      try {
        return await call(...args);
      } catch (error) {
        if (!lostConnection(error)) {
          tellWriteFailure(error);
          throw error;
        }
        opening = null;
        try {
          return await call(...args);
        } catch (again) {
          tellWriteFailure(again);
          throw again;
        }
      }
    };
  }
  return wrapped as T;
}

export const local = reopening(store);

export type LocalStore = typeof local;
