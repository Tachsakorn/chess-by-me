import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { RULES_VERSION } from '@/analysis';
import type { GameAnalysis, GameRecord } from '@/contract';
import type { Accounts } from '@/data/local';
import { studyPuzzlesFrom } from './studySources';

const readJson = <T>(relative: string): T =>
  JSON.parse(readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')) as T;

// The three fixture games, played by ni5hu (select.test.ts): 5 puzzles, from f6WkG3uO and HKl8S22m.
const IDS = ['LAGvRNey', 'HKl8S22m', 'f6WkG3uO'];
const games = new Map(
  IDS.map((id) => {
    const game = readJson<GameRecord>(`../../../fixtures/lichess-${id}/game.json`);
    return [game.id, game] as const;
  }),
);
const analysisOf = (id: string): GameAnalysis =>
  readJson<GameAnalysis>(`../../../fixtures/lichess-${id}/analysis-lite.json`);
const accounts: Accounts = { lichess: 'ni5hu', chesscom: null, primary: 'lichess' };
const ids = (list: ReturnType<typeof studyPuzzlesFrom>) => list.puzzles.map((p) => p.id);

describe('studyPuzzlesFrom', () => {
  it('reads the puzzles of every saved analysis', () => {
    const list = studyPuzzlesFrom(IDS.map(analysisOf), games, accounts);
    expect(list.analysed).toBe(3);
    expect(list.outdated).toBe(0);
    expect(ids(list)).toEqual([
      'lichess:f6WkG3uO#15',
      'lichess:f6WkG3uO#33',
      'lichess:HKl8S22m#3',
      'lichess:HKl8S22m#11',
      'lichess:HKl8S22m#27',
    ]);
  });

  it('leaves out a broken analysis on its own and shows the rest', () => {
    const noMoves = analysisOf('HKl8S22m');
    delete (noMoves as Partial<GameAnalysis>).moves;
    const short = analysisOf('f6WkG3uO');
    short.positions = short.positions.slice(0, 20);
    for (const broken of [noMoves, short]) {
      const others = IDS.filter((id) => id !== broken.gameId.replace('lichess:', ''));
      const list = studyPuzzlesFrom([broken, ...others.map(analysisOf)], games, accounts);
      expect(list.analysed).toBe(2);
      // Broken, not of older rules.
      expect(list.outdated).toBe(0);
      expect(ids(list).every((id) => !id.startsWith(`${broken.gameId}#`))).toBe(true);
      expect(ids(list).length).toBeGreaterThan(0);
    }
  });

  it('leaves out an analysis whose values break the selection', () => {
    const broken = analysisOf('HKl8S22m');
    // A score the expected points cannot be read from.
    broken.positions = broken.positions.map((position) => ({
      ...position,
      score: null as unknown as GameAnalysis['positions'][number]['score'],
    }));
    const list = studyPuzzlesFrom([broken, analysisOf('f6WkG3uO')], games, accounts);
    expect(list.analysed).toBe(1);
    expect(ids(list)).toEqual(['lichess:f6WkG3uO#15', 'lichess:f6WkG3uO#33']);
  });

  it('leaves out analyses of older rules, games of other players and unknown games', () => {
    const old = { ...analysisOf('HKl8S22m'), rulesVersion: RULES_VERSION - 1 };
    const stranger = { ...analysisOf('f6WkG3uO'), gameId: 'lichess:unknown' };
    const list = studyPuzzlesFrom([old, stranger, analysisOf('f6WkG3uO')], games, accounts);
    expect(list.analysed).toBe(1);
    expect(ids(list)).toEqual(['lichess:f6WkG3uO#15', 'lichess:f6WkG3uO#33']);
    const someoneElse = studyPuzzlesFrom([analysisOf('f6WkG3uO')], games, {
      ...accounts,
      lichess: 'someone',
    });
    expect(someoneElse).toEqual({ puzzles: [], analysed: 0, outdated: 0 });
  });

  it("counts the account's analyses of older rules, apart from the rest", () => {
    const older = (id: string) => ({ ...analysisOf(id), rulesVersion: RULES_VERSION - 1 });
    const unversioned = analysisOf('LAGvRNey');
    delete (unversioned as Partial<GameAnalysis>).rulesVersion;
    expect(studyPuzzlesFrom([older('HKl8S22m'), older('f6WkG3uO')], games, accounts)).toEqual({
      puzzles: [],
      analysed: 0,
      outdated: 2,
    });
    const mixed = studyPuzzlesFrom(
      [older('HKl8S22m'), unversioned, analysisOf('f6WkG3uO')],
      games,
      accounts,
    );
    expect(mixed).toMatchObject({ analysed: 1, outdated: 2 });
    // Not the account's game, or an unknown game: not counted.
    const stranger = { ...older('f6WkG3uO'), gameId: 'lichess:unknown' };
    expect(studyPuzzlesFrom([stranger], games, accounts).outdated).toBe(0);
    expect(
      studyPuzzlesFrom([older('f6WkG3uO')], games, { ...accounts, lichess: 'someone' }).outdated,
    ).toBe(0);
  });
});
