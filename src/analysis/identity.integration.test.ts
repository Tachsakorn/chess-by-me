import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { AnalysisEvent, GameAnalysis, GameRecord } from '@/contract';
import { createAnalyzeGame } from './analyzeGame';
import { loadOpeningBook } from './classify';
import { UciEngine } from './engine';
import { createNodeTransport } from './engine/testing/nodeTransport';

// Speed round 1.4.1 (docs/analysis-speed-plan.md): every speed change of group A must leave the
// analysis exactly as it was. The three real games are analysed with the real lite engine at the
// app's depth, one after another through one analyser, as "Analyse games" does, and compared with
// their stored analysis-lite.json: every evaluation, every line, every label, both accuracies.
const FIXTURES = ['lichess-LAGvRNey', 'lichess-f6WkG3uO', 'lichess-HKl8S22m'];
const ENGINES = 8;

function read<T>(name: string, file: string): T {
  const url = new URL(`../../fixtures/${name}/${file}`, import.meta.url);
  return JSON.parse(readFileSync(fileURLToPath(url), 'utf8')) as T;
}

/** What must not change: everything but the time the analysis was made. */
function comparable(analysis: GameAnalysis) {
  return { ...analysis, createdAt: '' };
}

describe('group A speed changes leave the analysis unchanged (real lite engine, depth 18)', () => {
  it('analyses the three fixtures one after another exactly as stored', async () => {
    const analyzeGame = createAnalyzeGame({
      engines: ENGINES,
      createEngine: (variant) => new UciEngine(createNodeTransport(variant)),
      loadOpeningBook,
    });
    for (const name of FIXTURES) {
      const game = read<GameRecord>(name, 'game.json');
      const analysis = await new Promise<GameAnalysis>((resolve, reject) => {
        analyzeGame(
          game,
          { engine: 'lite', depth: 18, useCloudEval: false },
          (e: AnalysisEvent) => {
            if (e.type === 'completed') resolve(e.analysis);
            if (e.type === 'failed') reject(new Error(`${e.error.code}: ${e.error.detail}`));
          },
        );
      });
      expect(comparable(analysis), name).toEqual(
        comparable(read<GameAnalysis>(name, 'analysis-lite.json')),
      );
    }
  }, 300_000);

  it('analyses them exactly as stored as a batch: engines kept, next game searched ahead (A3)', async () => {
    const analyzeGame = createAnalyzeGame({
      engines: ENGINES,
      createEngine: (variant) => new UciEngine(createNodeTransport(variant)),
      loadOpeningBook,
    });
    const options = { engine: 'lite', depth: 18, useCloudEval: false } as const;
    const games = FIXTURES.map((name) => read<GameRecord>(name, 'game.json'));
    for (const [index, game] of games.entries()) {
      // As the queue does: the games after this one are announced before it starts.
      analyzeGame.lookAhead(games.slice(index + 1), options);
      const analysis = await new Promise<GameAnalysis>((resolve, reject) => {
        analyzeGame(game, options, (e: AnalysisEvent) => {
          if (e.type === 'completed') resolve(e.analysis);
          if (e.type === 'failed') reject(new Error(`${e.error.code}: ${e.error.detail}`));
        });
      });
      expect(comparable(analysis), FIXTURES[index]).toEqual(
        comparable(read<GameAnalysis>(FIXTURES[index]!, 'analysis-lite.json')),
      );
    }
    analyzeGame.release();
  }, 300_000);
});
