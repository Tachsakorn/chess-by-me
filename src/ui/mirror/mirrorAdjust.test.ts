import { describe, expect, it } from 'vitest';
import {
  emptyAdjustment,
  type BaseSnapshot,
  type MirrorAdjustment,
} from '@/analysis/mirror/adjust';
import { settleAll } from './mirrorAdjust';

const OWNER = 'chesscom:someone';
const BASE: BaseSnapshot = { tier: 'phase', meanLoss: 2, rate: 0.07 };
const NOW = '2026-11-29T12:00:00.000Z';
const stored: MirrorAdjustment = {
  ...emptyAdjustment(OWNER),
  byBucket: {
    blitz: { step: 2, since: '2026-11-28T00:00:00.000Z', base: BASE, last: null },
    rapid: { step: -1, since: null, base: BASE, last: null },
  },
};

describe('settleAll (the Mirror loaded or built again)', () => {
  it('keeps every step and count when the Mirror is about the same', () => {
    const settled = settleAll(stored, [], { ...BASE, meanLoss: 2.1 }, NOW);
    expect(settled.byBucket).toEqual(stored.byBucket);
  });

  it('restarts the count of every bucket and keeps the steps when it is another bot', () => {
    const rebuilt: BaseSnapshot = { ...BASE, tier: 'phase-clock' };
    const settled = settleAll(stored, [], rebuilt, NOW);
    expect(settled.byBucket.blitz).toEqual({ step: 2, since: NOW, base: rebuilt, last: null });
    expect(settled.byBucket.rapid).toEqual({ step: -1, since: NOW, base: rebuilt, last: null });
    expect(settled.byBucket.bullet).toBeUndefined();
  });
});
