import { describe, expect, it, vi } from 'vitest';
import type { GameRecord } from '@/contract';

const cancels: string[] = [];
// An engine that never finishes; each run says when it is cancelled.
vi.mock('@/analysis', () => ({
  APP_ANALYSIS_OPTIONS: {},
  lookAheadAnalysis: () => {},
  releaseAnalysis: () => {},
  analyzeGame: (game: GameRecord) => ({ cancel: () => cancels.push(game.id) }),
}));

const { useAnalysisQueue } = await import('./analysisQueue');

const game = (id: string) => ({ id, moves: [] }) as unknown as GameRecord;

describe('analysis queue on hold (a Mirror game uses the engine, 1.4)', () => {
  it('stops the running game, keeps it first in line, and starts it again on release', () => {
    const queue = useAnalysisQueue.getState();
    queue.enqueue(game('a'));
    queue.enqueue(game('b'));
    expect(useAnalysisQueue.getState().running).toBe('a');

    useAnalysisQueue.getState().hold();
    expect(cancels).toEqual(['a']);
    expect(useAnalysisQueue.getState().running).toBeNull();
    expect(useAnalysisQueue.getState().waiting).toEqual(['a', 'b']);

    // A game asked for while on hold waits too.
    useAnalysisQueue.getState().enqueue(game('c'), { first: true });
    expect(useAnalysisQueue.getState().running).toBeNull();
    expect(useAnalysisQueue.getState().waiting).toEqual(['c', 'a', 'b']);

    useAnalysisQueue.getState().release();
    expect(useAnalysisQueue.getState().running).toBe('c');
    expect(useAnalysisQueue.getState().waiting).toEqual(['a', 'b']);
  });

  it('does nothing on release when nothing waits', () => {
    useAnalysisQueue.getState().stopAll();
    useAnalysisQueue.getState().hold();
    useAnalysisQueue.getState().release();
    expect(useAnalysisQueue.getState().running).toBeNull();
  });
});
