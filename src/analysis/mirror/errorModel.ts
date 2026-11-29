/**
 * Mirror mode M2b: how the user goes wrong, from their analysed games only.
 *
 * - Loss of a move = the mover's win% before it (the engine's best) minus after it, Lichess's win%
 *   from centipawns (`winPercent`, docs/sources/accuracy-rating.md); never below 0.
 * - Blunder = a loss above BLUNDER_THRESHOLD win% (est., 15). The brief says start 20-30, but the
 *   app's own blunders in the real fixture games lose 14-21 win%, so 20-30 catches almost none;
 *   Lichess's blunder line is 0.3 "winning chances" = 15 win% (docs/sources/mirror.md).
 * - Normal play: the mean loss of the non-blunder moves. The brief asks for a softmax temperature T
 *   fitted so the mean loss matches; the stored analyses keep only 2 lines per position, so T can't
 *   be fitted offline against the 6 choices the bot will see. The profile keeps the target mean and
 *   the picker solves T in each position (picker.ts, docs/sources/mirror.md).
 * - Blunder rate per phase x clock bucket with shrinkage towards a prior:
 *   rate = (blunders + m * prior) / (moves + m), m = 100 (est.).
 * - What the blunders looked like: their losses (for the range the bot may blunder in), the piece
 *   moved, and the kind of move (capture, retreat, leaving an attacked piece, other).
 * - Plausible blunders (owner, 2026-11-28): each blunder is also tagged visible (a quick look,
 *   quickLook.ts, already sees it give material away) or hard to see. The bot only plays hard-to-see
 *   blunders, so their losses are kept apart.
 */
import { Chess, type Square } from 'chess.js';
import type { Color, GameAnalysis, GameRecord } from '@/contract';
import { winPercent } from '@/analysis/accuracy/winPercent';
import { clockBefore, clockBucket, CLOCK_BUCKETS, type ClockBucket } from './clock';
import { phaseOf, PHASES, type Phase } from './phase';
import { quickDrop } from './quickLook';

export const BLUNDER_THRESHOLD = 15;
export const SHRINK_M = 100;

export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type MoveKind = 'capture' | 'retreat' | 'ignoredAttack' | 'other';

export const PIECE_TYPES: readonly PieceType[] = ['p', 'n', 'b', 'r', 'q', 'k'];
export const MOVE_KINDS: readonly MoveKind[] = ['capture', 'retreat', 'ignoredAttack', 'other'];

export interface MoveSample {
  ply: number;
  /** Win% the mover gave up, 0..100. */
  loss: number;
  phase: Phase;
  clock: ClockBucket;
  piece: PieceType;
  kind: MoveKind;
  /**
   * A blunder (loss above BLUNDER_THRESHOLD) that a quick look already sees giving material away;
   * always false for the other moves, which are not looked at.
   */
  visible: boolean;
}

export interface Cell {
  blunders: number;
  moves: number;
  rate: number;
}

export interface ErrorModel {
  blunderThreshold: number;
  /** Mean loss of the non-blunder moves, win%; the picker's target for normal moves. */
  meanLoss: number;
  rates: Record<Phase, Record<ClockBucket, Cell>>;
  /** Losses of the real blunders, increasing. */
  blunderLosses: number[];
  /** Losses of the blunders a quick look does not see, increasing: the bot's blunder sizes. */
  hardLosses: number[];
  /** How many blunders a quick look sees. */
  visibleBlunders: number;
  /** The largest loss the user ever had: the bot never loses more ("no free queen" cap). */
  maxLoss: number;
  kinds: Record<MoveKind, number>;
  pieces: Record<PieceType, number>;
  moves: number;
}

/** The prior blunder rate of a cell, from the user's rating bucket (prior.ts). */
export type Prior = (phase: Phase, clock: ClockBucket) => number;

/** Win% of `color` in a position of the analysis (scores are from White's side). */
function winFor(analysis: GameAnalysis, ply: number, color: Color): number | null {
  const position = analysis.positions[ply];
  if (!position) return null;
  const white = winPercent(position.score);
  return color === 'white' ? white : 100 - white;
}

const VALUE: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

/**
 * True when a knight, bishop, rook or queen of `color`, other than the one on `except`, is attacked
 * and either undefended or attacked by a cheaper piece.
 */
function attackedPieceElsewhere(chess: Chess, color: 'w' | 'b', except: Square): boolean {
  const enemy = color === 'w' ? 'b' : 'w';
  for (const row of chess.board()) {
    for (const piece of row) {
      if (!piece || piece.color !== color || piece.square === except) continue;
      if (piece.type === 'p' || piece.type === 'k') continue;
      const attackers = chess.attackers(piece.square, enemy);
      if (attackers.length === 0) continue;
      const defended = chess.attackers(piece.square, color).length > 0;
      const cheaper = attackers.some((square) => {
        const attacker = chess.get(square);
        return attacker !== undefined && VALUE[attacker.type] < VALUE[piece.type];
      });
      if (!defended || cheaper) return true;
    }
  }
  return false;
}

/** The piece moved and the kind of a move, for the blunder profile and the bot's blunders. */
export function moveKind(fenBefore: string, uci: string): { piece: PieceType; kind: MoveKind } {
  const chess = new Chess(fenBefore);
  const from = uci.slice(0, 2) as Square;
  const to = uci.slice(2, 4) as Square;
  const piece = chess.get(from);
  const type: PieceType = piece?.type ?? 'p';
  const color = piece?.color ?? 'w';
  if (chess.get(to)) return { piece: type, kind: 'capture' };
  if (type === 'p' && from[0] !== to[0]) return { piece: type, kind: 'capture' }; // en passant
  const forward = color === 'w' ? Number(to[1]) - Number(from[1]) : Number(from[1]) - Number(to[1]);
  if (type !== 'p' && forward < 0) return { piece: type, kind: 'retreat' };
  if (attackedPieceElsewhere(chess, color, from)) return { piece: type, kind: 'ignoredAttack' };
  return { piece: type, kind: 'other' };
}

/** One sample per move of `color` in an analysed game. */
export function moveSamples(game: GameRecord, analysis: GameAnalysis, color: Color): MoveSample[] {
  const samples: MoveSample[] = [];
  for (const move of game.moves) {
    if (move.color !== color) continue;
    const before = winFor(analysis, move.ply - 1, color);
    const after = winFor(analysis, move.ply, color);
    if (before === null || after === null) continue;
    const loss = Math.max(0, before - after);
    samples.push({
      ply: move.ply,
      loss,
      phase: phaseOf(move.fenBefore, move.ply - 1),
      clock: clockBucket(clockBefore(move, game)),
      ...moveKind(move.fenBefore, move.uci),
      visible: loss > BLUNDER_THRESHOLD && quickDrop(move.fenBefore, move.uci) > 0,
    });
  }
  return samples;
}

function zeroes<K extends string>(keys: readonly K[]): Record<K, number> {
  return Object.fromEntries(keys.map((key) => [key, 0])) as Record<K, number>;
}

/** The error model from all the samples; null when there are none. */
export function buildErrorModel(
  samples: readonly MoveSample[],
  prior: Prior,
  threshold = BLUNDER_THRESHOLD,
  m = SHRINK_M,
): ErrorModel | null {
  if (samples.length === 0) return null;
  const rates = {} as Record<Phase, Record<ClockBucket, Cell>>;
  for (const phase of PHASES) {
    rates[phase] = {} as Record<ClockBucket, Cell>;
    for (const clock of CLOCK_BUCKETS) rates[phase][clock] = { blunders: 0, moves: 0, rate: 0 };
  }
  const kinds = zeroes(MOVE_KINDS);
  const pieces = zeroes(PIECE_TYPES);
  const blunderLosses: number[] = [];
  const hardLosses: number[] = [];
  let visibleBlunders = 0;
  let normalTotal = 0;
  let normalCount = 0;
  let maxLoss = 0;
  for (const sample of samples) {
    const cell = rates[sample.phase][sample.clock];
    cell.moves += 1;
    maxLoss = Math.max(maxLoss, sample.loss);
    if (sample.loss > threshold) {
      cell.blunders += 1;
      blunderLosses.push(sample.loss);
      if (sample.visible) visibleBlunders += 1;
      else hardLosses.push(sample.loss);
      kinds[sample.kind] += 1;
      pieces[sample.piece] += 1;
    } else {
      normalTotal += sample.loss;
      normalCount += 1;
    }
  }
  for (const phase of PHASES) {
    for (const clock of CLOCK_BUCKETS) {
      const cell = rates[phase][clock];
      cell.rate = (cell.blunders + m * prior(phase, clock)) / (cell.moves + m);
    }
  }
  return {
    blunderThreshold: threshold,
    meanLoss: normalCount === 0 ? 0 : normalTotal / normalCount,
    rates,
    blunderLosses: blunderLosses.sort((a, b) => a - b),
    hardLosses: hardLosses.sort((a, b) => a - b),
    visibleBlunders,
    maxLoss,
    kinds,
    pieces,
    moves: samples.length,
  };
}
