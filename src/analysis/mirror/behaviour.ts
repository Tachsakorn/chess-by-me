/**
 * Mirror mode M2b: the user's habits that are not moves.
 *
 * - Time per move, by phase: the share of the clock the user spent on a move (spent / clock before
 *   it), kept as quantiles so the bot can draw a thinking time of the same shape in any time
 *   control. Null when no game has clocks.
 * - Resigning: the user's win% in the last position of their analysed games that they lost by
 *   resignation; the bot resigns below the median. Null when there is no such game.
 * - Draws: the PGN of a game does not record draw offers, so there is nothing to learn; always
 *   null (the brief: mark it absent, don't invent). The play screen uses the brief's fallback.
 */
import type { Color, GameAnalysis, GameRecord } from '@/contract';
import { winPercent } from '@/analysis/accuracy/winPercent';
import { clockBefore } from './clock';
import { phaseOf, PHASES, type Phase } from './phase';

/** The quantiles kept for the time per move. */
export const TIME_QUANTILES = [0.1, 0.25, 0.5, 0.75, 0.9] as const;
/** Fewer shares than this in a phase: no time habit for that phase. */
export const MIN_TIME_SAMPLES = 20;

export interface Behaviour {
  /** Per phase, the share of the clock spent at each of TIME_QUANTILES; null without clocks. */
  moveTime: Partial<Record<Phase, number[]>> | null;
  /** Win% below which the user usually resigns; null when unknown. */
  resignBelow: number | null;
  resignGames: number;
  draws: null;
}

/** The value at quantile `q` of an increasing list (linear between neighbours). */
export function quantile(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) return Number.NaN;
  const at = (sorted.length - 1) * q;
  const low = Math.floor(at);
  const high = Math.ceil(at);
  return sorted[low]! + (sorted[high]! - sorted[low]!) * (at - low);
}

/** The share of the clock spent on each move of `color` that has clocks, by phase. */
export function timeShares(game: GameRecord, color: Color): Partial<Record<Phase, number[]>> {
  const shares: Partial<Record<Phase, number[]>> = {};
  for (const move of game.moves) {
    if (move.color !== color || move.spentSeconds === null) continue;
    const before = clockBefore(move, game);
    if (before === null || before <= 0) continue;
    const phase = phaseOf(move.fenBefore, move.ply - 1);
    (shares[phase] ??= []).push(Math.min(1, move.spentSeconds / before));
  }
  return shares;
}

/** The user's win% at the end of a game they lost by resignation; null for any other game. */
export function resignedAt(game: GameRecord, analysis: GameAnalysis, color: Color): number | null {
  if (game.termination !== 'resignation') return null;
  const lost = color === 'white' ? game.result === '0-1' : game.result === '1-0';
  if (!lost) return null;
  const last = analysis.positions[analysis.positions.length - 1];
  if (!last) return null;
  const white = winPercent(last.score);
  return color === 'white' ? white : 100 - white;
}

export function buildBehaviour(
  games: ReadonlyArray<{ game: GameRecord; color: Color; analysis: GameAnalysis | null }>,
): Behaviour {
  const shares: Partial<Record<Phase, number[]>> = {};
  const resigned: number[] = [];
  for (const { game, color, analysis } of games) {
    for (const [phase, list] of Object.entries(timeShares(game, color)) as [Phase, number[]][]) {
      (shares[phase] ??= []).push(...list);
    }
    if (analysis) {
      const at = resignedAt(game, analysis, color);
      if (at !== null) resigned.push(at);
    }
  }
  const moveTime: Partial<Record<Phase, number[]>> = {};
  for (const phase of PHASES) {
    const list = shares[phase];
    if (!list || list.length < MIN_TIME_SAMPLES) continue;
    const sorted = [...list].sort((a, b) => a - b);
    moveTime[phase] = TIME_QUANTILES.map((q) => quantile(sorted, q));
  }
  resigned.sort((a, b) => a - b);
  return {
    moveTime: Object.keys(moveTime).length === 0 ? null : moveTime,
    resignBelow: resigned.length === 0 ? null : quantile(resigned, 0.5),
    resignGames: resigned.length,
    draws: null,
  };
}
