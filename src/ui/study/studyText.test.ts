import { describe, expect, it } from 'vitest';
import type { StudyPuzzle } from '@/analysis/study';
import type { StudyResult } from '@/data/local';
import { hubState, leftIn, nextPuzzle, openPuzzles, puzzlePath, topicOf } from './studyText';

const puzzle = (id: string, category: StudyPuzzle['category'] = 'opening'): StudyPuzzle => ({
  id,
  gameId: id.split('#')[0]!,
  ply: Number(id.split('#')[1] ?? 1),
  color: 'white',
  category,
  label: 'blunder',
  moverExpected: 0.5,
  timeClass: 'blitz',
  lowTime: false,
  playedAt: null,
});
const result = (r: StudyResult['result']): StudyResult => ({ result: r, at: 1, tries: 1 });

describe('nextPuzzle', () => {
  const list = [puzzle('a#1'), puzzle('b#2', 'tactics'), puzzle('c#3'), puzzle('d#4', 'tactics')];

  it('takes the first puzzle in order when none is tried', () => {
    expect(nextPuzzle(list, {})?.id).toBe('a#1');
  });

  it('skips solved puzzles', () => {
    expect(nextPuzzle(list, { 'a#1': result('solved') })?.id).toBe('b#2');
  });

  it('puts failed and shown puzzles after the untried ones, in their order', () => {
    const results = { 'a#1': result('failed'), 'b#2': result('shown') };
    expect(nextPuzzle(list, results)?.id).toBe('c#3');
    const allSeen = { ...results, 'c#3': result('solved'), 'd#4': result('solved') };
    expect(nextPuzzle(list, allSeen)?.id).toBe('a#1');
  });

  it('keeps to one topic when asked', () => {
    expect(nextPuzzle(list, {}, 'tactics')?.id).toBe('b#2');
    expect(nextPuzzle(list, { 'b#2': result('solved') }, 'tactics')?.id).toBe('d#4');
    expect(nextPuzzle(list, {}, 'endgame')).toBeNull();
  });

  it('is null when every puzzle is solved', () => {
    const results = Object.fromEntries(list.map((p) => [p.id, result('solved')]));
    expect(nextPuzzle(list, results)).toBeNull();
  });

  it('can leave one puzzle out (the one on the screen)', () => {
    expect(nextPuzzle(list, {}, undefined, ['a#1'])?.id).toBe('b#2');
  });
});

describe('nextPuzzle on the puzzle screen (puzzles opened this visit)', () => {
  const list = [puzzle('a#1'), puzzle('b#2'), puzzle('c#3'), puzzle('d#4'), puzzle('e#5')];
  const missed = Object.fromEntries(list.map((p) => [p.id, result('failed')]));

  /** Press Next `presses` times from `start`, as the screen does, and list the puzzles opened. */
  const walk = (
    results: Record<string, StudyResult>,
    start: string,
    presses: number,
  ): (string | null)[] => {
    const visited = [start];
    for (let i = 0; i < presses; i++) {
      const next = nextPuzzle(list, results, undefined, visited);
      if (!next) break;
      visited.push(next.id);
    }
    return visited;
  };

  it('opens every failed or shown puzzle before any comes round again', () => {
    const shown = { ...missed, 'c#3': result('shown') };
    const seen = walk(shown, 'a#1', 4);
    expect(new Set(seen).size).toBe(5);
    expect(seen).toEqual(['a#1', 'b#2', 'c#3', 'd#4', 'e#5']);
  });

  it('never gives back the puzzle on the screen', () => {
    for (const p of list) expect(nextPuzzle(list, missed, undefined, [p.id])?.id).not.toBe(p.id);
    expect(nextPuzzle([puzzle('a#1')], { 'a#1': result('failed') }, undefined, ['a#1'])).toBeNull();
  });

  it('takes untried puzzles not opened this visit before failed or shown ones', () => {
    const results = { 'a#1': result('failed'), 'b#2': result('shown'), 'e#5': result('failed') };
    expect(nextPuzzle(list, results, undefined, ['c#3'])?.id).toBe('d#4');
    expect(nextPuzzle(list, results, undefined, ['c#3', 'd#4'])?.id).toBe('a#1');
  });

  it('comes back to puzzles opened this visit last, least recently opened first', () => {
    // All five failed; d, b and e opened in that order, e on the screen.
    const visited = ['d#4', 'b#2', 'e#5'];
    expect(nextPuzzle(list, missed, undefined, visited)?.id).toBe('a#1');
    // Not in puzzle order: c was opened longest ago.
    expect(nextPuzzle(list, missed, undefined, ['c#3', 'a#1', ...visited])?.id).toBe('c#3');
  });

  it('counts a puzzle opened twice by its latest visit', () => {
    const small = list.slice(0, 3);
    const results = Object.fromEntries(small.map((p) => [p.id, result('failed')]));
    expect(nextPuzzle(small, results, undefined, ['b#2', 'a#1', 'b#2', 'c#3'])?.id).toBe('a#1');
    expect(nextPuzzle(small, results, undefined, ['a#1', 'b#2', 'a#1', 'c#3'])?.id).toBe('b#2');
  });

  it('goes round all of them again and again, never between two', () => {
    const small = list.slice(0, 3);
    const results = Object.fromEntries(small.map((p) => [p.id, result('shown')]));
    const visited = ['a#1'];
    for (let i = 0; i < 8; i++) visited.push(nextPuzzle(small, results, undefined, visited)!.id);
    expect(visited).toEqual(['a#1', 'b#2', 'c#3', 'a#1', 'b#2', 'c#3', 'a#1', 'b#2', 'c#3']);
  });

  it('leaves out solved puzzles, also those opened this visit', () => {
    const results = { ...missed, 'a#1': result('solved'), 'b#2': result('solved') };
    expect(walk(results, 'c#3', 5)).toEqual(['c#3', 'd#4', 'e#5', 'c#3', 'd#4', 'e#5']);
    expect(nextPuzzle(list, results, undefined, ['a#1', 'c#3', 'd#4', 'e#5'])?.id).toBe('c#3');
  });

  it('keeps to one topic when asked', () => {
    const mixed = [puzzle('a#1'), puzzle('b#2', 'tactics'), puzzle('c#3', 'tactics')];
    const results = Object.fromEntries(mixed.map((p) => [p.id, result('failed')]));
    expect(nextPuzzle(mixed, results, 'tactics', ['b#2'])?.id).toBe('c#3');
    expect(nextPuzzle(mixed, results, 'tactics', ['b#2', 'c#3'])?.id).toBe('b#2');
  });
});

describe('leftIn', () => {
  it('counts the puzzles of a topic not solved yet', () => {
    const list = [puzzle('a#1'), puzzle('b#2', 'tactics'), puzzle('c#3')];
    expect(leftIn(list, { 'a#1': result('solved'), 'c#3': result('failed') }, 'opening')).toBe(1);
    expect(leftIn(list, {}, 'endgame')).toBe(0);
  });
});

// R4 Task 9: the back-fill asks for older games when fewer than 20 of these are left.
describe('openPuzzles', () => {
  it('counts every puzzle not solved: failed, shown and untried', () => {
    const list = [puzzle('a#1'), puzzle('b#2', 'tactics'), puzzle('c#3'), puzzle('d#4')];
    const results = { 'a#1': result('solved'), 'b#2': result('failed'), 'c#3': result('shown') };
    expect(openPuzzles(list, results)).toBe(3);
    expect(openPuzzles([], {})).toBe(0);
  });
});

describe('hubState', () => {
  it('says no games when nothing is analysed', () => {
    expect(hubState({ analysed: 0, puzzles: 0 })).toBe('no-games');
  });
  it('says no puzzles when analysed games hold none', () => {
    expect(hubState({ analysed: 3, puzzles: 0 })).toBe('no-puzzles');
  });
  it('is ready with puzzles', () => {
    expect(hubState({ analysed: 1, puzzles: 2 })).toBe('ready');
  });
  it('says the analyses need updating when only older ones are saved', () => {
    expect(hubState({ analysed: 0, puzzles: 0, outdated: 2 })).toBe('outdated');
    expect(hubState({ analysed: 0, puzzles: 0, outdated: 0 })).toBe('no-games');
    // Current analyses beside older ones: the usual states (the hub adds a line for the rest).
    expect(hubState({ analysed: 1, puzzles: 2, outdated: 3 })).toBe('ready');
    expect(hubState({ analysed: 1, puzzles: 0, outdated: 3 })).toBe('no-puzzles');
  });
});

describe('puzzlePath and topicOf', () => {
  it('a puzzle opened from a topic row carries its topic in the address', () => {
    expect(puzzlePath('lichess:f6WkG3uO#33')).toBe('/study/lichess%3Af6WkG3uO%2333');
    expect(puzzlePath('lichess:f6WkG3uO#33', 'middlegame')).toBe(
      '/study/lichess%3Af6WkG3uO%2333?topic=middlegame',
    );
  });

  it('reads the topic back, and nothing for an address without one or a wrong one', () => {
    expect(topicOf('?topic=endgame')).toBe('endgame');
    expect(topicOf('')).toBeUndefined();
    expect(topicOf('?topic=chess')).toBeUndefined();
  });
});
