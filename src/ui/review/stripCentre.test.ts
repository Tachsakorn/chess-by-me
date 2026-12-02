import { describe, expect, it } from 'vitest';
import { centredScroll, plyAtCentre } from './stripCentre';

// Three moves 40 wide with 10 between them, as the strip lays them out (left edge, width).
const items = [
  { ply: 1, start: 100, width: 40 },
  { ply: 2, start: 150, width: 40 },
  { ply: 3, start: 200, width: 60 },
];

describe('plyAtCentre', () => {
  it('picks the move whose middle is nearest the middle of the strip', () => {
    // A 200-wide strip scrolled to 20: its middle is at 120, the middle of ply 1.
    expect(plyAtCentre(items, 20, 200)).toBe(1);
    expect(plyAtCentre(items, 70, 200)).toBe(2); // middle 170
    expect(plyAtCentre(items, 130, 200)).toBe(3); // middle 230
  });

  it('takes the nearer one between two moves', () => {
    expect(plyAtCentre(items, 44, 200)).toBe(1); // middle 144: 24 from ply 1, 26 from ply 2
    expect(plyAtCentre(items, 46, 200)).toBe(2); // middle 146
  });

  it('keeps the first or the last move past either end', () => {
    expect(plyAtCentre(items, -500, 200)).toBe(1);
    expect(plyAtCentre(items, 5000, 200)).toBe(3);
  });

  it('has nothing to pick in an empty strip', () => {
    expect(plyAtCentre([], 0, 200)).toBeNull();
  });
});

describe('centredScroll', () => {
  it('is the scroll that puts a move in the middle, and the round trip is the same move', () => {
    for (const item of items) {
      const left = centredScroll(item, 200);
      expect(left + 100).toBe(item.start + item.width / 2);
      expect(plyAtCentre(items, left, 200)).toBe(item.ply);
    }
  });
});
