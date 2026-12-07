import { describe, expect, it } from 'vitest';
import { chipColors, diamondPoints, markShape } from './graphMarks';

describe('Home graph marks (direction C)', () => {
  it('draws costly errors as diamonds and every other move as a circle', () => {
    expect(markShape('blunder')).toBe('diamond');
    expect(markShape('mistake')).toBe('diamond');
    expect(markShape('miss')).toBe('diamond');
    expect(markShape('inaccuracy')).toBe('circle');
    expect(markShape('brilliant')).toBe('circle');
    expect(markShape('best')).toBe('circle');
  });

  it('places the diamond corners around the point', () => {
    expect(diamondPoints(10, 20, 4)).toBe('10,16 14,20 10,24 6,20');
  });

  it('takes chip colours from the tokens, Miss as Mistake, Blunder in its icon colour', () => {
    expect(chipColors('inaccuracy')).toEqual({
      text: 'var(--q-inaccuracy-text, var(--q-inaccuracy))',
      ground: 'var(--q-inaccuracy-tint)',
      mark: 'var(--q-inaccuracy)',
    });
    expect(chipColors('miss').ground).toBe('var(--q-mistake-tint)');
    expect(chipColors('blunder').text).toBe('var(--q-blunder-text, var(--q-blunder))');
  });
});
