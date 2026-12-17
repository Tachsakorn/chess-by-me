/**
 * The Study puzzles of the analyses saved on the device (R2), without React: which saved analyses
 * are read, and which are left out. The puzzles themselves come from src/analysis/study.
 */
import {
  findStudyPuzzles,
  isCurrentAnalysis,
  type StudyPuzzle,
  type StudySource,
} from '@/analysis';
import type { GameAnalysis, GameRecord } from '@/contract';
import type { Accounts } from '@/data/local';
import { usernameFor } from '@/ui/model/accounts';
import { userSide } from '@/ui/model/games';

export interface StudyList {
  /** The puzzles of the course: none made on low time (spec 3.1). */
  puzzles: StudyPuzzle[];
  /** How many of the account's games have an analysis the puzzles were read from. */
  analysed: number;
  /**
   * How many of the account's games have only an analysis of older labelling rules: no puzzles
   * until Game Review updates it (the hub says so; they are not relabelled here, which would run
   * the whole labelling again for each game every time Study opens).
   */
  outdated: number;
}

/**
 * The puzzles of these saved analyses. Only the accounts' own games with a known user colour, and
 * analyses of the current labelling rules. A saved analysis that does not fit its game (damaged on
 * the device: reviews or evaluations missing, or not one per move) is left out on its own, so the
 * rest are still shown. `validateGameAnalysis` is not used here: it also refuses analyses of an
 * older contract version, which the review screen still opens.
 */
export function studyPuzzlesFrom(
  analyses: readonly GameAnalysis[],
  games: ReadonlyMap<string, GameRecord>,
  accounts: Accounts | null,
): StudyList {
  const sources: StudySource[] = [];
  let outdated = 0;
  for (const analysis of analyses) {
    const game = games.get(analysis.gameId);
    const username = game ? usernameFor(game, accounts) : null;
    const userColor = game && username ? userSide(game, username) : null;
    if (!game || !userColor) continue;
    if (!isCurrentAnalysis(analysis)) {
      outdated += 1;
      continue;
    }
    if (!fitsGame(analysis, game)) continue;
    const source = { game, analysis, userColor };
    try {
      findStudyPuzzles([source]);
    } catch {
      continue;
    }
    sources.push(source);
  }
  return {
    puzzles: findStudyPuzzles(sources).filter((puzzle) => !puzzle.lowTime),
    analysed: sources.length,
    outdated,
  };
}

/** One review per move and one evaluation per position, all present. */
export function fitsGame(analysis: GameAnalysis, game: GameRecord): boolean {
  const { moves, positions } = analysis as Partial<GameAnalysis>;
  return (
    analysis.gameId === game.id &&
    Array.isArray(moves) &&
    moves.length === game.moves.length &&
    moves.every(Boolean) &&
    Array.isArray(positions) &&
    positions.length === game.moves.length + 1 &&
    positions.every(Boolean)
  );
}
