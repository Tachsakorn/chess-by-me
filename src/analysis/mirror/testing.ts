// Test helpers for mirror mode. Only test files import this.
import { readFileSync } from 'node:fs';
import type { GameAnalysis, GameRecord } from '@/contract';
import { gameFromPgn } from '@/data/pgn';

/** A game from PGN text, for tests; throws when the text is not a game. */
export function pgnGame(pgn: string, known: Parameters<typeof gameFromPgn>[1] = {}): GameRecord {
  const game = gameFromPgn(pgn, known);
  if (!game) throw new Error('not a game');
  return game;
}

/** One of the real-game fixtures in fixtures/ (development only). */
export function fixture(name: string): { game: GameRecord; analysis: GameAnalysis } {
  const read = (file: string) =>
    JSON.parse(
      readFileSync(new URL(`../../../fixtures/${name}/${file}`, import.meta.url), 'utf8'),
    ) as unknown;
  return {
    game: read('game.json') as GameRecord,
    analysis: read('analysis-lite.json') as GameAnalysis,
  };
}

export const FIXTURES = ['lichess-HKl8S22m', 'lichess-LAGvRNey', 'lichess-f6WkG3uO'] as const;
