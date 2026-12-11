import { describe, expect, it, vi } from 'vitest';
import type { AnalysisEvent, GameAnalysis, GameRecord } from '@/contract';

// Code review 2026-12-09, #3: a game whose analysis is done but still being saved was put back
// first in line by hold() (a Mirror game starts) or pagehide (the app is left). Once saved it was
// forgotten, and the next start found no game first in line and emptied the whole queue.
const runs: { id: string; emit(event: AnalysisEvent): void }[] = [];
vi.mock('@/analysis', () => ({
  APP_ANALYSIS_OPTIONS: { engine: 'lite', depth: 18, useCloudEval: false },
  lookAheadAnalysis: () => {},
  releaseAnalysis: () => {},
  analyzeGame: (game: GameRecord, _options: unknown, emit: (event: AnalysisEvent) => void) => {
    runs.push({ id: game.id, emit });
    return { cancel: () => {} };
  },
}));
vi.mock('./analysisRate', () => ({ recordRate: () => Promise.resolve() }));
/** Saves wait until the test lets them finish. */
const saves: Array<() => void> = [];
vi.mock('@/data/local', () => ({
  local: {
    putAnalysis: () => new Promise<void>((resolve) => saves.push(resolve)),
  },
  onWriteFailure: () => {},
}));
vi.mock('@/analysis/engineCount', () => ({ deviceEngineCount: () => 4 }));
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
// The queue listens for pagehide on window, which Node does not have.
const listeners = new Map<string, (event: unknown) => void>();
vi.stubGlobal('window', {
  addEventListener: (type: string, listener: (event: unknown) => void) =>
    listeners.set(type, listener),
});

const { useAnalysisQueue } = await import('./analysisQueue');
const game = (id: string) => ({ id, moves: [] }) as unknown as GameRecord;
const analysis = {
  positions: [],
  moves: [],
  white: { accuracy: 90 },
  black: { accuracy: 80 },
  engine: { depth: 18 },
} as unknown as GameAnalysis;
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function complete(id: string) {
  const run = runs.findLast((r) => r.id === id);
  run!.emit({ type: 'completed', analysis });
}

describe('analysis queue: a game finished but still saving', () => {
  it('is not put back in line by hold(), and the games after it still run on release', async () => {
    const queue = useAnalysisQueue.getState();
    for (const id of ['a', 'b', 'c']) queue.enqueue(game(id));
    expect(useAnalysisQueue.getState().running).toBe('a');

    complete('a'); // analysed; the save is still on its way
    useAnalysisQueue.getState().hold();
    expect(useAnalysisQueue.getState().waiting).toEqual(['b', 'c']);

    saves.shift()!();
    await settle();
    useAnalysisQueue.getState().release();
    expect(useAnalysisQueue.getState().running).toBe('b');
    expect(useAnalysisQueue.getState().waiting).toEqual(['c']);
    expect(runs.filter((r) => r.id === 'a')).toHaveLength(1);
  });

  it('is not put back in line when the page is left, and the games after it run on return', async () => {
    useAnalysisQueue.getState().stopAll();
    const queue = useAnalysisQueue.getState();
    for (const id of ['d', 'e', 'f']) queue.enqueue(game(id));
    expect(useAnalysisQueue.getState().running).toBe('d');

    complete('d');
    listeners.get('pagehide')!({});
    expect(useAnalysisQueue.getState().waiting).toEqual(['e', 'f']);

    saves.shift()!();
    await settle();
    listeners.get('pageshow')!({ persisted: true });
    expect(useAnalysisQueue.getState().running).toBe('e');
    expect(useAnalysisQueue.getState().waiting).toEqual(['f']);
  });
});
