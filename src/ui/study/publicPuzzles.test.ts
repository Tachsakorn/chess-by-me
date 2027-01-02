import { describe, expect, it } from 'vitest';
import { lichessEquivalent } from '@/analysis/mirror/ratingScale';
import type { Accounts, RatingsShown, StudyResult } from '@/data/local';
import type { PublicPuzzle } from '@/data/publicPuzzles';
import {
  judgePublicMove,
  nextPublicPuzzle,
  PUBLIC_LEVEL_UNKNOWN,
  publicLeft,
  publicLevel,
  publicResultId,
  showPublic,
} from './publicPuzzles';

const went = (result: StudyResult['result']): StudyResult => ({ result, at: 1, tries: 1 });

it('a result is kept under its topic and the id Lichess gave it', () => {
  expect(publicResultId('opening', '00sJb')).toBe('public:opening:00sJb');
});

describe('showPublic', () => {
  const tried = { 'public:opening:a': went('failed') };
  const own = { 'lichess:g#12': went('solved') };
  it.each([
    [0, {}, true],
    [19, own, true],
    [20, {}, false],
    [20, own, false],
    [20, tried, true],
    [300, tried, true],
  ])('with %i own puzzles left', (ownOpen, results, shown) => {
    expect(showPublic(ownOpen, results)).toBe(shown);
  });
});

describe('publicLeft', () => {
  it('is the whole topic before any is solved', () => {
    expect(publicLeft('opening', {})).toBe(1500);
  });
  it('counts only the solved ones of that topic as done', () => {
    const results = {
      'public:opening:a': went('solved'),
      'public:opening:b': went('failed'),
      'public:opening:c': went('shown'),
      'public:endgame:d': went('solved'),
      'lichess:g#12': went('solved'),
    };
    expect(publicLeft('opening', results)).toBe(1499);
    expect(publicLeft('tactics', results)).toBe(1500);
  });
  it('never goes below none', () => {
    const results = Object.fromEntries(
      Array.from({ length: 1501 }, (_, i) => [`public:opening:${i}`, went('solved')]),
    );
    expect(publicLeft('opening', results)).toBe(0);
  });
});

describe('publicLevel', () => {
  const ratings = (rapid: number | null, blitz: number | null, bullet: number | null) =>
    ({
      rapid: { rating: rapid, change: null },
      blitz: { rating: blitz, change: null },
      bullet: { rating: bullet, change: null },
    }) satisfies RatingsShown;
  const both: Accounts = { lichess: 'me', chesscom: 'me', primary: 'lichess' };

  it('is rapid, else blitz, else bullet, of the primary account', () => {
    const other = { chesscom: ratings(800, 800, 800) };
    expect(publicLevel(both, { lichess: ratings(1700, 1600, 1500), ...other })).toBe(1700);
    expect(publicLevel(both, { lichess: ratings(null, 1600, 1500), ...other })).toBe(1600);
    expect(publicLevel(both, { lichess: ratings(null, null, 1500), ...other })).toBe(1500);
  });
  it('reads a Chess.com rating on the Lichess scale of the same speed', () => {
    const accounts: Accounts = { ...both, primary: 'chesscom' };
    expect(publicLevel(accounts, { chesscom: ratings(984, 700, 700) })).toBe(1400);
    expect(publicLevel(accounts, { chesscom: ratings(null, 1095, 700) })).toBe(1500);
    expect(publicLevel(accounts, { chesscom: ratings(null, null, 1000) })).toBe(
      lichessEquivalent(1000, 'bullet'),
    );
  });
  it('asks the other account when the primary has no rating', () => {
    expect(
      publicLevel(both, { lichess: ratings(null, null, null), chesscom: ratings(984, null, null) }),
    ).toBe(1400);
    expect(publicLevel(both, { chesscom: ratings(984, null, null) })).toBe(1400);
  });
  it('is 1200 when no rating is known', () => {
    expect(PUBLIC_LEVEL_UNKNOWN).toBe(1200);
    expect(publicLevel(null, {})).toBe(1200);
    expect(publicLevel(both, {})).toBe(1200);
    expect(publicLevel(both, { lichess: ratings(null, null, null) })).toBe(1200);
  });
  it('leaves out the ratings of an account that is not connected', () => {
    const accounts: Accounts = { lichess: 'me', chesscom: null, primary: 'lichess' };
    expect(publicLevel(accounts, { chesscom: ratings(2000, null, null) })).toBe(1200);
  });
  it('stays within the ratings there are puzzles for', () => {
    expect(publicLevel(both, { lichess: ratings(450, null, null) })).toBe(600);
    expect(publicLevel(both, { lichess: ratings(2800, null, null) })).toBe(2399);
  });
});

describe('nextPublicPuzzle', () => {
  const puzzle = (id: string, rating: number): PublicPuzzle => ({
    id,
    topic: 'opening',
    fen: '',
    moves: [],
    rating,
  });
  const set = [puzzle('a', 1000), puzzle('b', 1190), puzzle('c', 1210), puzzle('d', 1500)];
  const id = (...args: Parameters<typeof nextPublicPuzzle>) => nextPublicPuzzle(...args)?.id;

  it('is the nearest to the level, the easier of two as near', () => {
    expect(id(set, {}, 1450, [])).toBe('d');
    expect(id(set, {}, 1200, [])).toBe('b');
  });
  it('leaves out the solved ones of this topic only', () => {
    expect(id(set, { 'public:opening:b': went('solved') }, 1200, [])).toBe('c');
    expect(id(set, { 'public:endgame:b': went('solved') }, 1200, [])).toBe('b');
  });
  it('gives the tried ones after the untried ones', () => {
    const results = { 'public:opening:b': went('failed'), 'public:opening:c': went('shown') };
    expect(id(set, results, 1200, [])).toBe('a');
    const rest = { 'public:opening:a': went('solved'), 'public:opening:d': went('solved') };
    expect(id(set, { ...results, ...rest }, 1200, [])).toBe('b');
  });
  it('gives those opened this visit last, the one opened longest ago first', () => {
    expect(id(set, {}, 1200, ['b', 'c'])).toBe('a');
    expect(id(set, {}, 1200, ['c', 'b', 'a', 'd'])).toBe('c');
    expect(id(set, {}, 1200, ['c', 'b', 'c', 'a', 'd'])).toBe('b');
  });
  it('never gives back the puzzle on the screen', () => {
    expect(id([set[0]!], {}, 1200, ['a'])).toBeUndefined();
  });
  it('is null when every one is solved', () => {
    const results = Object.fromEntries(
      set.map((p) => [publicResultId('opening', p.id), went('solved')]),
    );
    expect(nextPublicPuzzle(set, results, 1200, [])).toBeNull();
  });
});

describe('judgePublicMove', () => {
  const CASTLE = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
  const PROMOTE = '7k/4P3/8/8/8/8/8/K7 w - - 0 1';
  // Two mates in one: Ra8 and Rb8.
  const TWO_MATES = '6k1/5ppp/8/8/8/8/8/RR4K1 w - - 0 1';

  it('the stored answer is right, any other legal move wrong', () => {
    expect(judgePublicMove(CASTLE, 'a1a8', 'a1a8')).toBe('right');
    expect(judgePublicMove(CASTLE, 'a1a7', 'a1a8')).toBe('wrong');
  });
  it('another move that gives checkmate is right', () => {
    expect(judgePublicMove(TWO_MATES, 'b1b8', 'a1a8')).toBe('right');
    expect(judgePublicMove(TWO_MATES, 'b1b7', 'a1a8')).toBe('wrong');
  });
  it('castling is judged as the king’s move', () => {
    expect(judgePublicMove(CASTLE, 'e1g1', 'e1g1')).toBe('right');
    expect(judgePublicMove(CASTLE, 'e1c1', 'e1g1')).toBe('wrong');
  });
  it('a promotion must be to the same piece', () => {
    expect(judgePublicMove(PROMOTE, 'e7e8q', 'e7e8q')).toBe('right');
    expect(judgePublicMove(PROMOTE, 'e7e8n', 'e7e8q')).toBe('wrong');
  });
  it('a move that is not legal is wrong', () => {
    expect(judgePublicMove(CASTLE, 'a1b8', 'a1a8')).toBe('wrong');
  });
});
