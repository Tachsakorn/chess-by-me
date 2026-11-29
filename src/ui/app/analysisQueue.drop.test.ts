import { describe, expect, it, vi } from 'vitest';
import type { GameRecord } from '@/contract';

const cancels: string[] = [];
vi.mock('@/analysis', () => ({
  APP_ANALYSIS_OPTIONS: {},
  lookAheadAnalysis: () => {},
  releaseAnalysis: () => {},
  analyzeGame: (game: GameRecord) => ({ cancel: () => cancels.push(game.id) }),
}));
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });

const { useAnalysisQueue } = await import('./analysisQueue');
const game = (id: string) => ({ id, moves: [] }) as unknown as GameRecord;

// Cancel of Analyse games on the Mirror page (2026-11-28).
describe('analysis queue: dropMany', () => {
  it('drops the given games, stops the running one only if it is one of them', () => {
    const queue = useAnalysisQueue.getState();
    queue.enqueue(game('mine'));
    for (const id of ['b1', 'b2', 'b3']) queue.enqueue(game(id));
    expect(useAnalysisQueue.getState().running).toBe('mine');

    useAnalysisQueue.getState().dropMany(['b1', 'b3']);
    expect(cancels).toEqual([]);
    expect(useAnalysisQueue.getState().running).toBe('mine');
    expect(useAnalysisQueue.getState().waiting).toEqual(['b2']);

    useAnalysisQueue.getState().dropMany(['mine']);
    expect(cancels).toEqual(['mine']);
    expect(useAnalysisQueue.getState().running).toBe('b2');
    expect(useAnalysisQueue.getState().waiting).toEqual([]);

    useAnalysisQueue.getState().dropMany(['b2']);
    expect(useAnalysisQueue.getState().running).toBeNull();
  });

  it('on hold, drops waiting games without starting any', () => {
    useAnalysisQueue.getState().stopAll();
    useAnalysisQueue.getState().hold();
    useAnalysisQueue.getState().enqueue(game('x'));
    useAnalysisQueue.getState().enqueue(game('y'));
    useAnalysisQueue.getState().dropMany(['x']);
    expect(useAnalysisQueue.getState()).toMatchObject({ running: null, waiting: ['y'] });
    useAnalysisQueue.getState().release();
  });
});
