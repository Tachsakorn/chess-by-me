import { describe, expect, it, vi } from 'vitest';
import type { GameRecord } from '@/contract';

// Speed round 1.4.1, A3: the analyser is told which games come next, so it keeps its engines and
// searches ahead; with nothing running it is told to close them.
const told: Array<string[] | 'release'> = [];
vi.mock('@/analysis', () => ({
  APP_ANALYSIS_OPTIONS: { engine: 'lite', depth: 18, useCloudEval: false },
  lookAheadAnalysis: (games: GameRecord[]) => told.push(games.map((g) => g.id)),
  releaseAnalysis: () => told.push('release'),
  analyzeGame: () => ({ cancel: () => {} }),
}));
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });

const { useAnalysisQueue } = await import('./analysisQueue');
const game = (id: string) => ({ id, moves: [] }) as unknown as GameRecord;

describe('analysis queue: the next games (speed round 1.4.1, A3)', () => {
  it('tells the analyser the waiting games in order, and releases it when nothing runs', () => {
    const queue = useAnalysisQueue.getState();
    queue.enqueue(game('a'));
    expect(told.at(-1)).toEqual([]);
    queue.enqueue(game('b'));
    queue.enqueue(game('c'));
    expect(told.at(-1)).toEqual(['b', 'c']);
    // A game opened for review goes first: the line behind it is announced again.
    useAnalysisQueue.getState().enqueue(game('d'), { first: true });
    expect(useAnalysisQueue.getState().running).toBe('d');
    expect(told.at(-1)).toEqual(useAnalysisQueue.getState().waiting);
    useAnalysisQueue.getState().hold();
    expect(told.at(-1)).toBe('release');
    useAnalysisQueue.getState().release();
    expect(told.at(-1)).toEqual(useAnalysisQueue.getState().waiting);
    useAnalysisQueue.getState().stopAll();
    expect(told.at(-1)).toBe('release');
  });
});
