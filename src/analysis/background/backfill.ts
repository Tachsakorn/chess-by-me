/**
 * Older games of the account (R4 Task 9, spec 6, owner decision 4): when every game kept is
 * analysed and Study has fewer than 20 puzzles left to solve, the background asks for one page of
 * the account's older games, at most 12 months back and never past 400 games stored for the
 * account. Pure: what to ask, and where the cursor goes next. The app (`backgroundAnalysis.ts`)
 * reads and stores.
 */
import type { GameRecord } from '@/contract';
import { BACKGROUND_KEEP } from '@/data/keep';
import type { BackfillCursor } from '@/data/local';

/** Fewer open puzzles than this, and older games are asked for (decision 4). */
export const BACKFILL_OPEN_PUZZLES = 20;
/** Games in one Lichess page (decision 4: "one month or 50 games at a time"). */
export const BACKFILL_PAGE = 50;
/** How far back, from now (decision 4). */
export const BACKFILL_MONTHS = 12;
/** With nothing to ask, the open puzzles are counted again at most this often. */
export const BACKFILL_RECHECK_MS = 60_000;

export type BackfillRequest =
  | { site: 'lichess'; until: number; since: number; max: number }
  /** `month` and `notBefore` are `YYYY/MM`. */
  | { site: 'chesscom'; month: string; notBefore: string; max: number };

export interface BackfillAccount {
  site: 'lichess' | 'chesscom';
  cursor: BackfillCursor;
  /** `backfillStart` of the account's stored games. */
  start: number | null;
  /** Games stored for the account. */
  stored: number;
}

/** The same instant `BACKFILL_MONTHS` calendar months before `now`, UTC. */
export function backfillLimit(now: number): number {
  const d = new Date(now);
  return Date.UTC(
    d.getUTCFullYear(),
    d.getUTCMonth() - BACKFILL_MONTHS,
    d.getUTCDate(),
    d.getUTCHours(),
    d.getUTCMinutes(),
    d.getUTCSeconds(),
    d.getUTCMilliseconds(),
  );
}

const time = (game: GameRecord) => (game.playedAt === null ? null : Date.parse(game.playedAt));

/**
 * Where an account's older games start: its oldest stored game the background analysed (the end
 * of the sync's window), else its oldest dated game. A game the reader opened or analysed long ago
 * is kept for ever and must not move the start back. Null with no dated game.
 */
export function backfillStart(
  games: readonly GameRecord[],
  backgroundAnalysed: ReadonlySet<string>,
): number | null {
  const oldest = (list: readonly GameRecord[]) => {
    const times = list.map(time).filter((t): t is number => t !== null && Number.isFinite(t));
    return times.length === 0 ? null : Math.min(...times);
  };
  return oldest(games.filter((game) => backgroundAnalysed.has(game.id))) ?? oldest(games);
}

/** `YYYY/MM` of a time, UTC. */
function monthOf(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** The calendar month before a `YYYY/MM` month. */
function monthBefore(month: string): string {
  const [year, number] = month.split('/').map(Number) as [number, number];
  return monthOf(Date.UTC(year, number - 2, 1));
}

function requestFor(account: BackfillAccount, now: number): BackfillRequest | null {
  const { cursor, start } = account;
  const max = Math.min(BACKFILL_PAGE, BACKGROUND_KEEP - account.stored);
  if (cursor.exhausted || max <= 0 || start === null) return null;
  const limit = backfillLimit(now);
  if (account.site === 'lichess') {
    const from = cursor.before ?? start;
    return from <= limit ? null : { site: 'lichess', until: from - 1, since: limit, max };
  }
  const month = cursor.month ? monthBefore(cursor.month) : monthOf(start);
  const notBefore = monthOf(limit);
  return month < notBefore ? null : { site: 'chesscom', month, notBefore, max };
}

/**
 * The next page to ask for: from the first account (in the order given, the primary first) that
 * has one. Null while a game is left to analyse or Study has enough puzzles, and once every
 * account is exhausted, at 12 months back or at 400 games.
 */
export function backfillRequest(input: {
  accounts: readonly BackfillAccount[];
  openPuzzles: number;
  allAnalysed: boolean;
  now: number;
}): { index: number; request: BackfillRequest } | null {
  if (!input.allAnalysed || input.openPuzzles >= BACKFILL_OPEN_PUZZLES) return null;
  for (const [index, account] of input.accounts.entries()) {
    const request = requestFor(account, input.now);
    if (request) return { index, request };
  }
  return null;
}

/** What one page brought: the ids stored now, and what the site said about older games. */
export type BackfillPage =
  /** `oldest`: start (ms) of the oldest line of the page, variants included. */
  | { site: 'lichess'; stored: string[]; oldest: number | null; full: boolean }
  /** `month`: the archive month read; null when none was in range. */
  | { site: 'chesscom'; stored: string[]; month: string | null; olderLeft: boolean };

/**
 * The cursor after a page was stored. `storedIds`: the account's games stored now; `added` keeps
 * only those (a game the trim dropped since is forgotten).
 */
export function advanceBackfill(
  cursor: BackfillCursor,
  page: BackfillPage,
  storedIds: ReadonlySet<string>,
): BackfillCursor {
  const added = [...new Set([...cursor.added, ...page.stored])].filter((id) => storedIds.has(id));
  if (page.site === 'lichess') {
    return {
      ...cursor,
      before: page.oldest ?? cursor.before,
      exhausted: !page.full || page.oldest === null,
      added,
    };
  }
  return {
    ...cursor,
    month: page.month ?? cursor.month,
    exhausted: page.month === null || !page.olderLeft,
    added,
  };
}
