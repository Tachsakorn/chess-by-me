import { describe, expect, it } from 'vitest';
import { newBatch, progressOf, rebuildStep, settleBatch, type QueueView } from './analyseBatch';

const view = (over: Partial<QueueView> = {}): QueueView => ({
  running: null,
  waiting: [],
  failed: [],
  analysed: new Set(),
  held: false,
  now: 0,
  ...over,
});

const start = () =>
  newBatch(
    [
      { id: 'a', positions: 100 },
      { id: 'b', positions: 50 },
      { id: 'c', positions: 50 },
    ],
    0.2,
    1_000,
  );

describe('a batch of Analyse games (2026-11-28)', () => {
  it('starts running, with every game left and the estimate as its rate', () => {
    const batch = start();
    expect(progressOf(batch)).toEqual({
      total: 3,
      settled: 0,
      failed: 0,
      positionsLeft: 200,
      secondsLeft: 40,
      status: 'running',
      paused: false,
    });
  });

  it('counts a game done once it left the queue analysed, and measures the rate from it', () => {
    let batch = start();
    batch = settleBatch(
      batch,
      view({ running: 'b', waiting: ['c'], analysed: new Set(['a']), now: 11_000 }),
    );
    expect(batch.done).toEqual(['a']);
    // 10 s for 100 positions: 0.1 s each, so 100 positions left take about 10 s.
    expect(progressOf(batch)).toMatchObject({ settled: 1, positionsLeft: 100, secondsLeft: 10 });
  });

  it('counts a failed game once, never asks again, and finishes when every game is settled', () => {
    let batch = start();
    batch = settleBatch(batch, view({ running: 'c', failed: ['a', 'b'], now: 2_000 }));
    expect(batch.failed).toEqual(['a', 'b']);
    batch = settleBatch(batch, view({ failed: ['a', 'b'], analysed: new Set(['c']), now: 3_000 }));
    expect(progressOf(batch)).toMatchObject({ settled: 3, failed: 2, status: 'finished' });
  });

  it('a game taken out by something else (Disconnect, Clear saved data) is neither done nor failed', () => {
    let batch = start();
    batch = settleBatch(batch, view({ now: 2_000 }));
    expect(batch.done).toEqual([]);
    expect(batch.failed).toEqual([]);
    expect(progressOf(batch).status).toBe('finished');
  });

  it('time on hold (a Mirror game) does not count in the rate, and shows as paused', () => {
    let batch = start();
    batch = settleBatch(
      batch,
      view({ running: null, waiting: ['a', 'b', 'c'], held: true, now: 5_000 }),
    );
    expect(progressOf(batch).paused).toBe(true);
    batch = settleBatch(
      batch,
      view({ running: 'a', waiting: ['b', 'c'], held: false, now: 105_000 }),
    );
    expect(progressOf(batch).paused).toBe(false);
    // Running 1 s -> 5 s, then on hold 100 s, then 5 s more: 9 s for game a's 100 positions.
    batch = settleBatch(
      batch,
      view({ running: 'b', waiting: ['c'], analysed: new Set(['a']), now: 110_000 }),
    );
    expect(progressOf(batch).secondsLeft).toBeCloseTo(9);
  });

  it("a game opened on its review meanwhile is still the batch's: done when analysed", () => {
    let batch = start();
    batch = settleBatch(batch, view({ running: 'c', waiting: ['a', 'b'], now: 2_000 }));
    batch = settleBatch(
      batch,
      view({ running: 'a', waiting: ['b'], analysed: new Set(['c']), now: 3_000 }),
    );
    expect(batch.done).toEqual(['c']);
  });
});

describe('when the Mirror is built again during a batch', () => {
  it('after every 10 games done, and once when the batch ends', () => {
    const batch = start();
    expect(rebuildStep(null)).toBe('none');
    expect(rebuildStep(batch)).toBe('0');
    expect(rebuildStep({ ...batch, done: new Array(9).fill('x') })).toBe('0');
    expect(rebuildStep({ ...batch, done: new Array(10).fill('x') })).toBe('1');
    expect(rebuildStep({ ...batch, done: new Array(23).fill('x') })).toBe('2');
    expect(rebuildStep({ ...batch, done: ['x'], status: 'finished' })).toBe('end');
    expect(rebuildStep({ ...batch, status: 'cancelled' })).toBe('end');
  });
});
