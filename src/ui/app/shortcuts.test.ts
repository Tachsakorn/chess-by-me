import { describe, expect, it } from 'vitest';
import { SHORTCUT_GROUPS, STUDY_SHORTCUT_GROUPS, shortcutFor, studyShortcutFor } from './shortcuts';

describe('shortcutFor', () => {
  it('steps back with the left arrow, k and p', () => {
    for (const key of ['ArrowLeft', 'k', 'K', 'p', 'P']) expect(shortcutFor(key)).toBe('previous');
  });

  it('steps forward with the right arrow, j and n', () => {
    for (const key of ['ArrowRight', 'j', 'J', 'n', 'N']) expect(shortcutFor(key)).toBe('next');
  });

  it('goes to the start with Home and the up arrow, to the end with End and the down arrow', () => {
    expect(shortcutFor('Home')).toBe('first');
    expect(shortcutFor('ArrowUp')).toBe('first');
    expect(shortcutFor('End')).toBe('last');
    expect(shortcutFor('ArrowDown')).toBe('last');
  });

  it('flips with f, leaves a line with Escape, opens the help with ?', () => {
    expect(shortcutFor('f')).toBe('flip');
    expect(shortcutFor('F')).toBe('flip');
    expect(shortcutFor('Escape')).toBe('exit');
    expect(shortcutFor('?')).toBe('help');
  });

  it('knows no other key', () => {
    for (const key of ['a', ' ', 'Enter', 'Tab', '/', 'Shift']) expect(shortcutFor(key)).toBeNull();
  });

  it('lists every key it knows in the help, and nothing it does not know', () => {
    const listed = SHORTCUT_GROUPS.flatMap((group) => group.keys);
    for (const key of listed)
      expect(shortcutFor(key), key).toBe(
        SHORTCUT_GROUPS.find((group) => group.keys.includes(key))!.action,
      );
    for (const key of ['ArrowLeft', 'k', 'p', 'ArrowRight', 'j', 'n', 'Home', 'ArrowUp', 'End']) {
      expect(listed).toContain(key);
    }
    expect(listed).toEqual(expect.arrayContaining(['ArrowDown', 'f', 'Escape', '?']));
  });
});

describe('studyShortcutFor (a Study puzzle)', () => {
  it('gives h Hint, s Skip, n Next puzzle, in either case', () => {
    for (const key of ['h', 'H']) expect(studyShortcutFor(key)).toBe('hint');
    for (const key of ['s', 'S']) expect(studyShortcutFor(key)).toBe('skip');
    for (const key of ['n', 'N']) expect(studyShortcutFor(key)).toBe('nextPuzzle');
  });

  it('tries again with Escape, opens the help with ?, plays a typed move with Enter', () => {
    expect(studyShortcutFor('Escape')).toBe('tryAgain');
    expect(studyShortcutFor('?')).toBe('help');
    expect(studyShortcutFor('Enter')).toBe('play');
  });

  it('knows no other key', () => {
    for (const key of ['a', 'j', 'ArrowLeft', ' ', 'Tab', 'Shift', 'f']) {
      expect(studyShortcutFor(key), key).toBeNull();
    }
  });

  it('lists every key it knows in the help', () => {
    for (const { action, keys } of STUDY_SHORTCUT_GROUPS) {
      for (const key of keys) expect(studyShortcutFor(key), key).toBe(action);
    }
  });
});
