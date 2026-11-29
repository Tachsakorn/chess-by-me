import { Chess } from 'chess.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createNodeTransport } from '@/analysis/engine/testing/nodeTransport';
import { UciEngine } from '@/analysis/engine/uciEngine';
import { modelFromProfile } from './levels';
import { FREE_MATERIAL, materialDrop } from './material';
import { MULTI_PV, NODES, pickMove, winOf, type BotModel } from './picker';
import type { PriorFile } from './prior';
import priorJson from './prior.json';
import { buildProfile } from './profile';

/**
 * The owner's test (2026-11-27): Hikaru's mirror (Chess.com blitz 3460, no analysed game) gave a
 * knight away on move 5 (1.c4 Nf6 2.Nc3 g6 3.h3 Bg7 4.d4 O-O 5.Ne4?? Nxe4). With the real lite
 * engine: in its first 10 moves the bot never gives material away, even when every search rolls a
 * blunder. Each bot move is checked by a fresh search of the opponent's best line.
 */
const TIMEOUT_MS = 240_000;
const prior = priorJson as PriorFile;
const HIKARU_LINE = ['c2c4', 'g8f6', 'b1c3', 'g7g6', 'h2h3', 'f8g7', 'd2d4', 'e8g8'];

function hikaruModel(): BotModel {
  const profile = buildProfile({
    owner: 'chesscom:hikaru',
    username: 'hikaru',
    games: [],
    analyses: new Map(),
    prior,
    previous: null,
    nowMs: Date.parse('2026-11-27T00:00:00Z'),
  });
  const strong = {
    ...profile,
    currentRating: 3460,
    confidence: { ...profile.confidence, mostCommonBucket: 'blitz' as const },
  };
  return modelFromProfile(strong, prior, 'blitz');
}

describe(
  'a 3460 Chess.com mirror with no analysed game, real engine',
  { timeout: TIMEOUT_MS },
  () => {
    let engine: UciEngine;
    beforeAll(async () => {
      engine = new UciEngine(createNodeTransport('lite'));
      await engine.start({ multiPv: MULTI_PV, hashMb: 16 });
    }, TIMEOUT_MS);
    afterAll(() => engine?.close());

    const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

    /**
     * Whether the bot's move gives material away, checked afresh: two pawns or more down along the
     * opponent's best line after it, and a real loss by the engine's own score (over the blunder
     * threshold). A piece left en prise that the engine wins back later is not given away.
     */
    async function givesAway(fenBefore: string, uci: string): Promise<string | null> {
      const chess = new Chess(fenBefore);
      chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      if (chess.isGameOver()) return null;
      const root = await engine.evaluate(fenBefore, 64, undefined, { nodes: NODES, latest: true });
      const reply = await engine.evaluate(chess.fen(), 64, undefined, {
        nodes: NODES,
        latest: true,
      });
      const drop = materialDrop(fenBefore, [uci, ...(reply.lines[0]?.pv ?? [])]);
      const loss = winOf(root.lines[0]!.score) - (100 - winOf(reply.lines[0]!.score));
      return drop >= FREE_MATERIAL && loss > prior.blunderThreshold
        ? `${drop} down, ${loss.toFixed(1)} win% lost`
        : null;
    }

    it('does not play 5.Ne4 in the owner’s position, even rolling a blunder every time', async () => {
      const chess = new Chess();
      for (const uci of HIKARU_LINE) chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4) });
      const always = { ...hikaruModel(), blunderRate: () => 1 };
      for (let seed = 1; seed <= 12; seed++) {
        engine.newGame();
        const pick = await pickMove({
          fen: chess.fen(),
          ply: HIKARU_LINE.length,
          clockSeconds: 170,
          lastMove: 'e8g8',
          model: always,
          engine,
          random: seeded(seed * 7919),
        });
        expect(pick.uci).not.toBe('c3e4');
        expect(await givesAway(chess.fen(), pick.uci)).toBeNull();
      }
    });

    for (const [name, force] of [
      ['as it plays', false],
      ['rolling a blunder on every move', true],
    ] as const) {
      it(`gives nothing away in its first 10 moves, ${name}`, async () => {
        const found = hikaruModel();
        const model = force ? { ...found, blunderRate: () => 1 } : found;
        for (const seed of [11, 23, 37]) {
          engine.newGame();
          const random = seeded(seed);
          const chess = new Chess();
          let last: string | null = null;
          for (let botMoves = 0; botMoves < 10 && !chess.isGameOver();) {
            const fen = chess.fen();
            let uci: string;
            if (chess.turn() === 'w') {
              const pick = await pickMove({
                fen,
                ply: chess.history().length,
                clockSeconds: 170,
                lastMove: last,
                model,
                engine,
                random,
              });
              expect(
                await givesAway(fen, pick.uci),
                `${chess.pgn()} then ${pick.san} (${pick.source}, loss ${pick.loss})`,
              ).toBeNull();
              uci = pick.uci;
              botMoves++;
            } else {
              const best = await engine.evaluate(fen, 64, undefined, {
                nodes: 50_000,
                latest: true,
              });
              uci = best.lines[0]!.pv[0]!;
            }
            chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
            last = uci;
          }
        }
      });
    }
  },
);
