/**
 * Mirror mode M2c: the MirrorProfile of one account, built from its stored games and analyses.
 *
 * - The book is grown, not rebuilt (plan R1): the previous profile's book is decayed by the time
 *   passed, then only games not counted before are added.
 * - The error model and the habits are built again each time from the analysed games, which the
 *   device never drops.
 * - Nothing missing is invented: no analysed game gives `error: null`; no clocks give
 *   `moveTime: null`; draw offers are always absent.
 *
 * Pure: the caller reads storage and runs this in a Web Worker (profile.worker.ts).
 */
import type { Color, GameAnalysis, GameRecord } from '@/contract';
import { buildBehaviour, type Behaviour } from './behaviour';
import {
  addGameToBook,
  bookChoices,
  decayBook,
  emptyBook,
  gameWeight,
  HALF_LIFE_DAYS,
  type Book,
} from './book';
import { buildErrorModel, moveSamples, type ErrorModel } from './errorModel';
import { bandFor, priorOf, type PriorFile } from './prior';
import { priorRating } from './ratingScale';
import { tcBucketOfGame, type TcBucket } from './timeBucket';

/** 2: blunders tagged visible or hard to see (2026-11-28); a version-1 profile is built again. */
export const PROFILE_VERSION = 2;
/**
 * A book position needs at least this weighted count to be played from the book. Backtest M7
 * (docs/BENCHMARKS.md run 8): 2 covers more held-out moves than 3 at the same top-1 hit rate.
 */
export const BOOK_MIN = 2;

/** How much of the error model the picker may trust (brief tiers, est.). */
export type Tier = 'rough' | 'overall' | 'phase' | 'phase-clock';

export interface Confidence {
  games: number;
  analysedGames: number;
  /** Average plies from the start that the book covers in the user's recent games. */
  bookDepthPlies: number;
  tier: Tier;
  mostCommonBucket: TcBucket | null;
}

export interface MirrorProfile {
  version: typeof PROFILE_VERSION;
  owner: string;
  username: string;
  /** ISO UTC; the book's weights are as of this time. */
  builtAt: string;
  currentRating: number | null;
  /** Ids of the games already in the book. */
  countedGames: string[];
  book: { all: Book; byBucket: Partial<Record<TcBucket, Book>> };
  error: ErrorModel | null;
  behaviour: Behaviour;
  confidence: Confidence;
}

export interface ProfileInput {
  owner: string;
  username: string;
  /** Every stored game of the account. */
  games: readonly GameRecord[];
  /** Analyses of those games, by game id. */
  analyses: ReadonlyMap<string, GameAnalysis>;
  prior: PriorFile;
  previous: MirrorProfile | null;
  nowMs: number;
}

/**
 * The fewest analysed games for each tier above "rough" (brief). The one place these numbers are
 * written: the Analyse games buttons read them too.
 */
export const TIER_MIN = { overall: 10, phase: 30, 'phase-clock': 100 } as const;

export function tierFor(analysedGames: number): Tier {
  if (analysedGames >= TIER_MIN['phase-clock']) return 'phase-clock';
  if (analysedGames >= TIER_MIN.phase) return 'phase';
  if (analysedGames >= TIER_MIN.overall) return 'overall';
  return 'rough';
}

/** The colour `username` played, or null when they did not play this game. */
export function userColor(game: GameRecord, username: string): Color | null {
  const name = username.trim().toLowerCase();
  if (game.white.name.toLowerCase() === name) return 'white';
  if (game.black.name.toLowerCase() === name) return 'black';
  return null;
}

const time = (game: GameRecord) => (game.playedAt === null ? null : Date.parse(game.playedAt));

/** Plies from the start of `game` until the user is to move in a position the book does not know. */
function bookDepth(book: Book, game: GameRecord, color: Color): number {
  for (const move of game.moves) {
    if (move.color !== color) continue;
    if (bookChoices(book, move.fenBefore).total < BOOK_MIN) return move.ply - 1;
  }
  return game.moves.length;
}

function cloneBook(book: Book): Book {
  return structuredClone(book);
}

export function buildProfile(input: ProfileInput): MirrorProfile {
  const mine = input.games
    .map((game) => ({ game, color: userColor(game, input.username) }))
    .filter((x): x is { game: GameRecord; color: Color } => x.color !== null)
    .sort((a, b) => (time(b.game) ?? 0) - (time(a.game) ?? 0));

  // The kind of game the user plays most, and their rating in the newest such game.
  const counts = new Map<TcBucket, number>();
  for (const { game } of mine) {
    const bucket = tcBucketOfGame(game);
    if (bucket) counts.set(bucket, (counts.get(bucket) ?? 0) + 1);
  }
  const mostCommonBucket = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const newest = mine.find(({ game }) => tcBucketOfGame(game) === mostCommonBucket);
  const currentRating = newest ? newest.game[newest.color].rating : null;

  // The book: decayed, then grown by the games not counted yet.
  const previous = input.previous?.version === PROFILE_VERSION ? input.previous : null;
  const book = previous
    ? { all: cloneBook(previous.book.all), byBucket: structuredClone(previous.book.byBucket) }
    : { all: emptyBook(), byBucket: {} as Partial<Record<TcBucket, Book>> };
  if (previous) {
    const days = Math.max(0, input.nowMs - Date.parse(previous.builtAt)) / 86_400_000;
    const factor = 0.5 ** (days / HALF_LIFE_DAYS);
    decayBook(book.all, factor);
    for (const bucketBook of Object.values(book.byBucket))
      if (bucketBook) decayBook(bucketBook, factor);
  }
  const counted = new Set(previous?.countedGames ?? []);
  for (const { game, color } of mine) {
    if (counted.has(game.id)) continue;
    counted.add(game.id);
    const weight = gameWeight(
      { playedAt: time(game), rating: game[color].rating },
      currentRating,
      input.nowMs,
    );
    addGameToBook(book.all, game, color, weight);
    const bucket = tcBucketOfGame(game);
    if (bucket) addGameToBook((book.byBucket[bucket] ??= emptyBook()), game, color, weight);
  }

  // The error model and habits, from the analysed games.
  // The prior's bands are Lichess ratings: a Chess.com rating is converted first (F0).
  const site = input.owner.startsWith('chesscom:') ? 'chesscom' : 'lichess';
  const prior = priorOf(bandFor(input.prior, priorRating(site, currentRating, mostCommonBucket)));
  const analysed = mine.filter(({ game }) => input.analyses.has(game.id));
  const samples = analysed.flatMap(({ game, color }) =>
    moveSamples(game, input.analyses.get(game.id)!, color),
  );
  const error = buildErrorModel(samples, prior);
  const behaviour = buildBehaviour(
    mine.map(({ game, color }) => ({ game, color, analysis: input.analyses.get(game.id) ?? null })),
  );

  const recent = mine.slice(0, 20);
  const bookDepthPlies =
    recent.length === 0
      ? 0
      : recent.reduce((sum, { game, color }) => sum + bookDepth(book.all, game, color), 0) /
        recent.length;

  return {
    version: PROFILE_VERSION,
    owner: input.owner,
    username: input.username,
    builtAt: new Date(input.nowMs).toISOString(),
    currentRating,
    countedGames: [...counted],
    book,
    error,
    behaviour,
    confidence: {
      games: mine.length,
      analysedGames: analysed.length,
      bookDepthPlies: Math.round(bookDepthPlies * 10) / 10,
      tier: tierFor(analysed.length),
      mostCommonBucket,
    },
  };
}
