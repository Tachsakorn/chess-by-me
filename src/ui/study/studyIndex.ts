/**
 * The Study puzzle index (R4 Task 5, STATUS item 11): the puzzles of each analysed game, kept in
 * `kv` `study:index` when its analysis is saved, so the Study hub reads one small record instead
 * of every analysis (which grows with the background analysis). The same checks as
 * `studySources.ts`, made once per game: the account's colour, the labelling rules, an analysis
 * that fits its game.
 */
import { isCurrentAnalysis, orderStudyPuzzles, studyPuzzlesOf, type StudyPuzzle } from '@/analysis';
import type { Color, GameAnalysis, GameRecord } from '@/contract';
import type { Accounts } from '@/data/local';
import { usernameFor } from '@/ui/model/accounts';
import { userSide } from '@/ui/model/games';
import { fitsGame, type StudyList } from './studySources';

export interface StudyIndexEntry {
  /** The rules the analysis was labelled under: an older one counts as "needs updating". */
  rulesVersion: number | undefined;
  /** The account's side when the entry was made: another side now means it is made again. */
  userColor: Color;
  /** Every puzzle of the game, low-time ones included, in move order. */
  puzzles: StudyPuzzle[];
  /** The saved analysis does not fit its game: no puzzles, and not counted as analysed. */
  damaged?: true;
}

export interface StudyIndex {
  version: 1;
  entries: Record<string, StudyIndexEntry>;
}

export const STUDY_INDEX_VERSION = 1;

/** The side the accounts played in this game; null when neither account played it. */
function sideOf(game: GameRecord, accounts: Accounts | null): Color | null {
  const username = usernameFor(game, accounts);
  return username ? userSide(game, username) : null;
}

/** The entry of one saved analysis; null for a game the accounts did not play. */
export function indexEntryFor(
  game: GameRecord,
  analysis: GameAnalysis,
  accounts: Accounts | null,
): StudyIndexEntry | null {
  const userColor = sideOf(game, accounts);
  if (!userColor) return null;
  const rulesVersion = analysis.rulesVersion;
  if (!isCurrentAnalysis(analysis)) return { rulesVersion, userColor, puzzles: [] };
  if (!fitsGame(analysis, game)) return { rulesVersion, userColor, puzzles: [], damaged: true };
  try {
    return { rulesVersion, userColor, puzzles: studyPuzzlesOf({ game, analysis, userColor }) };
  } catch {
    // Values the selection cannot read (a score missing): left out, as `studyPuzzlesFrom` does.
    return { rulesVersion, userColor, puzzles: [], damaged: true };
  }
}

function usable(entry: unknown): entry is StudyIndexEntry {
  if (typeof entry !== 'object' || entry === null) return false;
  const { userColor, puzzles } = entry as Partial<StudyIndexEntry>;
  return (userColor === 'white' || userColor === 'black') && Array.isArray(puzzles);
}

/**
 * The Study list of these analysed games from the index, as `studyPuzzlesFrom` gives it from
 * their analyses. `missing`: the games the index has no usable entry for (to read once and add);
 * entries of games not listed are ignored.
 */
export function puzzlesFromIndex(
  index: { entries: Record<string, unknown> },
  games: ReadonlyMap<string, GameRecord>,
  accounts: Accounts | null,
): { list: StudyList; missing: string[] } {
  const puzzles: StudyPuzzle[] = [];
  const missing: string[] = [];
  let analysed = 0;
  let outdated = 0;
  for (const [id, game] of games) {
    const userColor = sideOf(game, accounts);
    if (!userColor) continue;
    const entry = index.entries[id];
    if (!usable(entry) || entry.userColor !== userColor) {
      missing.push(id);
      continue;
    }
    if (!isCurrentAnalysis(entry)) {
      outdated += 1;
      continue;
    }
    if (entry.damaged) continue;
    analysed += 1;
    puzzles.push(...entry.puzzles);
  }
  return {
    list: {
      puzzles: orderStudyPuzzles(puzzles).filter((puzzle) => !puzzle.lowTime),
      analysed,
      outdated,
    },
    missing,
  };
}
