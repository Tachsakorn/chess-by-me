import { describe, expect, it, vi } from 'vitest';
import type { AnalysisEvent, GameRecord } from '@/contract';

// 1.1.1 (owner): "Downloading the engine… N%" only for a real download; an engine already on the
// device is "Loading the engine…".
const runs: { emit(event: AnalysisEvent): void }[] = [];
vi.mock('@/analysis', () => ({
  APP_ANALYSIS_OPTIONS: { engine: 'lite', depth: 18, useCloudEval: false },
  lookAheadAnalysis: () => {},
  releaseAnalysis: () => {},
  analyzeGame: (_game: GameRecord, _options: unknown, emit: (event: AnalysisEvent) => void) => {
    runs.push({ emit });
    return { cancel: () => {} };
  },
}));
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });

const { useAnalysisQueue, UPDATE_MS } = await import('./analysisQueue');
const game = (id: string) => ({ id, moves: [] }) as unknown as GameRecord;

describe('analysis queue: where the engine comes from', () => {
  it('shows a percentage for a download and "device" for files already here', () => {
    vi.useFakeTimers();
    try {
      useAnalysisQueue.getState().enqueue(game('g'));
      const run = runs.at(-1)!;
      run.emit({ type: 'engine-loading', loadedBytes: 30, totalBytes: 100 });
      expect(useAnalysisQueue.getState().download).toBe(30);
      run.emit({ type: 'engine-loading', loadedBytes: 30, totalBytes: 100, cached: true });
      vi.advanceTimersByTime(UPDATE_MS);
      expect(useAnalysisQueue.getState().download).toBe('device');
      run.emit({ type: 'engine-loading', loadedBytes: 100, totalBytes: null, cached: true });
      vi.advanceTimersByTime(UPDATE_MS);
      expect(useAnalysisQueue.getState().download).toBe('device');
    } finally {
      useAnalysisQueue.getState().stopAll();
      vi.useRealTimers();
    }
  });
});

// Speed round 1.4.1, A6: progress reaches the screen at most four times a second.
describe('analysis queue: progress updates', () => {
  it('applies the events of 250 ms together, in order, and the end of the game at once', () => {
    vi.useFakeTimers();
    try {
      useAnalysisQueue.getState().enqueue(game('p'));
      const run = runs.at(-1)!;
      let updates = 0;
      const stop = useAnalysisQueue.subscribe(() => (updates += 1));
      const total = 40;
      run.emit({ type: 'engine-loading', loadedBytes: 1, totalBytes: 1, cached: true });
      for (let done = 1; done <= total; done += 1) {
        run.emit({ type: 'position', position: { ply: done - 1 } as never, done, total });
        vi.advanceTimersByTime(10);
      }
      // 400 ms of events: the first at once, then one update per 250 ms.
      expect(updates).toBeLessThanOrEqual(3);
      vi.advanceTimersByTime(UPDATE_MS);
      expect(useAnalysisQueue.getState().percent).toBe(100);
      expect(useAnalysisQueue.getState().download).toBeNull();
      const before = updates;
      run.emit({ type: 'failed', error: { code: 'engine-crashed', detail: null } });
      expect(updates).toBeGreaterThan(before);
      expect(useAnalysisQueue.getState().failed).toContain('p');
      stop();
    } finally {
      useAnalysisQueue.getState().stopAll();
      vi.useRealTimers();
    }
  });
});

describe('analysis queue: stopAll (Fable review 1.1 B4-01)', () => {
  it('drops the running game and the line, and ignores what the stopped run still sends', () => {
    const queue = useAnalysisQueue.getState();
    queue.enqueue(game('x'));
    queue.enqueue(game('y'));
    const run = runs.at(-1)!;
    useAnalysisQueue.getState().stopAll();
    expect(useAnalysisQueue.getState()).toMatchObject({ running: null, waiting: [], live: {} });
    run.emit({ type: 'engine-loading', loadedBytes: 50, totalBytes: 100 });
    run.emit({ type: 'failed', error: { code: 'engine-crashed', detail: null } });
    expect(useAnalysisQueue.getState()).toMatchObject({
      running: null,
      download: null,
      failed: [],
    });
  });
});
