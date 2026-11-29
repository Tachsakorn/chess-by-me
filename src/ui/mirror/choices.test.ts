import { describe, expect, it } from 'vitest';
import { DEFAULT_CHOICES, parseChoices, parsePlayState } from './choices';

describe('saved Mirror choices', () => {
  it('keeps valid values and replaces anything else', () => {
    expect(parseChoices({ color: 'black', mode: 'serious', level: 1900 })).toEqual({
      color: 'black',
      mode: 'serious',
      level: 1900,
    });
    expect(parseChoices({ color: 'green', mode: 'blitz', level: 1234 })).toEqual(DEFAULT_CHOICES);
    expect(parseChoices(null)).toEqual(DEFAULT_CHOICES);
  });
});

describe('the play screen state', () => {
  it('accepts what the setup screen sends', () => {
    const state = { time: '3+2', color: 'white', mode: 'practice', level: null };
    expect(parsePlayState(state)).toEqual(state);
    expect(parsePlayState({ ...state, level: 1100 })).toEqual({ ...state, level: 1100 });
  });

  it('refuses anything else', () => {
    expect(parsePlayState(null)).toBeNull();
    expect(
      parsePlayState({ time: '2+1', color: 'white', mode: 'practice', level: null }),
    ).toBeNull();
    expect(
      parsePlayState({ time: '3+2', color: 'random', mode: 'practice', level: null }),
    ).toBeNull();
    expect(
      parsePlayState({ time: '3+2', color: 'white', mode: 'practice', level: 999 }),
    ).toBeNull();
  });
});
