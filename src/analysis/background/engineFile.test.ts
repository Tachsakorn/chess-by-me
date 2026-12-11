import { describe, expect, it } from 'vitest';
import type { AnalysisError, AnalysisEvent, GameRecord } from '@/contract';
import fixture from '../../../fixtures/lichess-LAGvRNey/game.json';
import { createAnalyzeGame } from '../analyzeGame';
import { loadOpeningBook } from '../classify';
import { isNotOnDevice, NOT_ON_DEVICE } from './engineFile';

const game = fixture as GameRecord;

/** The error a run gets when its engine preparation throws `error`. */
function failureOf(error: Error): Promise<AnalysisError> {
  const analyse = createAnalyzeGame({
    createEngine: () => {
      throw new Error('no engine may be made');
    },
    loadOpeningBook,
    prepareEngine: () => Promise.reject(error),
  });
  return new Promise((resolve) => {
    analyse(game, { engine: 'lite', depth: 18, useCloudEval: false }, (e: AnalysisEvent) => {
      if (e.type === 'failed') resolve(e.error);
    });
  });
}

describe('isNotOnDevice (R4, question 6: the background never downloads the engine)', () => {
  it('tells the refusal of the background preparation from other failures', async () => {
    const refused = await failureOf(new Error(NOT_ON_DEVICE));
    expect(refused.code).toBe('engine-load-failed');
    expect(isNotOnDevice(refused)).toBe(true);

    const offline = await failureOf(new Error('HTTP 503'));
    expect(offline.code).toBe('engine-load-failed');
    expect(isNotOnDevice(offline)).toBe(false);
  });

  it('is false for other codes and for a missing detail', () => {
    expect(isNotOnDevice({ code: 'engine-crashed', detail: NOT_ON_DEVICE })).toBe(false);
    expect(isNotOnDevice({ code: 'engine-load-failed', detail: null })).toBe(false);
  });
});
