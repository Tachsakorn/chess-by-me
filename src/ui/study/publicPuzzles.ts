/**
 * The rules of the public puzzles in Study (R5): who sees them, which comes next, and how a move is
 * judged. They are never mixed with the puzzles of the reader's own games (`studyText.ts`).
 */
import { BACKFILL_OPEN_PUZZLES } from '@/analysis/background';
import { lichessEquivalent } from '@/analysis/mirror/ratingScale';
import type { Accounts, RatingsShown, StudyResult } from '@/data/local';
import { PUBLIC_PER_TOPIC, type PublicPuzzle, type PublicTopic } from '@/data/publicPuzzles';
import type { AccountSource } from '@/data/ratings';
import { moveIn } from '@/ui/review/tryLine';

/** Shown when fewer of the reader's own puzzles than this are left (owner, 2026-12-31). */
export const PUBLIC_BELOW = BACKFILL_OPEN_PUZZLES;
/** The level when no rating is known (est.). */
export const PUBLIC_LEVEL_UNKNOWN = 1200;
/** The ratings the files hold (`scripts/public-puzzle-rules.mjs`). */
const LOWEST = 600;
const HIGHEST = 2399;

const PREFIX = 'public:';

/** Where a result is kept in `study:results`, beside those of the reader's own puzzles. */
export function publicResultId(topic: PublicTopic, id: string): string {
  return `${PREFIX}${topic}:${id}`;
}

/** The address of the puzzles of a topic. */
export function practicePath(topic: PublicTopic): string {
  return `/study/practice/${topic}`;
}

/** Once one has been tried, the group stays, however many own puzzles come later. */
export function showPublic(
  ownOpen: number,
  results: Readonly<Record<string, StudyResult>>,
): boolean {
  return ownOpen < PUBLIC_BELOW || Object.keys(results).some((id) => id.startsWith(PREFIX));
}

/** How many of a topic are not solved yet, without its file: every file holds as many. */
export function publicLeft(
  topic: PublicTopic,
  results: Readonly<Record<string, StudyResult>>,
): number {
  const own = publicResultId(topic, '');
  const solved = Object.entries(results).filter(
    ([id, { result }]) => result === 'solved' && id.startsWith(own),
  );
  return Math.max(0, PUBLIC_PER_TOPIC - solved.length);
}

/**
 * The reader's level on the Lichess scale, within the ratings of the files: the primary account's
 * rapid, else blitz, else bullet; else the other account's.
 */
export function publicLevel(
  accounts: Accounts | null,
  ratings: Partial<Record<AccountSource, RatingsShown>>,
): number {
  if (!accounts) return PUBLIC_LEVEL_UNKNOWN;
  const other = accounts.primary === 'lichess' ? 'chesscom' : 'lichess';
  for (const source of [accounts.primary, other] as const) {
    if (accounts[source] === null) continue;
    for (const speed of ['rapid', 'blitz', 'bullet'] as const) {
      const rating = ratings[source]?.[speed].rating ?? null;
      if (rating === null) continue;
      const level = source === 'lichess' ? rating : lichessEquivalent(rating, speed);
      return Math.min(HIGHEST, Math.max(LOWEST, level));
    }
  }
  return PUBLIC_LEVEL_UNKNOWN;
}

/**
 * The puzzle to practise next: the nearest to `level`, the easier of two as near. Solved ones are
 * left out. Untried ones come first, then failed or shown ones, then those opened this visit, the
 * least recently opened first (as `nextPuzzle`). `visited` holds the ids of `PublicPuzzle` opened
 * this visit, oldest first; the last is on the screen and never given back.
 */
export function nextPublicPuzzle(
  puzzles: readonly PublicPuzzle[],
  results: Readonly<Record<string, StudyResult>>,
  level: number,
  visited: readonly string[],
): PublicPuzzle | null {
  const onScreen = visited[visited.length - 1];
  const resultOf = (p: PublicPuzzle) => results[publicResultId(p.topic, p.id)]?.result;
  const lastOpened = new Map(visited.map((id, at) => [id, at]));
  // Opened this visit: after every other, in the order they were opened. Else tried after untried.
  const turn = (p: PublicPuzzle) => {
    const opened = lastOpened.get(p.id);
    if (opened !== undefined) return 2 + opened;
    return resultOf(p) === undefined ? 0 : 1;
  };
  const before = (a: PublicPuzzle, b: PublicPuzzle) =>
    turn(a) - turn(b) ||
    Math.abs(a.rating - level) - Math.abs(b.rating - level) ||
    a.rating - b.rating;
  return puzzles
    .filter((p) => p.id !== onScreen && resultOf(p) !== 'solved')
    .reduce<PublicPuzzle | null>((best, p) => (best && before(best, p) <= 0 ? best : p), null);
}

/**
 * Whether `uci`, played in `fen`, is the stored `answer`, which our engine agreed is the one good
 * move there. Checkmate is always right: at the last move of a mating line there may be another.
 */
export function judgePublicMove(fen: string, uci: string, answer: string): 'right' | 'wrong' {
  const move = moveIn(fen, uci, 1);
  if (!move) return 'wrong';
  return move.uci === answer || move.san.endsWith('#') ? 'right' : 'wrong';
}
