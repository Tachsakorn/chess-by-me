import { describe, expect, it } from 'vitest';
import { sectionOf } from './menuSection';

describe('sectionOf', () => {
  it('puts the Study hub and its puzzles under Study', () => {
    expect(sectionOf('/study')).toBe('/study');
    expect(sectionOf('/study/lichess%3Aabc%2312')).toBe('/study');
  });

  it('keeps the other sections as they were', () => {
    expect(sectionOf('/')).toBe('/');
    expect(sectionOf('/games')).toBe('/games');
    expect(sectionOf('/review/lichess%3Aabc')).toBe('/games');
    expect(sectionOf('/mirror/play')).toBe('/mirror');
    expect(sectionOf('/analysis')).toBe('/search');
    expect(sectionOf('/settings')).toBe('/');
  });

  it('does not take an address that only starts with the word', () => {
    expect(sectionOf('/studying')).toBe('/');
  });
});
