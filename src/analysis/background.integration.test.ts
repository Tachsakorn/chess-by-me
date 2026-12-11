import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { AnalysisEvent, AnalysisOptions, GameAnalysis, GameRecord } from '@/contract';
import { createAnalyzeGame } from './analyzeGame';
import { loadOpeningBook } from './classify';
import { UciEngine, type RawEval } from './engine';
import { createNodeTransport } from './engine/testing/nodeTransport';

// R4 plan Task 2: the background analyser (one engine) and the review's (several) write every
// search to the same device store, so a game the background half-did is finished by the review
// without searching those positions again, and the result is exactly the stored analysis.
const NAME = 'lichess-LAGvRNey';
const OPTIONS: AnalysisOptions = { engine: 'lite', depth: 18, useCloudEval: false };
const STOP_AFTER = 30;

function read<T>(file: string): T {
  const url = new URL(`../../fixtures/${NAME}/${file}`, import.meta.url);
  return JSON.parse(readFileSync(fileURLToPath(url), 'utf8')) as T;
}

/** A store in memory, standing in for the device's (src/data/searchStore.ts). */
function memoryStore() {
  const kept = new Map<string, RawEval>();
  return {
    kept,
    get: (key: string) => Promise.resolve(kept.get(key)),
    put: (key: string, value: RawEval) => {
      kept.set(key, value);
    },
  };
}

describe('background then review share one store (real lite engine, depth 18)', () => {
  it('the review finishes a game the background stopped, searching only what was left', async () => {
    const game = read<GameRecord>('game.json');
    const store = memoryStore();

    // The background: one engine, stopped after STOP_AFTER positions (the reader opened the game).
    const background = createAnalyzeGame({
      engines: 1,
      createEngine: (variant) => new UciEngine(createNodeTransport(variant)),
      loadOpeningBook,
      store,
    });
    const total = await new Promise<number>((resolve, reject) => {
      const handle = background(game, OPTIONS, (e: AnalysisEvent) => {
        if (e.type === 'position' && e.done === STOP_AFTER) {
          handle.cancel();
          resolve(e.total);
        }
        if (e.type === 'completed') reject(new Error('the background finished before the stop'));
        if (e.type === 'failed' && e.error.code !== 'cancelled') {
          reject(new Error(`${e.error.code}: ${e.error.detail}`));
        }
      });
    });
    expect(store.kept.size).toBeGreaterThan(0);

    // The review: four engines, the same store; every search it makes is counted.
    let searches = 0;
    const review = createAnalyzeGame({
      engines: 4,
      createEngine: (variant) => {
        const engine = new UciEngine(createNodeTransport(variant));
        const evaluate = engine.evaluate.bind(engine);
        engine.evaluate = (...search) => {
          searches += 1;
          return evaluate(...search);
        };
        return engine;
      },
      loadOpeningBook,
      store,
    });
    const analysis = await new Promise<GameAnalysis>((resolve, reject) => {
      review(game, OPTIONS, (e: AnalysisEvent) => {
        if (e.type === 'completed') resolve(e.analysis);
        if (e.type === 'failed') reject(new Error(`${e.error.code}: ${e.error.detail}`));
      });
    });

    expect({ ...analysis, createdAt: '' }).toEqual({
      ...read<GameAnalysis>('analysis-lite.json'),
      createdAt: '',
    });
    expect(searches).toBeGreaterThan(0);
    expect(searches).toBeLessThanOrEqual(total - STOP_AFTER + 1);
  }, 300_000);
});
