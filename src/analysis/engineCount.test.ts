import { describe, expect, it } from 'vitest';
import { engineCount } from './engineCount';

describe('engineCount', () => {
  it('uses one engine per core but one, at most four, at least one', () => {
    expect(engineCount(1)).toBe(1);
    expect(engineCount(2)).toBe(1);
    expect(engineCount(4)).toBe(3);
    expect(engineCount(8)).toBe(4); // an eight-core phone
    expect(engineCount(24)).toBe(4);
    expect(engineCount(undefined)).toBe(1);
  });

  it('keeps to two on a device with 2 GB of memory or less', () => {
    expect(engineCount(8, 2)).toBe(2);
    expect(engineCount(8, 1)).toBe(2);
    expect(engineCount(2, 1)).toBe(1);
    expect(engineCount(8, 4)).toBe(4);
  });

  // Owner, 2026-11-28 (perf round): a computer that says it has at least 8 GB and 12 threads may
  // use up to eight. Only Chromium reports memory, so Safari, Firefox and iPads keep to four.
  it('uses up to eight on a computer with 8 GB and 12 threads or more', () => {
    expect(engineCount(12, 8)).toBe(8);
    expect(engineCount(16, 8)).toBe(8);
    expect(engineCount(24, 8)).toBe(8);
  });

  it('keeps to four without both: fewer threads, less memory, or memory not reported', () => {
    expect(engineCount(11, 8)).toBe(4);
    expect(engineCount(8, 8)).toBe(4); // an eight-core phone with 8 GB
    expect(engineCount(24, 4)).toBe(4);
    expect(engineCount(24)).toBe(4); // Safari, Firefox: no deviceMemory
  });
});
