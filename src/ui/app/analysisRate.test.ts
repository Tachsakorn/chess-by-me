import { describe, expect, it } from 'vitest';
import { addSample, median, RATE_SAMPLES, rateKey, secondsPerPosition } from './analysisRate';

describe('the analysis speed of this device (Analyse games, 2026-11-28)', () => {
  it('is kept apart by engine count and depth', () => {
    expect(rateKey(8, 18)).toBe('analysisRate:8:18');
    expect(rateKey(4, 18)).not.toBe(rateKey(8, 18));
    expect(rateKey(4, 20)).not.toBe(rateKey(4, 18));
  });

  it('is seconds per position of one finished game; nothing for a game that cannot count', () => {
    expect(secondsPerPosition(21_500, 86)).toBeCloseTo(0.25, 2);
    expect(secondsPerPosition(1_000, 0)).toBeNull();
    expect(secondsPerPosition(0, 86)).toBeNull();
    expect(secondsPerPosition(Number.NaN, 86)).toBeNull();
  });

  it('keeps the last 20 games', () => {
    let samples: number[] = [];
    for (let i = 1; i <= 25; i += 1) samples = addSample(samples, i);
    expect(samples).toHaveLength(RATE_SAMPLES);
    expect(samples[0]).toBe(6);
    expect(samples.at(-1)).toBe(25);
  });

  it('uses the median, so one slow game (a download, a hot phone) does not move it much', () => {
    expect(median([])).toBeNull();
    expect(median([0.3])).toBe(0.3);
    expect(median([0.2, 0.3, 5])).toBe(0.3);
    expect(median([0.2, 0.4])).toBeCloseTo(0.3);
  });
});
