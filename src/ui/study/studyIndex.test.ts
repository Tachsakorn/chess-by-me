import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { RULES_VERSION } from '@/analysis';
import type { GameAnalysis, GameRecord } from '@/contract';
import type { Accounts } from '@/data/local';
import { indexEntryFor, puzzlesFromIndex, type StudyIndex } from './studyIndex';
import { studyPuzzlesFrom } from './studySources';

const readJson = <T>(relative: string): T =>
  JSON.parse(readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')) as T;

// The three fixture games of ni5hu (select.test.ts, studySources.test.ts).
const IDS = ['LAGvRNey', 'HKl8S22m', 'f6WkG3uO'];
const gameOf = (id: string) => readJson<GameRecord>(`../../../fixtures/lichess-${id}/game.json`);
const analysisOf = (id: string): GameAnalysis =>
  readJson<GameAnalysis>(`../../../fixtures/lichess-${id}/analysis-lite.json`);
const games = new Map<string, GameRecord>(IDS.map((id) => [`lichess:${id}`, gameOf(id)]));
const accounts: Accounts = { lichess: 'ni5hu', chesscom: null, primary: 'lichess' };

function indexOf(analyses: readonly GameAnalysis[], who: Accounts | null = accounts): StudyIndex {
  const entries: StudyIndex['entries'] = {};
  for (const analysis of analyses) {
    const game = games.get(analysis.gameId);
    const entry = game ? indexEntryFor(game, analysis, who) : null;
    if (entry) entries[analysis.gameId] = entry;
  }
  return { version: 1, entries };
}

describe('the Study puzzle index (R4 Task 5)', () => {
  it('gives the same list as reading every analysis', () => {
    const analyses = IDS.map(analysisOf);
    const fromIndex = puzzlesFromIndex(indexOf(analyses), games, accounts);
    const fromAnalyses = studyPuzzlesFrom(analyses, games, accounts);
    expect(fromIndex.list).toEqual(fromAnalyses);
    expect(fromIndex.list.puzzles.map((p) => p.id)).toEqual([
      'lichess:f6WkG3uO#15',
      'lichess:f6WkG3uO#33',
      'lichess:HKl8S22m#3',
      'lichess:HKl8S22m#11',
      'lichess:HKl8S22m#27',
    ]);
    expect(fromIndex.missing).toEqual([]);
  });

  it('counts an entry of older rules as outdated, as reading the analysis does', () => {
    const old = { ...analysisOf('HKl8S22m'), rulesVersion: RULES_VERSION - 1 };
    const analyses = [old, analysisOf('f6WkG3uO')];
    const fromIndex = puzzlesFromIndex(indexOf(analyses), games, accounts);
    expect(fromIndex.list).toEqual(studyPuzzlesFrom(analyses, games, accounts));
    expect(fromIndex.list.outdated).toBe(1);
    expect(fromIndex.list.analysed).toBe(1);
  });

  it('keeps a damaged analysis out, as reading it does, and does not read it again', () => {
    const broken = analysisOf('HKl8S22m');
    delete (broken as Partial<GameAnalysis>).moves;
    const analyses = [broken, analysisOf('f6WkG3uO')];
    const index = indexOf(analyses);
    expect(index.entries['lichess:HKl8S22m']).toBeDefined();
    const two = new Map([...games].filter(([id]) => id !== 'lichess:LAGvRNey'));
    const fromIndex = puzzlesFromIndex(index, two, accounts);
    expect(fromIndex.list).toEqual(studyPuzzlesFrom(analyses, two, accounts));
    expect(fromIndex.list.analysed).toBe(1);
    expect(fromIndex.missing).toEqual([]);
  });

  it('an entry whose colour no longer matches the accounts is read again, not used', () => {
    const index = indexOf(IDS.map(analysisOf));
    // As if the game had been indexed for the other side.
    const entry = index.entries['lichess:HKl8S22m']!;
    index.entries['lichess:HKl8S22m'] = { ...entry, userColor: 'black' };
    const fromIndex = puzzlesFromIndex(index, games, accounts);
    expect(fromIndex.missing).toEqual(['lichess:HKl8S22m']);
    expect(fromIndex.list.puzzles.every((p) => p.gameId !== 'lichess:HKl8S22m')).toBe(true);
    expect(fromIndex.list.analysed).toBe(2);
  });

  it('ignores entries of games not listed, and names listed games with no entry', () => {
    const index = indexOf([analysisOf('HKl8S22m'), analysisOf('f6WkG3uO')]);
    const onlyTwo = new Map([...games].filter(([id]) => id !== 'lichess:HKl8S22m'));
    const fromIndex = puzzlesFromIndex(index, onlyTwo, accounts);
    expect(fromIndex.list.puzzles.map((p) => p.gameId)).toEqual([
      'lichess:f6WkG3uO',
      'lichess:f6WkG3uO',
    ]);
    expect(fromIndex.missing).toEqual(['lichess:LAGvRNey']);
  });

  it('no entry for a game the accounts did not play', () => {
    const stranger: Accounts = { lichess: 'someone-else', chesscom: null, primary: 'lichess' };
    expect(indexEntryFor(gameOf('HKl8S22m'), analysisOf('HKl8S22m'), stranger)).toBeNull();
  });
});
