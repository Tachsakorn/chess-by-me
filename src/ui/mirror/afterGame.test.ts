import { describe, expect, it } from 'vitest';
import { afterGameNotes } from './afterGame';
import { newGame, parseTimeChoice, playMove, type BotMoveInfo, type MirrorGame } from './game';

const START = Date.UTC(2026, 10, 27, 12, 0, 0);

const info = (over: Partial<BotMoveInfo>): BotMoveInfo => ({
  source: 'engine-normal',
  loss: 1,
  phase: 'opening',
  clock: 'over60',
  book: null,
  owed: 0,
  blunderChance: 0.05,
  ...over,
});

/** The user is white; every black move carries the given bot info. */
function play(moves: [string, BotMoveInfo?][]): MirrorGame {
  let g = newGame(parseTimeChoice('3+0'), 'white', START);
  moves.forEach(([uci, bot], i) => {
    g = playMove(g, uci, START + (i + 1) * 1000, bot ?? null);
  });
  return g;
}

const book = (count: number, total: number) =>
  info({ source: 'book', loss: null, book: { count, total } });

describe('the after-game notes (owner, 2026-11-27: two lines each at most)', () => {
  it('names the book line from the start to the bot’s last book move, and how often', () => {
    const g = play([
      ['e2e4'],
      ['e7e5', book(30, 31)],
      ['g1f3'],
      ['b8c6', book(13.6, 16.2)],
      ['f1c4'],
      ['f8c5', info({})],
      ['c2c3'],
      ['g8f6', book(3, 3)],
    ]);
    expect(afterGameNotes(g).book).toEqual({
      first: '1. e4',
      last: '2... Nc6',
      san: 'Nc6',
      count: 14,
      total: 16,
    });
  });

  it('has no book note without a book move', () => {
    expect(afterGameNotes(play([['e2e4'], ['e7e5', info({})]])).book).toBeNull();
  });

  it('picks the bot’s biggest slip, with where it happened and how often the user slips there', () => {
    const g = play([
      ['e2e4'],
      ['e7e5', info({})],
      ['g1f3'],
      ['f7f6', info({ source: 'engine-blunder', loss: 18, phase: 'opening', blunderChance: 0.04 })],
      ['f3e5'],
      [
        'f6e5',
        info({
          source: 'engine-blunder',
          loss: 31,
          phase: 'middlegame',
          clock: 'under20',
          blunderChance: 0.091,
        }),
      ],
    ]);
    expect(afterGameNotes(g).slip).toEqual({
      move: '3... fxe5',
      phase: 'middlegame',
      clock: 'under20',
      percent: 9,
    });
  });

  it('has no slip note when the bot made none', () => {
    expect(afterGameNotes(play([['e2e4'], ['e7e5', info({})]])).slip).toBeNull();
  });
});
