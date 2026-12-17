import type { GameRecord, ImportResult, Termination } from '@/contract';
import { failure, httpFailure, isSuccess, type FetchOptions } from './errors';
import { siteGet } from './http';
import { KEEP_PER_ACCOUNT } from './keep';
import { gameFromPgn } from './pgn';
import { validUsername } from './username';

interface LichessPlayer {
  rating?: number;
}

interface LichessLine {
  id: string;
  rated?: boolean;
  variant?: string;
  status?: string;
  createdAt: number;
  /** Absent when the game has no winner. */
  winner?: string;
  players?: { white?: LichessPlayer; black?: LichessPlayer };
  pgn?: string;
}

/** Statuses that name the ending exactly. Others (draw, ...) are derived from the final position. */
const STATUS_TERMINATION: Record<string, Termination> = {
  mate: 'checkmate',
  resign: 'resignation',
  stalemate: 'stalemate',
  outoftime: 'timeout',
  timeout: 'abandonment',
};

/**
 * Every Lichess game kind that is standard chess, by time control: asked for on every request so
 * Lichess leaves the variants out itself and "200 asked" means 200 usable (import depth plan 4.3).
 * Games from a set-up position still come (their perf is a time control) and are left out here.
 */
const STANDARD_PERFS = 'ultraBullet,bullet,blitz,rapid,classical,correspondence';

type Page =
  | { ok: false; result: ImportResult }
  | {
      ok: true;
      entries: { createdAt: number; game: GameRecord }[];
      lines: number;
      variants: number;
      unreadable: number;
      /** The oldest start time on the page, variants included; null for an empty page. */
      oldest: number | null;
    };

/** One request: at most `max` games, newest first, within `since`..`until` (ms since 1970). */
async function fetchPage(
  username: string,
  range: { max: number; since?: number; until?: number },
  options: FetchOptions,
): Promise<Page> {
  // Security audit 2026-11-29, S-05: nothing but a username goes into the address.
  if (!validUsername(username))
    return { ok: false, result: failure('user-not-found', 'not a username') };
  const { max } = range;
  const since = range.since !== undefined ? `&since=${Math.floor(range.since)}` : '';
  const until = range.until !== undefined ? `&until=${Math.floor(range.until)}` : '';
  const url = `https://lichess.org/api/games/user/${encodeURIComponent(username.trim())}?max=${max}${since}${until}&perfType=${STANDARD_PERFS}&pgnInJson=true&clocks=true&opening=true`;

  const got = await siteGet(url, 'application/x-ndjson', options);
  if (!got.ok) return { ok: false, result: got };
  if (!isSuccess(got.status)) return { ok: false, result: httpFailure(got.status) };
  const body = got.text;

  const entries: { createdAt: number; game: GameRecord }[] = [];
  let variants = 0;
  let unreadable = 0;
  let lines = 0;
  let oldest: number | null = null;
  for (const text of body.split('\n')) {
    if (text.trim() === '') continue;
    lines += 1;
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      unreadable++;
      continue;
    }
    // A line that is not an object (a bare null) is unreadable, not a reason to stop the update
    // (code review 2026-12-09, #4).
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      unreadable++;
      continue;
    }
    const line = parsed as LichessLine;
    if (typeof line.createdAt === 'number') {
      oldest = oldest === null ? line.createdAt : Math.min(oldest, line.createdAt);
    }
    if (line.variant !== 'standard') {
      variants++;
      continue;
    }
    // No date of play (missing, null, not a number, out of range): unreadable too.
    if (
      typeof line.pgn !== 'string' ||
      typeof line.createdAt !== 'number' ||
      Number.isNaN(new Date(line.createdAt).getTime())
    ) {
      unreadable++;
      continue;
    }
    // A clock ending with no winner is the flag-against-insufficient-material draw.
    const termination =
      line.status === 'outoftime' && line.winner === undefined
        ? 'timeout-vs-insufficient-material'
        : line.status
          ? STATUS_TERMINATION[line.status]
          : undefined;
    const game = gameFromPgn(line.pgn, {
      id: `lichess:${line.id}`,
      source: 'lichess',
      sourceUrl: `https://lichess.org/${line.id}`,
      playedAt: new Date(line.createdAt).toISOString().replace(/\.\d{3}Z$/, 'Z'),
      rated: typeof line.rated === 'boolean' ? line.rated : null,
      whiteRating: line.players?.white?.rating ?? null,
      blackRating: line.players?.black?.rating ?? null,
      ...(termination ? { termination } : {}),
    });
    if (game) entries.push({ createdAt: line.createdAt, game });
    else unreadable++;
  }

  return { ok: true, entries, lines, variants, unreadable, oldest };
}

interface LichessOptions extends FetchOptions {
  max?: number;
  since?: number;
  until?: number;
  catchUp?: number;
}

type Collected =
  | { ok: false; result: ImportResult }
  | {
      ok: true;
      games: GameRecord[];
      variants: number;
      unreadable: number;
      /** Whether the last page was full: older games may be left. */
      full: boolean;
    };

async function collect(username: string, options: LichessOptions): Promise<Collected> {
  const max = options.max ?? 50;
  const entries: { createdAt: number; game: GameRecord }[] = [];
  let variants = 0;
  let unreadable = 0;
  let until = options.until;
  let full: boolean;
  for (;;) {
    const page = await fetchPage(
      username,
      {
        max,
        ...(options.since !== undefined ? { since: options.since } : {}),
        ...(until !== undefined ? { until } : {}),
      },
      options,
    );
    // A page that fails fails the whole: storing only the newest games would leave a gap.
    if (!page.ok) return page;
    entries.push(...page.entries);
    variants += page.variants;
    unreadable += page.unreadable;
    full = page.lines >= max;
    const more =
      options.catchUp !== undefined &&
      options.since !== undefined &&
      full &&
      page.oldest !== null &&
      entries.length < options.catchUp;
    if (!more || page.oldest === null) break;
    until = page.oldest - 1;
  }
  const seen = new Set<string>();
  const unique = entries.filter((e) => !seen.has(e.game.id) && seen.add(e.game.id));
  unique.sort((a, b) => b.createdAt - a.createdAt);
  return { ok: true, games: unique.map((e) => e.game), variants, unreadable, full };
}

/**
 * Fetches a user's newest games (at most `max`, default 50) from Lichess. With `since` (ms since
 * 1970) only the games started at or after it come back, so an app that already holds the older
 * ones does not download them again (Fable review A4-01); with `until`, only those up to it.
 *
 * With `catchUp` as well, a full page is followed by the page before it, until every game since
 * `since` is here or `catchUp` games are (Fable review 1.1 B5-03: with more than `max` games
 * since the last visit, the older ones were missed for good, as the next visit starts after the
 * newest one). One request at a time, as Lichess asks.
 */
export async function fetchLichessGames(
  username: string,
  options: LichessOptions = {},
): Promise<ImportResult> {
  const got = await collect(username, options);
  if (!got.ok) return got.result;
  const skipped = got.variants + got.unreadable;
  if (got.games.length === 0) return failure('no-games', skipped > 0 ? `${skipped} skipped` : null);
  return { ok: true, games: got.games, skipped };
}

/**
 * One page of a player's older games for the back-fill (R4 Task 9): games started between `since`
 * and `until` (ms since 1970), newest first, at most `max`, in one request. `full`: the page held
 * `max` lines, so older games may be left; `oldest`: the start of its oldest line, variants
 * included, where the next page begins.
 */
export async function fetchLichessOlder(
  username: string,
  range: { until: number; since: number; max: number },
  options: FetchOptions = {},
): Promise<
  | { ok: false; result: ImportResult }
  | { ok: true; games: GameRecord[]; full: boolean; oldest: number | null }
> {
  const page = await fetchPage(username, range, options);
  if (!page.ok) return page;
  const entries = [...page.entries].sort((a, b) => b.createdAt - a.createdAt);
  return {
    ok: true,
    games: entries.map((entry) => entry.game),
    full: page.lines >= range.max,
    oldest: page.oldest,
  };
}

/** What one Lichess update read, for Mirror setup's line (import depth plan 4.4). */
export interface LichessReport {
  /** True when older games may be left on Lichess. */
  olderNotRead: boolean;
  variants: number;
  unreadable: number;
  /** Requests that failed (the back-fill only: a failed newest read fails the update). */
  failed: number;
}

export interface AccountOptions extends FetchOptions {
  /** Start of the newest game stored (ms since 1970); none for a new account. */
  since?: number;
  /** Start of the oldest game stored; the back-fill asks for games before it. */
  oldest?: number;
  /** Stored games that count towards `target` (default 0). */
  stored?: number;
  /**
   * Ids of the games stored (`lichess:<id>`): not counted as new. `since` is the newest stored
   * game's start in whole seconds, so Lichess sends that game again.
   */
  known?: ReadonlySet<string>;
  /** Default KEEP_PER_ACCOUNT, 200. */
  target?: number;
}

/**
 * A connected account's games (docs/import-depth-plan.md 4.3). A new account asks for the newest
 * `target` (200) in one request. An account with games stored first catches up from the newest one
 * (as `fetchLichessGames` with `catchUp`); then, while stored + new is under `target`, it asks once
 * for older games, up to the missing number, before the oldest one stored. A failed catch-up fails
 * the update (a gap at the new end); a failed back-fill keeps the new games and is counted.
 */
export async function fetchLichessAccount(
  username: string,
  options: AccountOptions = {},
): Promise<{ result: ImportResult; report: LichessReport }> {
  const { since, oldest, stored = 0, known, target = KEEP_PER_ACCOUNT, ...fetchOptions } = options;
  const report: LichessReport = { olderNotRead: false, variants: 0, unreadable: 0, failed: 0 };
  const done = (games: GameRecord[]) => {
    const skipped = report.variants + report.unreadable;
    if (games.length > 0) return { result: { ok: true as const, games, skipped }, report };
    if (stored > 0) return { result: { ok: true as const, games, skipped }, report };
    return { result: failure('no-games', skipped > 0 ? `${skipped} skipped` : null), report };
  };

  const newest = await collect(
    username,
    since === undefined
      ? { ...fetchOptions, max: target }
      : { ...fetchOptions, since, catchUp: target },
  );
  if (!newest.ok) return { result: newest.result, report };
  report.variants += newest.variants;
  report.unreadable += newest.unreadable;
  report.olderNotRead = since === undefined ? newest.full : stored > 0;
  const fresh = newest.games.filter((game) => !known?.has(game.id)).length;
  const room = target - stored - fresh;
  if (since === undefined || oldest === undefined || room <= 0) return done(newest.games);

  const older = await collect(username, { ...fetchOptions, max: room, until: oldest - 1 });
  if (!older.ok) {
    if (older.result.ok === false && older.result.error.code === 'cancelled') {
      return { result: older.result, report };
    }
    report.failed += 1;
    report.olderNotRead = true;
    return done(newest.games);
  }
  report.variants += older.variants;
  report.unreadable += older.unreadable;
  report.olderNotRead = older.full;
  return done([...newest.games, ...older.games]);
}
