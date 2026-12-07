import { describe, expect, it } from 'vitest';
import { EVIDENCE } from './evidence';
import { engineFor, owner } from './evidenceEngine';
import { pickMove } from './picker';
import { quickDrop } from './quickLook';

// Plausible blunders (owner, 2026-11-28): the owner's Mirror games, a friend's game, Légal's trap
// and the owner's own hard-to-see blunders, with the lite engine's answers recorded by
// scripts/mirror-evidence-record.script.ts, so the test is quick and the same each run.

const SEEDS = 30;
// Each test picks 30 to 60 moves: well under a second alone, but a busy full run (beside the e2e
// tests) once took one past Vitest's 5 s default.
const SLOW = { timeout: 30_000 };

async function picks(position: (typeof EVIDENCE)[number], blunderRate: number) {
  const out: Array<{ uci: string; source: string }> = [];
  for (let seed = 1; seed <= SEEDS; seed++) {
    let s = seed * 7919;
    const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const pick = await pickMove({
      fen: position.fen,
      ply: position.ply,
      clockSeconds: 150,
      lastMove: position.lastMove,
      ownLastMove: position.ownLastMove,
      model: owner(blunderRate),
      engine: engineFor(position.fen),
      random,
    });
    out.push({ uci: pick.uci, source: pick.source });
  }
  return out;
}

describe('the owner’s evidence positions (plausible blunders only)', SLOW, () => {
  for (const position of EVIDENCE.filter((p) => p.expect === 'never')) {
    it(`never plays ${position.label}`, async () => {
      // A quick look sees it give material away...
      expect(quickDrop(position.fen, position.uci)).toBeGreaterThan(0);
      // ...so it is played neither as a blunder (every move a roll) nor as a normal move.
      for (const rate of [1, 0.05]) {
        const played = await picks(position, rate);
        expect(played.map((p) => p.uci)).not.toContain(position.uci);
      }
    });
  }

  for (const position of EVIDENCE.filter((p) => p.expect === 'neverAsBlunder')) {
    it(`never blunders with ${position.label}`, async () => {
      const played = await picks(position, 1);
      expect(played.filter((p) => p.source === 'engine-blunder').map((p) => p.uci)).not.toContain(
        position.uci,
      );
    });
  }

  for (const position of EVIDENCE.filter((p) => p.expect === 'blunderChoosable')) {
    it(`can still blunder with ${position.label}`, async () => {
      expect(quickDrop(position.fen, position.uci)).toBe(0);
      const played = await picks(position, 1);
      expect(played).toContainEqual({ uci: position.uci, source: 'engine-blunder' });
    });
  }

  for (const position of EVIDENCE.filter((p) => p.expect === 'normalChoosable')) {
    it(`can still play ${position.label}`, async () => {
      const played = await picks(position, 0.05);
      expect(played.map((p) => p.uci)).toContain(position.uci);
    });
  }
});
