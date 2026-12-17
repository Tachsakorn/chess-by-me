/**
 * Which saved moves become Study puzzles (R2, spec 3.1; docs/sources/study.md). Only analyses
 * already saved are read: nothing is searched here.
 */
import type { Color, GameAnalysis, GameRecord, TimeClass } from '@/contract';
// From the classify module itself, not `src/analysis/index.ts`, which re-exports this one.
import { RULES_VERSION } from '../classify';
import { expectedPointsFor } from '../classify/expectedPoints';
import { studyPhase } from './phase';

export type StudyCategory = 'opening' | 'middlegame' | 'endgame' | 'tactics';

export const STUDY_CATEGORIES: readonly StudyCategory[] = [
  'opening',
  'middlegame',
  'endgame',
  'tactics',
];

/**
 * A Blunder or Mistake is a puzzle only when the mover still had at least this many expected
 * points before it (owner, 2026-12-07; est., to tune).
 */
export const STUDY_MIN_EXPECTED = 0.33;

/** One game, its saved analysis, and the colour the account owner played. */
export interface StudySource {
  game: GameRecord;
  analysis: GameAnalysis;
  userColor: Color;
}

export interface StudyPuzzle {
  /** `${gameId}#${ply}`. */
  id: string;
  gameId: string;
  /** The ply of the move that went wrong (1-based, as `MoveReview.ply`). */
  ply: number;
  /** The mover: the reader. */
  color: Color;
  category: StudyCategory;
  label: 'miss' | 'mistake' | 'blunder';
  /** Expected points of the mover before the move, 0..1. */
  moverExpected: number;
  timeClass: TimeClass | null;
  /** Made on low time: kept out of the course in R2 (spec 3.1). */
  lowTime: boolean;
  playedAt: string | null;
}

/** Low time: under max(10 s, 10% of the initial time) (owner, 2026-12-07). */
const LOW_TIME_FLOOR_SECONDS = 10;
const LOW_TIME_SHARE = 0.1;

/**
 * Whether the mover of the `ply`-th move had little time left before making it: their clock after
 * their previous move (the initial time for their first move) under max(10 s, 10% of the initial
 * time). False when a clock or the initial time is unknown.
 */
export function lowTimeBefore(game: GameRecord, ply: number): boolean {
  const initial = game.timeControl?.initialSeconds ?? null;
  if (initial === null) return false;
  const previous = ply > 2 ? game.moves[ply - 3] : undefined;
  const clock = previous ? previous.clockSeconds : initial;
  if (clock === null) return false;
  return clock < Math.max(LOW_TIME_FLOOR_SECONDS, LOW_TIME_SHARE * initial);
}

/** Slow games first; Daily with Classical (owner, 2026-12-07); unknown before Bullet. */
const TIME_RANK: Record<TimeClass, number> = {
  classical: 0,
  daily: 0,
  rapid: 1,
  blitz: 2,
  bullet: 4,
};
const UNKNOWN_TIME_RANK = 3;

const rankOf = (timeClass: TimeClass | null): number =>
  timeClass === null ? UNKNOWN_TIME_RANK : TIME_RANK[timeClass];

/**
 * The account owner's Misses (tactics), and their Blunders and Mistakes made while still level
 * (the phase they were played in), from analyses of the current labelling rules. Low-time moves
 * are included and flagged. One puzzle per missed idea: when the owner's next move in the same
 * game is also a puzzle and misses the same best move, only the first is kept (and so on along a
 * run of such moves); a low-time move takes no part in a run. Ordered: slow games first, newest game first, then by move.
 */
export function findStudyPuzzles(sources: readonly StudySource[]): StudyPuzzle[] {
  return orderStudyPuzzles(sources.flatMap(studyPuzzlesOf));
}

/**
 * The puzzles of one game, as `findStudyPuzzles` finds them, in move order (R4 Task 5: kept per
 * game in the Study index, so the hub does not read every analysis). None for older rules.
 */
export function studyPuzzlesOf({ game, analysis, userColor }: StudySource): StudyPuzzle[] {
  if (analysis.rulesVersion !== RULES_VERSION) return [];
  const puzzles: StudyPuzzle[] = [];
  const lastBookPly = analysis.opening?.lastBookPly ?? 0;
  const timeClass = game.timeControl?.timeClass ?? null;
  // The owner's last move in this game that made a puzzle (kept or left out as the same idea),
  // not on low time.
  let previous: { ply: number; best: string | null } | null = null;
  for (const review of analysis.moves) {
    const label = review.category;
    if (label !== 'miss' && label !== 'mistake' && label !== 'blunder') continue;
    const move = game.moves[review.ply - 1];
    const before = analysis.positions[review.ply - 1];
    if (!move || !before || move.color !== userColor) continue;
    const moverExpected = expectedPointsFor(before.score, move.color);
    if (label !== 'miss' && moverExpected < STUDY_MIN_EXPECTED) continue;
    const best = review.best?.uci ?? null;
    // A move on low time is kept out of the course, so it neither starts nor continues a run:
    // it never hides the owner's next move.
    const lowTime = lowTimeBefore(game, review.ply);
    const sameIdea =
      !lowTime && previous?.ply === review.ply - 2 && best !== null && previous.best === best;
    previous = lowTime ? null : { ply: review.ply, best };
    if (sameIdea) continue;
    puzzles.push({
      id: `${game.id}#${review.ply}`,
      gameId: game.id,
      ply: review.ply,
      color: move.color,
      category: label === 'miss' ? 'tactics' : studyPhase(move.fenBefore, review.ply, lastBookPly),
      label,
      moverExpected,
      timeClass,
      lowTime,
      playedAt: game.playedAt,
    });
  }
  return puzzles;
}

/** Slow games first, newest game first, then by move; a new list, the one given is not changed. */
export function orderStudyPuzzles(puzzles: readonly StudyPuzzle[]): StudyPuzzle[] {
  return [...puzzles].sort(
    (a, b) =>
      rankOf(a.timeClass) - rankOf(b.timeClass) ||
      newestFirst(a.playedAt, b.playedAt) ||
      (a.gameId < b.gameId ? -1 : a.gameId > b.gameId ? 1 : 0) ||
      a.ply - b.ply,
  );
}

/** Newest first; an unknown date after every known one. ISO 8601 UTC strings sort as text. */
function newestFirst(a: string | null, b: string | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a < b ? 1 : -1;
}
