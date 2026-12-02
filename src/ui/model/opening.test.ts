import { describe, expect, it } from 'vitest';
import { openingOf } from './opening';

describe('openingOf', () => {
  it('reads the Opening tag of a Lichess PGN', () => {
    expect(openingOf('[Event "Rated"]\n[Opening "Caro-Kann Defense"]\n\n1. e4 c6')).toBe(
      'Caro-Kann Defense',
    );
  });

  it('names a Chess.com game from its ECOUrl, up to the first move', () => {
    expect(
      openingOf(
        '[ECOUrl "https://www.chess.com/openings/Italian-Game-Two-Knights-Modern-Bishops-Opening-4...h6-5.O-O"]',
      ),
    ).toBe('Italian Game Two Knights Modern Bishops Opening');
    expect(
      openingOf('[ECOUrl "https://www.chess.com/openings/Indian-Game-2.Bf4-g6-3.e3-Bg7"]'),
    ).toBe('Indian Game');
  });

  it('prefers the Opening tag, and gives null when neither says anything', () => {
    expect(
      openingOf(
        '[ECOUrl "https://www.chess.com/openings/Indian-Game"]\n[Opening "Petrov\'s Defense"]',
      ),
    ).toBe("Petrov's Defense");
    expect(openingOf('[Event "?"]\n[Opening "?"]\n\n1. e4')).toBeNull();
    expect(openingOf('1. e4 e5')).toBeNull();
    expect(openingOf('[ECOUrl "https://www.chess.com/openings/"]')).toBeNull();
  });
});
