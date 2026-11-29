import { describe, expect, it, vi } from 'vitest';
import type { AnalysisEvent, GameAnalysis, GameRecord } from '@/contract';

// Analyse games (2026-11-28): every completed analysis records how fast this device was.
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
const recorded: unknown[][] = [];
vi.mock('./analysisRate', () => ({
  recordRate: (...args: unknown[]) => {
    recorded.push(args);
    return Promise.resolve();
  },
}));
vi.mock('@/data/local', () => ({
  local: { putAnalysis: () => Promise.resolve() },
  onWriteFailure: () => {},
}));
vi.mock('@/analysis/engineCount', () => ({ deviceEngineCount: () => 8 }));
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });

const { useAnalysisQueue } = await import('./analysisQueue');
const game = (id: string) => ({ id, moves: [] }) as unknown as GameRecord;

describe('analysis queue: the speed of this device', () => {
  it('records engines, depth, time and positions of a completed game, not of a failed one', () => {
    vi.useFakeTimers();
    try {
      useAnalysisQueue.getState().enqueue(game('a'));
      vi.advanceTimersByTime(21_000);
      const analysis = {
        positions: new Array(86).fill({}),
        moves: [],
        white: {},
        black: {},
        engine: { depth: 18 },
      };
      runs.at(-1)!.emit({ type: 'completed', analysis: analysis as unknown as GameAnalysis });
      expect(recorded).toEqual([[8, 18, 21_000, 86]]);

      useAnalysisQueue.getState().enqueue(game('b'));
      runs.at(-1)!.emit({ type: 'failed', error: { code: 'engine-crashed', detail: null } });
      expect(recorded).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
