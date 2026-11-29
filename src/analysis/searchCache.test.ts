import { describe, expect, it } from 'vitest';
import type { RawEval } from './engine';
import { SearchCache, searchKey } from './searchCache';

const raw = (depth: number): RawEval => ({
  depth,
  lines: [{ rank: 1, score: { kind: 'cp', value: 20 }, pv: ['e2e4'] }],
});

const AFTER_E4_E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2';

describe('searchKey', () => {
  it('leaves out the move number, which the engine answer does not depend on', () => {
    const later = AFTER_E4_E5.replace(/ 2$/, ' 37');
    expect(searchKey('lite', 18, later)).toBe(searchKey('lite', 18, AFTER_E4_E5));
  });

  it('keeps the half-move clock, which changes the engine answer (docs/perf-analysis.md)', () => {
    const clock = AFTER_E4_E5.replace(/ 0 2$/, ' 7 2');
    expect(searchKey('lite', 18, clock)).not.toBe(searchKey('lite', 18, AFTER_E4_E5));
  });

  it('keeps the engine, the depth and every other field apart', () => {
    const keys = new Set([
      searchKey('lite', 18, AFTER_E4_E5),
      searchKey('full', 18, AFTER_E4_E5),
      searchKey('lite', 20, AFTER_E4_E5),
      searchKey('lite', 18, AFTER_E4_E5.replace(' w ', ' b ')),
      searchKey('lite', 18, AFTER_E4_E5.replace(' KQkq ', ' KQ ')),
      searchKey('lite', 18, AFTER_E4_E5.replace(' e6 ', ' - ')),
    ]);
    expect(keys.size).toBe(6);
  });
});

describe('SearchCache', () => {
  it('gives back what was put in under the same key', () => {
    const cache = new SearchCache(10);
    cache.set('a', raw(18));
    expect(cache.get('a')).toEqual(raw(18));
    expect(cache.get('b')).toBeUndefined();
  });

  it('drops the oldest entry once full, and a lookup counts as use', () => {
    const cache = new SearchCache(2);
    cache.set('a', raw(1));
    cache.set('b', raw(2));
    cache.get('a');
    cache.set('c', raw(3));
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toEqual(raw(1));
    expect(cache.get('c')).toEqual(raw(3));
  });
});
