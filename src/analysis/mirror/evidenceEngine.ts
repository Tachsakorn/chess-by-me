/**
 * The recorded engine of the evidence positions (picker.evidence.json, recorded by
 * scripts/mirror-evidence-record.script.ts) and a mirror like the owner's. Only tests import this.
 */
import type { RawEval, SearchOptions } from '@/analysis/engine/uciEngine';
import type { UciScore } from '@/analysis/engine/uci';
import { MULTI_PV, type BotModel, type PickerEngine } from './picker';
import recorded from './picker.evidence.json';

interface Line {
  score: UciScore;
  pv: string[];
}
const table = recorded as unknown as Record<
  string,
  { first: Line[]; scored: Record<string, Line> }
>;

/** The recorded engine: the first search as recorded, a `searchmoves` search from the table. */
export function engineFor(fen: string): PickerEngine {
  const at = table[fen];
  if (!at) throw new Error(`not recorded: ${fen}`);
  const value = (s: UciScore) => (s.kind === 'mate' ? (s.value > 0 ? 1e5 : -1e5) : s.value);
  return {
    evaluate(_fen: string, _depth: number, _signal?: AbortSignal, options: SearchOptions = {}) {
      const lines = options.searchMoves
        ? options.searchMoves
            .map((uci) => at.scored[uci])
            .filter((l): l is Line => l !== undefined)
            .sort((a, b) => value(b.score) - value(a.score))
            .slice(0, MULTI_PV)
        : at.first;
      return Promise.resolve({
        depth: 12,
        lines: lines.map((l, i) => ({ rank: i + 1, score: l.score, pv: l.pv })),
      } as RawEval);
    },
  };
}

/** About the owner's mirror: hard-to-see blunder sizes (quartiles and the 90th percentile). */
export const owner = (blunderRate: number): BotModel => ({
  book: null,
  meanLoss: 1.89,
  blunderThreshold: 15,
  blunderRate: () => blunderRate,
  blunderLosses: [18.4, 21.9, 32.8, 47.5],
  maxLoss: 60,
  pieces: {},
});
