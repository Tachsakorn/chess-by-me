import { describe, expect, it } from 'vitest';
import { addGameToBook, ageWeight, bookChoices, decayBook, emptyBook, gameWeight } from './book';
import { fen4 } from './fen4';
import { fixture, pgnGame } from './testing';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const NOW = Date.parse('2026-11-27T00:00:00Z');
const DAY = 86_400_000;

describe('ageWeight', () => {
  it('halves every 180 days (est.) and is 1 for a game played now', () => {
    expect(ageWeight(NOW, NOW)).toBe(1);
    expect(ageWeight(NOW - 180 * DAY, NOW)).toBeCloseTo(0.5);
    expect(ageWeight(NOW - 360 * DAY, NOW)).toBeCloseTo(0.25);
  });

  it('never counts a future date as more than now', () => {
    expect(ageWeight(NOW + 10 * DAY, NOW)).toBe(1);
  });
});

describe('gameWeight', () => {
  it('halves a game played at a rating more than 300 away from now', () => {
    expect(gameWeight({ playedAt: NOW, rating: 1500 }, 1500, NOW)).toBe(1);
    expect(gameWeight({ playedAt: NOW, rating: 1199 }, 1500, NOW)).toBe(0.5);
    expect(gameWeight({ playedAt: NOW, rating: 1200 }, 1500, NOW)).toBe(1);
  });

  it('counts a game without a date as half a year old', () => {
    expect(gameWeight({ playedAt: null, rating: null }, null, NOW)).toBeCloseTo(0.5);
  });
});

describe('addGameToBook', () => {
  it('counts only the user moves, under the colour the user played, keyed by fen4', () => {
    const book = emptyBook();
    const game = pgnGame('[White "me"]\n[Black "them"]\n\n1. e4 e5 2. Nf3 Nc6 *');
    addGameToBook(book, game, 'white', 1);
    expect(book.white[fen4(START)]).toEqual({ e2e4: 1 });
    expect(Object.keys(book.white)).toHaveLength(2);
    expect(book.black).toEqual({});
  });

  it('adds weights of games that reach the same position', () => {
    const book = emptyBook();
    addGameToBook(book, pgnGame('1. e4 e5 *'), 'white', 1);
    addGameToBook(book, pgnGame('1. e4 c5 *'), 'white', 0.5);
    addGameToBook(book, pgnGame('1. d4 d5 *'), 'white', 0.25);
    expect(book.white[fen4(START)]).toEqual({ e2e4: 1.5, d2d4: 0.25 });
  });

  it('stops after the first 30 plies (est.)', () => {
    const { game } = fixture('lichess-LAGvRNey');
    const book = emptyBook();
    addGameToBook(book, game, 'black', 1);
    expect(Object.keys(book.black)).toHaveLength(15);
  });
});

describe('decayBook', () => {
  it('multiplies every count and drops what falls below 0.05', () => {
    const book = emptyBook();
    book.white['k'] = { e2e4: 1, d2d4: 0.08 };
    book.black['j'] = { e7e5: 0.06 };
    decayBook(book, 0.5);
    expect(book.white).toEqual({ k: { e2e4: 0.5 } });
    expect(book.black).toEqual({});
  });
});

describe('bookChoices', () => {
  it('gives the counts and their total for the side to move', () => {
    const book = emptyBook();
    book.white[fen4(START)] = { e2e4: 2, d2d4: 1 };
    expect(bookChoices(book, START)).toEqual({ moves: { e2e4: 2, d2d4: 1 }, total: 3 });
  });

  it('gives nothing for a position not in the book', () => {
    expect(bookChoices(emptyBook(), START)).toEqual({ moves: {}, total: 0 });
  });
});
