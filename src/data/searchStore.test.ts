import { describe, expect, it } from 'vitest';
import { entriesToDrop, MAX_KEPT_SEARCHES } from './searchStore';

describe('search results kept on the device: size (speed round 1.4.1, A1)', () => {
  it('drops nothing up to the limit', () => {
    expect(entriesToDrop(0, 100)).toBe(0);
    expect(entriesToDrop(100, 100)).toBe(0);
  });

  it('past the limit, drops down to nine tenths of it, so it is not trimmed at every write', () => {
    expect(entriesToDrop(101, 100)).toBe(11);
    expect(entriesToDrop(250, 100)).toBe(160);
  });

  it('keeps about 50 MB at about 0.56 KB a result', () => {
    expect((MAX_KEPT_SEARCHES * 0.56) / 1024).toBeGreaterThan(45);
    expect((MAX_KEPT_SEARCHES * 0.56) / 1024).toBeLessThan(55);
  });
});
