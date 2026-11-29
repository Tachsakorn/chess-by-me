import { describe, expect, it } from 'vitest';
import { validUsername } from './username';

// Security audit 2026-11-29, S-05: `encodeURIComponent` leaves "." alone, and the address parser
// reads "/player/../games" as "/games": a name must be checked before it goes into an address.
describe('validUsername', () => {
  it('accepts the names Lichess and Chess.com give out', () => {
    for (const name of ['ni5hu', 'Hikaru', 'Magnus_Carlsen', 'some-player', 'a1', 'X', '_dash-']) {
      expect(validUsername(name)).toBe(true);
    }
    expect(validUsername('a'.repeat(40))).toBe(true);
  });

  it('accepts a name with spaces around it, as typed', () => {
    expect(validUsername('  ni5hu ')).toBe(true);
  });

  it('refuses anything that could change the address', () => {
    for (const name of [
      '..',
      '.',
      'a.b',
      'a/b',
      'a?b',
      'a#b',
      'a%2e',
      'a b',
      '',
      '   ',
      'é',
      'a'.repeat(41),
    ]) {
      expect(validUsername(name)).toBe(false);
    }
  });
});
