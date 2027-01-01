import type { GameRecord, ImportResult, TimeClass, Termination } from '@/contract';
import { failure, httpFailure, type FetchOptions } from './errors';
import { siteGetJson } from './http';
import { KEEP_PER_ACCOUNT } from './keep';
import { gameFromPgn } from './pgn';
import { parseTimeControl } from './timeControl';
import { validUsername } from './username';

interface ChessComPlayer {
  username?: string;
  rating?: number;
  result?: string;
}

export interface ChessComGame {
  url?: string;
  pgn?: string;
  uuid?: string;
  end_time?: number;
  rated?: boolean;
  rules?: string;
  time_class?: string;
  time_control?: string;
  white?: ChessComPlayer;
  black?: ChessComPlayer;
}

const TIME_CLASSES: readonly string[] = ['bullet', 'blitz', 'rapid', 'classical', 'daily'];

/** Chess.com result codes that name how a game ended. "win" is not one of them. */
const RESULT_TERMINATION: Record<string, Termination> = {
  checkmated: 'checkmate',
  resigned: 'resignation',
  timeout: 'timeout',
  abandoned: 'abandonment',
  stalemate: 'stalemate',
  repetition: 'repetition',
  agreed: 'agreement',
  insufficient: 'insufficient-material',
  '50move': 'fifty-move',
  timevsinsufficient: 'timeout-vs-insufficient-material',
};

function terminationOf(game: ChessComGame): Termination | undefined {
  const codes = [game.white?.result, game.black?.result];
  const code = codes.find((c) => c !== undefined && c !== 'win');
  return code === undefined ? undefined : RESULT_TERMINATION[code];
}

export function toRecord(game: ChessComGame): GameRecord | null {
  if (game.rules !== 'chess' || typeof game.pgn !== 'string' || !game.uuid) return null;
  const parsed = parseTimeControl(game.time_control);
  const timeClass =
    game.time_class && TIME_CLASSES.includes(game.time_class)
      ? (game.time_class as TimeClass)
      : (parsed?.timeClass ?? null);
  const timeControl = parsed ? { ...parsed, timeClass } : null;
  const termination = terminationOf(game);
  return gameFromPgn(game.pgn, {
    id: `chesscom:${game.uuid}`,
    source: 'chesscom',
    sourceUrl: game.url ?? null,
    rated: typeof game.rated === 'boolean' ? game.rated : null,
    timeControl,
    whiteRating: game.white?.rating ?? null,
    blackRating: game.black?.rating ?? null,
    ...(termination ? { termination } : {}),
  });
}

/** A day of margin after a month ends: a game is filed under the month it ended in. */
const CLOSED_AFTER_MS = 24 * 60 * 60 * 1000;

/** Wait before the one retry of a month that failed (docs/import-depth-plan.md 4.2). */
const RETRY_DELAY_MS = 2000;

/**
 * Whether the month of an archive address (`.../games/2026/11`) is over at `now`: its games no
 * longer change, so once stored it need not be read again. False for any other address.
 */
export function archiveClosed(url: string, now: number): boolean {
  const match = /\/(\d{4})\/(\d{2})$/.exec(url);
  if (!match) return false;
  const nextMonth = Date.UTC(Number(match[1]), Number(match[2]), 1); // month index = month number
  return now >= nextMonth + CLOSED_AFTER_MS;
}

/** What one update read, for Mirror setup's "N used · ..." line (docs/import-depth-plan.md 4.4). */
export interface ImportReport {
  /** Months requested and read (a month skipped as stored does not count). */
  monthsRead: number;
  /** True when the walk stopped with older months not read. */
  olderNotRead: boolean;
  /** Games left out because they are not standard chess. */
  variants: number;
  /** Games left out because their PGN could not be read. */
  unreadable: number;
  /** Archive addresses that failed twice; never added to `done`, read again next update. */
  failedMonths: string[];
  /** Variant games per month read (`YYYY/MM`); months with none are not named. */
  variantsByMonth: Record<string, number>;
}

export interface WalkProgress {
  /** The archive month just read, `YYYY/MM`. */
  month: string;
  /** Usable games counted so far: stored plus new. */
  games: number;
  /** The number the walk stops at. */
  target: number;
}

export interface RecentOptions extends FetchOptions {
  /** Games the account should hold; the walk stops there (default KEEP_PER_ACCOUNT, 200). */
  target?: number;
  /** At most this many months are read; default no limit (Search reads 2). */
  maxMonths?: number;
  /** Retry a failed month once (default true). */
  retry?: boolean;
  /** Default RETRY_DELAY_MS; tests pass 0. */
  retryDelayMs?: number;
  /** Archive addresses whose games are already stored and over: not read again. */
  done?: readonly string[];
  /** ms since 1970; default Date.now(). */
  now?: number;
  /**
   * Ids of the games already stored (`chesscom:<uuid>`): skipped before their PGN is read, so an
   * unchanged month costs nothing (Fable review 1.1 B5-01). They are not in the result.
   */
  known?: ReadonlySet<string>;
  /**
   * How many stored games count towards `target`; default `known.size`. The caller passes the
   * games `trim` keeps within the limit (the unanalysed ones), so the walk does not stop short.
   */
  stored?: number;
  /** Called after every month read. */
  onProgress?: (progress: WalkProgress) => void;
}

export interface RecentResult {
  result: ImportResult;
  /** Months read that are over: the caller adds them to `done` once their games are stored. */
  closed: string[];
  report: ImportReport;
}

const monthOf = (url: string) => /(\d{4}\/\d{2})$/.exec(url)?.[1] ?? url;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Fetches a user's games from Chess.com, newest month first, walking back until the account holds
 * `target` usable games (stored plus new) or the archive list ends (docs/import-depth-plan.md).
 *
 * - A month in `done` (stored and over) is skipped; the walk goes on past it.
 * - With games stored, the walk reads back at least to the last visit (a month holding a stored
 *   game, or a stored month), so no new game is skipped (Fable review 1.1 B5-03), and stops there
 *   once stored + new reaches `target`: an account that is full reads one or two months.
 * - It stops anyway once `target` new games are read (the older stored ones would be trimmed).
 * - A month that fails is retried once (not after a 429, which pauses the site for 60 s, and not
 *   when cancelled). If it fails again the walk stops there: the newer months read are kept, and
 *   the month is in `report.failedMonths`, never in `closed`. If nothing was read, the failure is
 *   the result.
 *
 * Chess.com's API has no "games since" (Fable review A4-01), so the month is the smallest piece.
 * Every request lets the browser check its copy with the site (`cache: 'no-cache'`): an unchanged
 * month comes back as an empty 304 (checked against api.chess.com, 2026-11-15). The app cannot
 * send the ETag itself: the site's CORS rules allow no such header and hide the ETag.
 */
export async function fetchChessComRecent(
  username: string,
  options: RecentOptions = {},
): Promise<RecentResult> {
  const target = options.target ?? KEEP_PER_ACCOUNT;
  const now = options.now ?? Date.now();
  const done = new Set(options.done ?? []);
  const known = options.known ?? new Set<string>();
  const stored = options.stored ?? known.size;
  const name = encodeURIComponent(username.trim().toLowerCase());
  const request = { ...options, cache: 'no-cache' as const };
  const report: ImportReport = {
    monthsRead: 0,
    olderNotRead: false,
    variants: 0,
    unreadable: 0,
    failedMonths: [],
    variantsByMonth: {},
  };
  const fail = (result: ImportResult): RecentResult => ({ result, closed: [], report });
  // Security audit 2026-11-29, S-05: nothing but a username goes into the address.
  if (!validUsername(username)) return fail(failure('user-not-found', 'not a username'));

  const list = await siteGetJson<{ archives?: unknown }>(
    `https://api.chess.com/pub/player/${name}/games/archives`,
    request,
  );
  if (!list.ok) return fail(list);
  if (!list.body) return fail(httpFailure(list.status));
  const archives = Array.isArray(list.body.archives)
    ? list.body.archives.filter(
        (url): url is string => typeof url === 'string' && url.startsWith('https://api.chess.com/'),
      )
    : [];
  if (archives.length === 0) return fail(failure('no-games'));

  const isKnown = (g: ChessComGame) => g.uuid !== undefined && known.has(`chesscom:${g.uuid}`);
  const usable = (g: ChessComGame) =>
    g.rules === 'chess' && typeof g.pgn === 'string' && !!g.uuid && !isKnown(g);
  const worthRetry = (m: Awaited<ReturnType<typeof siteGetJson>>) =>
    m.ok ? !m.body : m.error.code !== 'rate-limited' && m.error.code !== 'cancelled';
  const readMonth = async (url: string) => {
    const first = await siteGetJson<{ games?: unknown }>(url, request);
    if (options.retry === false || !worthRetry(first)) return first;
    await wait(options.retryDelayMs ?? RETRY_DELAY_MS);
    return siteGetJson<{ games?: unknown }>(url, request);
  };

  const raw: ChessComGame[] = [];
  const fromMonth = new Map<ChessComGame, string>();
  const read: string[] = [];
  let fresh = 0;
  let reached = known.size === 0; // a new account has no last visit to reach
  let error: ImportResult | null = null;
  const maxMonths = options.maxMonths ?? Infinity;
  let at = archives.length - 1;
  for (; at >= 0; at--) {
    if (fresh >= target || (reached && stored + fresh >= target)) break;
    const url = archives[at]!;
    if (done.has(url)) {
      reached = true; // every month newer than a stored one was read just now
      continue;
    }
    if (read.length >= maxMonths) break;
    const month = await readMonth(url);
    if (!month.ok || !month.body) {
      error = month.ok ? httpFailure(month.status, false) : month;
      report.failedMonths.push(url);
      break;
    }
    // Only entries that are objects: a null in the list is passed over, not a reason to stop the
    // update (code review 2026-12-09, as Lichess #4).
    const games = Array.isArray(month.body.games)
      ? (month.body.games as unknown[]).filter(
          (game): game is ChessComGame =>
            typeof game === 'object' && game !== null && !Array.isArray(game),
        )
      : [];
    raw.push(...games);
    for (const game of games) fromMonth.set(game, monthOf(url));
    read.push(url);
    fresh += games.filter(usable).length;
    if (games.some(isKnown)) reached = true;
    options.onProgress?.({ month: monthOf(url), games: stored + fresh, target });
  }
  report.monthsRead = read.length;
  report.olderNotRead = at >= 0;
  if (read.length === 0 && error) return fail(error);
  const closed = read.filter((url) => archiveClosed(url, now));
  if (read.length === 0) return { result: { ok: true, games: [], skipped: 0 }, closed, report };

  raw.sort((a, b) => (b.end_time ?? 0) - (a.end_time ?? 0));
  const games: GameRecord[] = [];
  let storedSeen = 0;
  for (const game of raw) {
    if (isKnown(game)) {
      storedSeen += 1;
      continue;
    }
    const rec = toRecord(game);
    if (rec) {
      games.push(rec);
      continue;
    }
    if (game.rules !== 'chess') {
      report.variants += 1;
      const month = fromMonth.get(game)!;
      report.variantsByMonth[month] = (report.variantsByMonth[month] ?? 0) + 1;
    } else {
      report.unreadable += 1;
    }
  }
  const skipped = report.variants + report.unreadable;
  if (games.length === 0) {
    // Nothing new is not "no games" when the account's games are stored already.
    if (storedSeen > 0 || stored > 0) {
      return { result: { ok: true, games: [], skipped }, closed, report };
    }
    const detail = skipped > 0 ? `${skipped} skipped` : null;
    return { result: failure('no-games', detail), closed, report };
  }
  return { result: { ok: true, games, skipped }, closed, report };
}

/**
 * One archive month of a player's older games for the back-fill (R4 Task 9): the newest month of
 * the archive list at or before `month` and not before `notBefore` (both `YYYY/MM`); its standard
 * games not in `known`, newest first, at most `max`. A busy month's older games are passed over:
 * the next step reads the month before. `month: null` (and no month request) when none is in
 * range; `olderLeft`: an archive month older than the one read, and not before `notBefore`, is
 * there. The list is read unless `archives` is given (the caller keeps it for the visit). One try:
 * a failure ends the back-fill for the visit, so there is no retry here. Not filtered by the
 * sync's `chesscom-months:` or `dropped:`, which would hide exactly these games (spec 6).
 */
export async function fetchChessComMonth(
  username: string,
  want: {
    month: string;
    notBefore: string;
    max: number;
    known: ReadonlySet<string>;
    archives?: readonly string[];
  },
  options: FetchOptions = {},
): Promise<
  | { ok: false; result: ImportResult }
  | { ok: true; games: GameRecord[]; month: string | null; olderLeft: boolean; archives: string[] }
> {
  // Security audit 2026-11-29, S-05: nothing but a username goes into the address.
  if (!validUsername(username)) {
    return { ok: false, result: failure('user-not-found', 'not a username') };
  }
  const name = encodeURIComponent(username.trim().toLowerCase());
  const request = { ...options, cache: 'no-cache' as const };
  let archives = want.archives ? [...want.archives] : null;
  if (!archives) {
    const list = await siteGetJson<{ archives?: unknown }>(
      `https://api.chess.com/pub/player/${name}/games/archives`,
      request,
    );
    if (!list.ok) return { ok: false, result: list };
    if (!list.body) return { ok: false, result: httpFailure(list.status) };
    archives = Array.isArray(list.body.archives)
      ? list.body.archives.filter(
          (url): url is string =>
            typeof url === 'string' && url.startsWith('https://api.chess.com/'),
        )
      : [];
  }
  const inRange = archives
    .filter((url) => {
      const month = monthOf(url);
      return /^\d{4}\/\d{2}$/.test(month) && month >= want.notBefore && month <= want.month;
    })
    .sort((a, b) => monthOf(b).localeCompare(monthOf(a)));
  const url = inRange[0];
  if (!url) return { ok: true, games: [], month: null, olderLeft: false, archives };
  const month = await siteGetJson<{ games?: unknown }>(url, request);
  if (!month.ok) return { ok: false, result: month };
  if (!month.body) return { ok: false, result: httpFailure(month.status, false) };
  const raw = Array.isArray(month.body.games)
    ? (month.body.games as unknown[]).filter(
        (game): game is ChessComGame =>
          typeof game === 'object' && game !== null && !Array.isArray(game),
      )
    : [];
  const unknown = raw
    .filter((game) => !(game.uuid !== undefined && want.known.has(`chesscom:${game.uuid}`)))
    .sort((a, b) => (b.end_time ?? 0) - (a.end_time ?? 0));
  // Read one by one and no further than `max`: a PGN takes about 20 ms, a busy month holds hundreds.
  const games: GameRecord[] = [];
  for (const game of unknown) {
    if (games.length >= want.max) break;
    const record = toRecord(game);
    if (record) games.push(record);
  }
  return { ok: true, games, month: monthOf(url), olderLeft: inRange.length > 1, archives };
}

/**
 * Another player's recent games for Search (`importGames`): nothing is stored, so only the newest
 * month, plus the one before when it holds fewer than `minGames` (default 50), as before.
 */
export async function fetchChessComGames(
  username: string,
  options: FetchOptions & { minGames?: number } = {},
): Promise<ImportResult> {
  const { minGames, ...rest } = options;
  const recent = await fetchChessComRecent(username, {
    ...rest,
    target: minGames ?? 50,
    maxMonths: 2,
    retry: false,
  });
  return recent.result;
}
