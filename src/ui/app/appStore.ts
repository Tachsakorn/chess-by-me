/**
 * What the screens share: the connected accounts, their games, which games are analysed, the
 * ratings, and where the user stopped in each game. Shows what is saved on the device at once,
 * then updates from the sites in the background (BRIEF-UI 6.1, "loading").
 *
 * With both sites connected (owner, 2026-11-15) the games of both accounts make one list, each
 * site keeps its own ratings, and a site that cannot be reached does not hide the other's games.
 */
import { create } from 'zustand';
import type { GameRecord } from '@/contract';
import { fetchChessComRecent } from '@/data/chesscom';
import {
  mergeChessCom,
  mergeLichess,
  type ImportProgress,
  type ImportSummary,
} from '@/data/importSummary';
import { fetchLichessAccount } from '@/data/lichess';
import {
  local,
  onWriteFailure,
  ownerKey,
  type Accounts,
  type AnalysisSummary,
  type RatingsShown,
  type ReviewProgress,
} from '@/data/local';
import { KEEP_PER_ACCOUNT } from '@/data/keep';
import { checkAccount, fetchRatings, type AccountSource } from '@/data/ratings';
import { connectedAccounts, mergeGames, type ConnectedAccount } from '@/ui/model/accounts';
import { ratingsToShow } from '@/ui/model/games';
import { queuedGames } from './queuedGames';

export type RefreshState = 'idle' | 'loading' | 'done' | 'failed';

interface AppState {
  /** False until what is saved on the device has been read. */
  loaded: boolean;
  accounts: Accounts | null;
  /** The games of every connected account, newest first. */
  games: GameRecord[];
  /**
   * Of those, the older ones the background brought (R4 Task 9, `backfill:<owner>`). Mirror
   * leaves them out: the bot plays as the reader plays now.
   */
  backfilled: ReadonlySet<string>;
  /**
   * Games opened from Search, a game link or pasted PGN, the one opened last first: My Games ›
   * Others (Fable review A6-06, owner 2026-11-15).
   */
  otherGames: GameRecord[];
  summaries: Record<string, AnalysisSummary>;
  progress: Record<string, ReviewProgress>;
  /** Each site's ratings: two rating systems, never added together. */
  ratings: Partial<Record<AccountSource, RatingsShown>>;
  /** Whose ratings Home shows; remembered on the device. */
  ratingsSite: AccountSource | null;
  refresh: RefreshState;
  /** The sites the last update could not reach. */
  failed: AccountSource[];
  /** Of those, the ones that asked the app to slow down (HTTP 429): "try again in a moment". */
  busy: AccountSource[];
  /** How each account's games were imported (import depth): Mirror setup's "N used" line. */
  imports: Partial<Record<AccountSource, ImportSummary>>;
  /** How far the update running now has got, per site; empty when none runs. */
  importProgress: Partial<Record<AccountSource, ImportProgress>>;
  /**
   * Device storage (Fable review A6-01): `unavailable` when the browser refuses it altogether
   * (the app shows a screen that says so), `saveFailed` after a write failed (a full device).
   */
  storage: 'ok' | 'unavailable' | 'saveFailed';
  dismissSaveFailed(): void;

  load(): Promise<void>;
  refreshFromSite(): Promise<void>;
  /**
   * Updates from the sites when the app comes back to the screen, at most once every
   * RETURN_REFRESH_MS (Fable review 1.1 B5-04: an installed app brought back showed no new games
   * until it was closed and opened again).
   */
  refreshOnReturn(): void;
  /** Reads the other games again, after one was opened. */
  reloadOtherGames(): Promise<void>;
  /** Reads the accounts' games again, after the background stored older ones (R4 Task 9). */
  reloadGames(): Promise<void>;
  addSummary(summary: AnalysisSummary): void;
  /** Saves the connected accounts (null: none left) and reads everything again. */
  setAccounts(accounts: Accounts | null): Promise<void>;
  /**
   * Stops what is on its way from the sites (Fable review 1.1 B4-01): an update still running
   * writes nothing once the accounts change. `setAccounts` does it too; call it first when
   * deleting an account's data, so nothing lands between the delete and the change.
   */
  stopUpdates(): void;
  setRatingsSite(site: AccountSource): void;
  saveProgress(gameId: string, progress: ReviewProgress): void;
}

export function primaryAccount(
  accounts: Accounts | null,
): { source: AccountSource; username: string } | null {
  if (!accounts) return null;
  const username = accounts[accounts.primary];
  return username ? { source: accounts.primary, username } : null;
}

const RATINGS_SITE_KEY = 'cbm.ratingsSite';

function readRatingsSite(): AccountSource | null {
  try {
    const value = localStorage.getItem(RATINGS_SITE_KEY);
    return value === 'lichess' || value === 'chesscom' ? value : null;
  } catch {
    return null; // storage blocked: start from the primary account
  }
}

function writeRatingsSite(site: AccountSource): void {
  try {
    localStorage.setItem(RATINGS_SITE_KEY, site);
  } catch {
    // storage blocked: the choice lasts until the app is closed
  }
}

/** The remembered site if it is still connected, else the primary account's. */
function pickRatingsSite(list: readonly ConnectedAccount[]): AccountSource | null {
  const remembered = readRatingsSite();
  if (remembered && list.some((a) => a.source === remembered)) return remembered;
  return list[0]?.source ?? null;
}

async function gamesOf(list: readonly ConnectedAccount[]): Promise<GameRecord[]> {
  const lists = await Promise.all(list.map((a) => local.listGames(ownerKey(a.source, a.username))));
  return mergeGames(lists);
}

/** The games the background's back-fill brought, of every connected account (R4 Task 9). */
async function backfilledOf(list: readonly ConnectedAccount[]): Promise<Set<string>> {
  const cursors = await Promise.all(
    list.map((a) => local.getBackfill(ownerKey(a.source, a.username))),
  );
  return new Set(cursors.flatMap((cursor) => cursor.added));
}

/**
 * Deletes an account's games beyond the newest KEEP_PER_ACCOUNT (Fable review A6-02), never one
 * that is analysed, opened, or waiting in the analysis queue. A failure leaves the games as they
 * are: the update itself went through.
 */
async function trim(owner: string): Promise<void> {
  await local.trimOwner(owner, queuedGames()).catch(() => {});
}

/**
 * Counts changes of the connected accounts. An update from the sites keeps the number it started
 * with and writes nothing once it differs (Fable review 1.1 B4-01).
 */
let generation = 0;

/**
 * The accounts' change count now: the background's back-fill (R4 Task 9) keeps it when it asks
 * for older games and stores nothing once it differs, as an update does.
 */
export function accountsGeneration(): number {
  return generation;
}

/** When the last update from the sites started (ms since 1970). */
let lastRefreshAt = 0;
export const RETURN_REFRESH_MS = 5 * 60 * 1000;

/** A Chess.com name saved in lower case is checked against the profile once a session. */
let chessComCaseChecked = false;

export const useApp = create<AppState>()((set, get) => {
  onWriteFailure(() => {
    if (get().storage === 'ok') set({ storage: 'saveFailed' });
  });

  // A Chess.com name saved before the app read its case from the profile ("someplayer"):
  // ask the profile for the case the site shows, and keep it.
  async function fixChessComCase(started: number) {
    const accounts = get().accounts;
    const name = accounts?.chesscom;
    if (!accounts || !name || chessComCaseChecked || name !== name.toLowerCase()) return;
    chessComCaseChecked = true;
    const result = await checkAccount('chesscom', name);
    if (started !== generation) return;
    if (result.ok && result.username !== name) {
      const next = { ...accounts, chesscom: result.username };
      await local.setAccounts(next);
      set({ accounts: next });
    }
  }

  return {
    loaded: false,
    accounts: null,
    games: [],
    backfilled: new Set(),
    otherGames: [],
    summaries: {},
    progress: {},
    ratings: {},
    ratingsSite: null,
    refresh: 'idle',
    failed: [],
    busy: [],
    imports: {},
    importProgress: {},
    storage: 'ok',

    dismissSaveFailed() {
      if (get().storage === 'saveFailed') set({ storage: 'ok' });
    },

    async load() {
      let saved;
      try {
        const accounts = await local.getAccounts();
        const list = connectedAccounts(accounts);
        const [games, backfilled, otherGames, summaries, progress, ratings, imports] =
          await Promise.all([
            gamesOf(list),
            backfilledOf(list),
            local.listOtherGames(),
            local.listSummaries(),
            local.getProgress(),
            Promise.all(list.map((a) => local.getRatings(ownerKey(a.source, a.username)))),
            Promise.all(list.map((a) => local.getImportSummary(ownerKey(a.source, a.username)))),
          ]);
        saved = {
          accounts,
          list,
          games,
          backfilled,
          otherGames,
          summaries,
          progress,
          ratings,
          imports,
        };
      } catch {
        // The browser does not let the app open its storage: say so instead of a blank page.
        set({ loaded: true, storage: 'unavailable' });
        return;
      }
      const {
        accounts,
        list,
        games,
        backfilled,
        otherGames,
        summaries,
        progress,
        ratings,
        imports,
      } = saved;
      set({
        storage: 'ok',
        loaded: true,
        accounts,
        games,
        backfilled,
        otherGames,
        summaries: Object.fromEntries(summaries.map((s) => [s.gameId, s])),
        progress,
        ratings: Object.fromEntries(
          list.flatMap((a, i) => {
            const saved = ratings[i];
            return saved ? [[a.source, saved]] : [];
          }),
        ),
        ratingsSite: pickRatingsSite(list),
        imports: Object.fromEntries(
          list.flatMap((a, i) => {
            const saved = imports[i];
            return saved ? [[a.source, saved]] : [];
          }),
        ),
      });
      // Dates saved before 1.1.1 that are not real dates are stored as none (B4-04); the lists
      // already read them as none, so nothing waits for this.
      void local.repairDates().catch(() => {});
      if (list.length > 0) void get().refreshFromSite();
    },

    async refreshFromSite() {
      const list = connectedAccounts(get().accounts);
      if (list.length === 0 || get().refresh === 'loading') return;
      set({ refresh: 'loading' });
      lastRefreshAt = Date.now();
      const started = generation;
      /** False once the accounts changed: nothing of this update may be kept then. */
      const current = () => started === generation;

      const failed: AccountSource[] = [];
      const busy: AccountSource[] = [];
      /** Whether any game was stored: if none, the lists on screen are already right (B5-01). */
      let stored = false;
      const updateOne = async ({ source, username }: ConnectedAccount) => {
        const owner = ownerKey(source, username);
        // The games stored that count towards the 200, by trim's rule: the walk goes back
        // until these plus the new ones reach it (docs/import-depth-plan.md).
        const kept = await local.keptCount(owner, queuedGames());
        const known = new Set(await local.knownGameIds(owner));
        const showProgress = (progress: ImportProgress) => {
          if (current()) set({ importProgress: { ...get().importProgress, [source]: progress } });
        };
        showProgress({ month: null, games: kept, target: KEEP_PER_ACCOUNT });
        const fetchGames = async () => {
          if (source === 'lichess') {
            // Since the newest game kept (Fable review A4-01), every game since the last visit
            // (B5-03), then older ones before the oldest kept while under 200.
            const mine = await local.listGames(owner);
            const time = (game: GameRecord | undefined) =>
              game?.playedAt ? Date.parse(game.playedAt) : undefined;
            const since = time(mine[0]);
            const oldest = time(mine.findLast((game) => game.playedAt !== null));
            const before = await local.getImportSummary(owner);
            // Once a back-fill found nothing older, asking again at every update is a request
            // for nothing: games already played do not appear later.
            const allRead = before?.olderNotRead === false;
            const got = await fetchLichessAccount(username, {
              ...(since !== undefined ? { since } : {}),
              ...(oldest !== undefined && !allRead ? { oldest } : {}),
              stored: kept,
              known,
            });
            const merged = mergeLichess(before, got.report);
            const summary = allRead ? { ...merged, olderNotRead: false } : merged;
            return { result: got.result, closed: [] as string[], summary };
          }
          // Chess.com has no "since": the months already stored are skipped instead, and in the
          // month read again, the games already stored (Fable review 1.1 B5-01).
          const done = await local.getChessComMonths(owner);
          const got = await fetchChessComRecent(username, {
            done,
            known,
            stored: kept,
            onProgress: (p) => showProgress({ ...p }),
          });
          const summary = mergeChessCom(await local.getImportSummary(owner), got.report);
          return { result: got.result, closed: got.closed, summary };
        };
        const [games, ratingsResult] = await Promise.all([
          fetchGames(),
          fetchRatings(source, username),
        ]);
        const gamesResult = games.result;
        let ok = true;
        if (!current()) return;
        if (gamesResult.ok) {
          if (gamesResult.games.length > 0) {
            await local.putGames(gamesResult.games, owner);
            await trim(owner);
            stored = true;
          }
          await local.addChessComMonths(owner, games.closed);
          await local.setImportSummary(owner, games.summary);
          if (!current()) return;
          set({ imports: { ...get().imports, [source]: games.summary } });
        } else if (gamesResult.error.code !== 'no-games') {
          ok = false;
          if (gamesResult.error.code === 'rate-limited') busy.push(source);
        }
        if (!current()) return;
        if (ratingsResult.ok) {
          const before = await local.getRatings(owner);
          const shown = ratingsToShow(source, ratingsResult.ratings, before);
          if (!current()) return;
          await local.setRatings(owner, shown);
          set({ ratings: { ...get().ratings, [source]: shown } });
        } else {
          ok = false;
          if (ratingsResult.error.code === 'rate-limited' && !busy.includes(source)) {
            busy.push(source);
          }
        }
        if (!ok) failed.push(source);
      };
      // The two sites in parallel; each site's own requests go one at a time (src/data/http.ts).
      // A step that throws (a full device refusing the save, a site answering in a shape the
      // app does not read) counts that site as failed: the update must still end, or it would
      // stay on "loading" and refuse every later one (code review 2026-12-09, #1).
      await Promise.all(
        list.map(async (account) => {
          try {
            await updateOne(account);
          } catch {
            if (!failed.includes(account.source)) failed.push(account.source);
          }
        }),
      );

      if (!current()) return;
      let lists: Partial<Pick<AppState, 'games' | 'otherGames'>> = {};
      try {
        await fixChessComCase(started);
        if (!current()) return;
        // Read again only when something was stored (Fable review 1.1 B5-01: reading 200 games
        // back and drawing the lists again cost seconds on a slow phone, for nothing).
        if (stored) {
          lists = {
            games: await gamesOf(connectedAccounts(get().accounts)),
            // A game opened earlier may now belong to an account, and so leave Others.
            otherGames: await local.listOtherGames(),
          };
        }
      } catch {
        // The lists on screen stay as they were; the update says it failed so Retry is offered.
        for (const { source } of list) if (!failed.includes(source)) failed.push(source);
      }
      if (!current()) return;
      set({
        ...lists,
        failed,
        busy,
        importProgress: {},
        refresh: failed.length > 0 ? 'failed' : 'done',
      });
    },

    refreshOnReturn() {
      if (Date.now() - lastRefreshAt < RETURN_REFRESH_MS) return;
      void get().refreshFromSite();
    },

    stopUpdates() {
      generation += 1;
      set({ refresh: 'idle', importProgress: {} });
    },

    async setAccounts(accounts) {
      get().stopUpdates();
      await local.setAccounts(accounts);
      // Ask the browser to keep the data instead of clearing it when space runs low or the site
      // is not visited for a while (Safari: 7 days). Fable review A6-02.
      if (accounts) void navigator.storage?.persist?.().catch(() => false);
      set({
        games: [],
        backfilled: new Set(),
        ratings: {},
        failed: [],
        busy: [],
        imports: {},
        refresh: 'idle',
      });
      await get().load();
    },

    async reloadOtherGames() {
      try {
        set({ otherGames: await local.listOtherGames() });
      } catch {
        // Storage refused: the list stays as it was; the app already says storage is unavailable.
      }
    },

    async reloadGames() {
      const started = generation;
      const list = connectedAccounts(get().accounts);
      try {
        const [games, backfilled] = await Promise.all([gamesOf(list), backfilledOf(list)]);
        if (started === generation) set({ games, backfilled });
      } catch {
        // Storage refused: the list stays as it was.
      }
    },

    setRatingsSite(site) {
      writeRatingsSite(site);
      set({ ratingsSite: site });
    },

    addSummary(summary) {
      set({ summaries: { ...get().summaries, [summary.gameId]: summary } });
    },

    saveProgress(gameId, progress) {
      const others = get().otherGames;
      const other = others.find((game) => game.id === gameId);
      set({
        progress: { ...get().progress, [gameId]: progress },
        // Others lists the game opened last first (local.listOtherGames orders it the same way).
        ...(other ? { otherGames: [other, ...others.filter((game) => game !== other)] } : {}),
      });
      // A failure is reported through onWriteFailure; the screen goes on.
      local.setProgress(gameId, progress).catch(() => {});
    },
  };
});
