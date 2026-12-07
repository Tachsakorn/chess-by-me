import { describe, expect, it } from 'vitest';
import { adjustModel, MAX_STEPS, multiplier } from './adjust';
import { EVIDENCE } from './evidence';
import { engineFor, owner } from './evidenceEngine';
import { pickMove, type BotModel } from './picker';

// M6 only scales how often and how big, never what kind (docs/mirror-m6-plan.md section 3): at the
// strongest and the weakest step the evidence positions keep the verdicts they have at step 0.

const SEEDS = 30;
// Each test picks 30 to 60 moves: well under a second alone, but a busy full run (beside the e2e
// tests) once took one past Vitest's 5 s default.
const SLOW = { timeout: 30_000 };

async function picks(position: (typeof EVIDENCE)[number], model: BotModel) {
  const out: Array<{ uci: string; source: string; chance: number }> = [];
  for (let seed = 1; seed <= SEEDS; seed++) {
    let s = seed * 7919;
    const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const pick = await pickMove({
      fen: position.fen,
      ply: position.ply,
      clockSeconds: 150,
      lastMove: position.lastMove,
      ownLastMove: position.ownLastMove,
      model,
      engine: engineFor(position.fen),
      random,
    });
    out.push({ uci: pick.uci, source: pick.source, chance: pick.blunderChance });
  }
  return out;
}

describe('adjustModel', () => {
  it('changes nothing but the everyday loss and the blunder chance', () => {
    const base = { ...owner(0.07), phaseLosses: {}, noFreeMaterial: () => true };
    for (const step of [-MAX_STEPS, -1, 1, MAX_STEPS]) {
      const adjusted = adjustModel(base, step);
      const changed = (Object.keys(base) as (keyof BotModel)[]).filter(
        (key) => adjusted[key] !== base[key],
      );
      expect(changed.sort()).toEqual(['blunderRate', 'meanLoss']);
      expect(Object.keys(adjusted).sort()).toEqual(Object.keys(base).sort());
    }
  });

  it('scales the blunder chance the picker uses by exactly m(step)', SLOW, async () => {
    const position = EVIDENCE.find((p) => p.expect === 'blunderChoosable')!;
    const [at0] = await picks(position, owner(0.05));
    const [stronger] = await picks(position, adjustModel(owner(0.05), 1));
    expect(stronger!.chance).toBeCloseTo(at0!.chance * multiplier(1), 10);
  });
});

for (const step of [-MAX_STEPS, MAX_STEPS]) {
  describe(`the evidence positions at step ${step}`, SLOW, () => {
    const model = (rate: number) => adjustModel(owner(rate), step);

    for (const position of EVIDENCE.filter((p) => p.expect === 'never')) {
      it(`never plays ${position.label}`, async () => {
        for (const rate of [1, 0.05]) {
          const played = await picks(position, model(rate));
          expect(played.map((p) => p.uci)).not.toContain(position.uci);
        }
      });
    }

    for (const position of EVIDENCE.filter((p) => p.expect === 'neverAsBlunder')) {
      it(`never blunders with ${position.label}`, async () => {
        const played = await picks(position, model(1));
        const blunders = played.filter((p) => p.source === 'engine-blunder').map((p) => p.uci);
        expect(blunders).not.toContain(position.uci);
      });
    }

    for (const position of EVIDENCE.filter((p) => p.expect === 'blunderChoosable')) {
      it(`can still blunder with ${position.label}`, async () => {
        const played = await picks(position, model(1));
        expect(played).toContainEqual(
          expect.objectContaining({ uci: position.uci, source: 'engine-blunder' }),
        );
      });
    }

    for (const position of EVIDENCE.filter((p) => p.expect === 'normalChoosable')) {
      it(`can still play ${position.label}`, async () => {
        const played = await picks(position, model(0.05));
        expect(played.map((p) => p.uci)).toContain(position.uci);
      });
    }
  });
}
