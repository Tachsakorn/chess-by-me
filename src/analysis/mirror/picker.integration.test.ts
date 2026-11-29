import { Chess } from 'chess.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createNodeTransport } from '@/analysis/engine/testing/nodeTransport';
import { UciEngine } from '@/analysis/engine/uciEngine';
import { modelForLevel } from './levels';
import { MULTI_PV, pickMove } from './picker';
import type { PriorFile } from './prior';
import prior from './prior.json';
import { EVIDENCE } from './evidence';
import { fixture } from './testing';

// The real Stockfish 17.1 lite build: the picker's searches as the play screen runs them.
const TIMEOUT_MS = 60_000;

describe('pickMove with the real lite engine', { timeout: TIMEOUT_MS }, () => {
  let engine: UciEngine;

  beforeAll(async () => {
    engine = new UciEngine(createNodeTransport('lite'));
    await engine.start({ multiPv: MULTI_PV, hashMb: 16 });
  }, TIMEOUT_MS);

  afterAll(() => engine?.close());

  it('plays a legal move in real positions, normal and blunder alike', async () => {
    const { game } = fixture('lichess-LAGvRNey');
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const normal = modelForLevel(prior as PriorFile, 1500);
    const blundering = { ...normal, blunderRate: () => 1 };
    for (const ply of [10, 24, 40, 60]) {
      const fen = game.moves[ply]!.fenBefore;
      for (const model of [normal, blundering]) {
        const pick = await pickMove({
          fen,
          ply,
          clockSeconds: 300,
          lastMove: game.moves[ply - 1]!.uci,
          model,
          engine,
          random,
        });
        const legal = new Chess(fen).moves({ verbose: true }).map((m) => m.lan);
        expect(legal).toContain(pick.uci);
        if (pick.loss !== null) expect(pick.loss).toBeLessThanOrEqual(model.maxLoss);
      }
    }
  });

  it("never plays the owner's evidence moves, with the real engine (plausible blunders)", async () => {
    const model = { ...modelForLevel(prior as PriorFile, 1100), blunderRate: () => 1 };
    for (const position of EVIDENCE.filter((p) => p.expect === 'never')) {
      engine.newGame();
      let seed = 11;
      const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let run = 0; run < 3; run++) {
        const pick = await pickMove({
          fen: position.fen,
          ply: position.ply,
          clockSeconds: 150,
          lastMove: position.lastMove,
          ownLastMove: position.ownLastMove,
          model,
          engine,
          random,
        });
        expect(pick.uci, position.label).not.toBe(position.uci);
      }
    }
  });
});
