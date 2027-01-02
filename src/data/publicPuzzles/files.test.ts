import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { studyPhase } from '@/analysis/study';
import { PUBLIC_PER_TOPIC, PUBLIC_SET_VERSION } from '../publicPuzzles';

/**
 * The puzzle files as shipped (R5), made by `scripts/build-public-puzzles.mjs`. The engine check
 * is not repeated here: it takes about twenty minutes (docs/sources/study.md has its numbers).
 */
const TOPICS = ['opening', 'middlegame', 'endgame', 'tactics'] as const;
type Row = [id: string, fen: string, moves: string, rating: number];

const pathOf = (topic: string) => fileURLToPath(new URL(`./${topic}.json`, import.meta.url));
const textOf = (topic: string) => readFileSync(pathOf(topic), 'utf8');
const rowsOf = (topic: string) => (JSON.parse(textOf(topic)) as { puzzles: Row[] }).puzzles;

/** Throws when the move is not legal. */
function play(chess: Chess, uci: string): void {
  const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  if (move.lan !== uci) throw new Error(`${uci} was played as ${move.lan}`);
}

describe.each(TOPICS)('the %s file', (topic) => {
  it('is there, with its version, its topic and 1,500 puzzles', () => {
    expect(existsSync(pathOf(topic))).toBe(true);
    expect(JSON.parse(textOf(topic))).toMatchObject({
      version: PUBLIC_SET_VERSION,
      topic,
    });
    expect(rowsOf(topic)).toHaveLength(PUBLIC_PER_TOPIC);
  });

  it('goes from easy to hard, within 600 to 2399', () => {
    const ratings = rowsOf(topic).map(([, , , rating]) => rating);
    expect(ratings).toEqual([...ratings].sort((a, b) => a - b));
    expect(ratings[0]).toBeGreaterThanOrEqual(600);
    expect(ratings.at(-1)).toBeLessThanOrEqual(2399);
  });

  it('holds legal lines of 2 to 8 moves, from positions Study would put under this topic', () => {
    const expected = topic === 'opening' || topic === 'endgame' ? topic : 'middlegame';
    const bad = rowsOf(topic).filter(([, fen, line]) => {
      const moves = line.split(' ');
      if (moves.length % 2 !== 0 || moves.length < 2 || moves.length > 8) return true;
      const chess = new Chess(fen);
      play(chess, moves[0]!);
      const ply = (chess.moveNumber() - 1) * 2 + (chess.turn() === 'w' ? 1 : 2);
      const phase = studyPhase(chess.fen(), ply, 0);
      for (const uci of moves.slice(1)) play(chess, uci);
      return phase !== expected;
    });
    expect(bad).toEqual([]);
  }, 60_000);

  it('links to no game', () => {
    expect(textOf(topic)).not.toContain('http');
  });
});

it('no puzzle is in two files, or twice in one', () => {
  const ids = TOPICS.flatMap((topic) => rowsOf(topic).map(([id]) => id));
  expect(new Set(ids).size).toBe(6000);
});
