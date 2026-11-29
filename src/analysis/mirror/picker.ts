/**
 * Mirror mode M3: choosing the bot's move. Pure: the engine and the random source are passed in,
 * so it is tested with a fake engine.
 *
 * 1. Search the position (MultiPV 6, a node limit; `latest` lines, see SearchOptions.latest).
 * 2. Book: when the user's book has a weighted count of at least BOOK_MIN here, draw from
 *    P(m) = (n_m + a * P_prior(m)) / (N + a), a = 2 (est.), P_prior = softmax over the engine lines.
 *    Only legal moves.
 * 3. Otherwise roll a blunder with probability h(phase, clock) x complexity factor. Complexity is the
 *    gap between line 1 and line 2: only-move positions are where people fail.
 *    - Normal: draw from softmax(-loss / T) over the lines that are not blunders, T solved here so
 *      the expected loss is the user's mean loss (errorModel.ts says why T is not fitted offline).
 *    - Blunder: a move whose loss is in the range the user really blunders in, drawn towards a loss
 *      taken from their own blunders, weighted towards human-looking moves. When the 6 lines hold
 *      none, a second short search with `searchmoves` scores the most human-looking other moves.
 *    - Plausible blunders only (owner, 2026-11-28; docs/mirror-blunder-plan.md): a blunder must
 *      look fine at a quick look (quickLook.ts: no material given to captures, no mate in one), so
 *      it is a missed tactic, never a free piece. Since such blunders are rarer, a roll that finds
 *      none is owed and made at a later move (`owed`), so the bot blunders about as often as the
 *      user does.
 *    - Never a move losing more than the user's own blunders did.
 *    - Normal moves keep material: a line other than the best giving FREE_MATERIAL more than the
 *      best line does is not played, so "lost anyway" never means a free piece.
 *    - A move taking back the bot's own last move (3.Ng1 after 2.Nf3) is rare: weight UNDO_WEIGHT.
 * 4. Return the move, where it came from, and what the post-game card needs.
 */
import { Chess, type Move, type Square } from 'chess.js';
import { winPercentFromCp } from '@/analysis/accuracy/winPercent';
import type { RawEval, SearchOptions } from '@/analysis/engine/uciEngine';
import type { UciScore } from '@/analysis/engine/uci';
import { bookChoices, type Book } from './book';
import { FREE_MATERIAL, materialDrop } from './material';
import { clockBucket, type ClockBucket } from './clock';
import type { MoveKind, PieceType } from './errorModel';
import { phaseOf, type Phase } from './phase';
import { BOOK_MIN } from './profile';
import { quickDrop } from './quickLook';

export const MULTI_PV = 6;
export const NODES = 100_000;
export const BULLET_NODES = 50_000;
/** Safety limit on one search (est.; the node limit normally ends it first). */
export const MOVETIME_MS = 1200;
/** Nodes of the second search that scores human-looking blunder candidates (est.). */
export const BLUNDER_NODES = 20_000;
/** Nodes of the search for the opponent's answer to a blunder candidate, under F3 (est.). */
export const GUARD_NODES = 50_000;
/** Other moves given a quick look before the second blunder search, at most (est.). */
export const LOOKED_AT = 16;
/** Blunders a game may owe after rolls that found no plausible one (est.). */
export const MAX_OWED = 2;
/**
 * Weight of a move that takes back the bot's own last move (est.: the owner did it in 0.7% of
 * opening moves, docs/mirror-blunder-plan.md).
 */
export const UNDO_WEIGHT = 0.1;
/** Book pseudo-count a (est.). */
export const BOOK_A = 2;
/** Search depth given with the limits: the node limit ends the search, not this. */
const DEPTH = 64;

export interface PickerEngine {
  evaluate(
    fen: string,
    depth: number,
    signal?: AbortSignal,
    options?: SearchOptions,
  ): Promise<RawEval>;
}

/** What the picker needs of the user (from the profile) or of a level (levels.ts). */
export interface BotModel {
  /** The book for this kind of game, and the whole book to fall back to. */
  book: { bucket: Book | null; all: Book } | null;
  meanLoss: number;
  blunderThreshold: number;
  blunderRate(phase: Phase, clock: ClockBucket): number;
  /** Losses of real blunders, increasing; the bot's blunders are drawn from these. */
  blunderLosses: readonly number[];
  maxLoss: number;
  /** How often each piece was the one moved in the user's blunders (counts, any scale). */
  pieces: Partial<Record<PieceType, number>>;
  /**
   * Blunder sizes and cap per phase (F2), from the prior's table where the bot has no blunders of
   * the user's own; a phase left out uses `blunderLosses` and `maxLoss`.
   */
  phaseLosses?: Partial<Record<Phase, { losses: readonly number[]; cap: number }>>;
  /**
   * Never blunder by giving material away in this phase (F3): only for a bot with no blunders of
   * the user's own (a rough mirror, a level).
   */
  noFreeMaterial?: (phase: Phase) => boolean;
}

export type MoveSourceKind = 'book' | 'engine-normal' | 'engine-blunder';

export interface Pick {
  uci: string;
  san: string;
  source: MoveSourceKind;
  /** Win% the move gives up against the engine's best; null for a book move the engine did not score. */
  loss: number | null;
  phase: Phase;
  clock: ClockBucket;
  /** Book: weighted count of this move and of all moves here. */
  book: { count: number; total: number } | null;
  /** The blunder chance used in this position. */
  blunderChance: number;
  /** Blunders owed after this move, to pass as `owed` with the next one. */
  owed: number;
}

export interface PickContext {
  fen: string;
  /** Plies played before this position. */
  ply: number;
  /** The bot's clock in seconds; null without a clock. */
  clockSeconds: number | null;
  /** The opponent's last move in UCI, to tell a recapture. */
  lastMove: string | null;
  /** The bot's own last move in UCI, to tell a move that takes it back. */
  ownLastMove?: string | null;
  model: BotModel;
  engine: PickerEngine;
  random: () => number;
  nodes?: number;
  signal?: AbortSignal;
  /** Blunders owed by earlier rolls that found no plausible one (the last Pick's `owed`). */
  owed?: number;
}

interface Scored {
  uci: string;
  /** The engine's expected line, starting with the move. */
  pv: readonly string[];
  /** The mover's win%, 0..100. */
  win: number;
  loss: number;
}

/** Win% of the side to move for an engine score (scores are from the side to move). */
export function winOf(score: UciScore): number {
  if (score.kind === 'mate') return winPercentFromCp(score.value > 0 ? 1000 : -1000);
  return winPercentFromCp(score.value);
}

function scored(result: RawEval, best: number): Scored[] {
  return result.lines
    .filter((line) => line.pv[0] !== undefined)
    .map((line) => {
      const win = winOf(line.score);
      return { uci: line.pv[0]!, pv: line.pv, win, loss: Math.max(0, best - win) };
    });
}

/** Draws an index with probability proportional to `weights` (all >= 0, at least one > 0). */
export function drawIndex(weights: readonly number[], random: () => number): number {
  const total = weights.reduce((sum, w) => sum + w, 0);
  let at = random() * total;
  for (let i = 0; i < weights.length; i++) {
    at -= weights[i]!;
    if (at < 0) return i;
  }
  return weights.length - 1;
}

function softmax(losses: readonly number[], temperature: number): number[] {
  const min = Math.min(...losses);
  const raw = losses.map((loss) => Math.exp(-(loss - min) / temperature));
  const total = raw.reduce((sum, w) => sum + w, 0);
  return raw.map((w) => w / total);
}

/**
 * The temperature whose softmax over `losses` has an expected loss of `target` (bisection on
 * log T). When even a very high T stays below the target, that high T.
 */
export function solveTemperature(losses: readonly number[], target: number): number {
  const expected = (t: number) => softmax(losses, t).reduce((sum, p, i) => sum + p * losses[i]!, 0);
  let low = Math.log(0.05);
  let high = Math.log(100);
  if (expected(Math.exp(high)) <= target) return Math.exp(high);
  if (expected(Math.exp(low)) >= target) return Math.exp(low);
  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2;
    if (expected(Math.exp(mid)) < target) low = mid;
    else high = mid;
  }
  return Math.exp((low + high) / 2);
}

/** Complexity factor of the blunder chance from the gap between lines 1 and 2 (est.: 0.75-1.5). */
export function complexityFactor(gap: number): number {
  return 0.75 + 0.75 * Math.min(1, gap / 20);
}

const KIND_WEIGHT: Record<MoveKind, number> = {
  capture: 2,
  retreat: 1,
  ignoredAttack: 1,
  other: 1,
};

/** How human a blunder candidate looks (est. weights; docs/sources/mirror.md). */
export function humanWeight(
  chess: Chess,
  move: Move,
  lastMove: string | null,
  pieces: Partial<Record<PieceType, number>>,
): number {
  let weight = 1;
  if (move.captured) weight *= KIND_WEIGHT.capture;
  if (move.san.includes('+')) weight *= 1.5;
  if (lastMove && move.captured && move.to === lastMove.slice(2, 4)) weight *= 2; // recapture
  const attacked = chess.attackers(move.from as Square, move.color === 'w' ? 'b' : 'w').length > 0;
  if (attacked) weight *= 1.5;
  const total = Object.values(pieces).reduce((sum, n) => sum + (n ?? 0), 0);
  if (total > 0) {
    // The share of the user's blunders made with this piece, smoothed over the six piece types.
    const share = ((pieces[move.piece as PieceType] ?? 0) + 1) / (total + 6);
    weight *= 0.5 + 6 * share;
  }
  return weight;
}

function sanOf(chess: Chess, uci: string): string | null {
  const move = chess
    .moves({ verbose: true })
    .find((m) => m.from + m.to + (m.promotion ?? '') === uci);
  return move?.san ?? null;
}

/** UNDO_WEIGHT for a move that goes straight back to where `own` came from, else 1. */
export function undoWeight(uci: string, own: string | null | undefined): number {
  if (!own) return 1;
  const back = uci.slice(0, 2) === own.slice(2, 4) && uci.slice(2, 4) === own.slice(0, 2);
  return back ? UNDO_WEIGHT : 1;
}

/** A loss drawn from the user's own blunders (or the threshold when they have none). */
function targetBlunderLoss(
  model: BotModel,
  losses: readonly number[],
  random: () => number,
): number {
  if (losses.length === 0) return model.blunderThreshold + 10;
  return losses[Math.floor(random() * losses.length)]!;
}

export async function pickMove(ctx: PickContext): Promise<Pick> {
  const { fen, model, random } = ctx;
  const chess = new Chess(fen);
  const legal = chess.moves({ verbose: true });
  if (legal.length === 0) throw new Error('no legal move');
  const phase = phaseOf(fen, ctx.ply);
  const clock = clockBucket(ctx.clockSeconds);
  const nodes = ctx.nodes ?? NODES;
  const owed = Math.min(MAX_OWED, ctx.owed ?? 0);

  const first = await ctx.engine.evaluate(fen, DEPTH, ctx.signal, {
    nodes,
    latest: true,
    movetimeMs: MOVETIME_MS,
  });
  const best = winOf(first.lines[0]!.score);
  const lines = scored(first, best).filter((line) =>
    legal.some((m) => m.from + m.to + (m.promotion ?? '') === line.uci),
  );
  if (lines.length === 0) throw new Error('the engine gave no legal line');
  const gap = lines.length > 1 ? lines[1]!.loss : 0;
  const make = (
    uci: string,
    source: MoveSourceKind,
    loss: number | null,
    book: Pick['book'],
    chance: number,
    owedAfter = owed,
  ): Pick => ({
    uci,
    san: sanOf(chess, uci) ?? uci,
    source,
    loss,
    phase,
    clock,
    book,
    blunderChance: chance,
    owed: owedAfter,
  });

  // 1. The user's book.
  if (model.book) {
    const fromBucket = model.book.bucket ? bookChoices(model.book.bucket, fen) : null;
    const choices =
      fromBucket && fromBucket.total >= BOOK_MIN ? fromBucket : bookChoices(model.book.all, fen);
    const legalBook = Object.entries(choices.moves).filter(([uci]) =>
      legal.some((m) => m.from + m.to + (m.promotion ?? '') === uci),
    );
    const total = legalBook.reduce((sum, [, n]) => sum + n, 0);
    if (total >= BOOK_MIN) {
      const t = solveTemperature(
        lines.map((l) => l.loss),
        Math.max(0.5, model.meanLoss),
      );
      const priorP = softmax(
        lines.map((l) => l.loss),
        t,
      );
      const candidates = new Map<string, number>();
      for (const [uci, n] of legalBook) candidates.set(uci, n);
      lines.forEach((line, i) =>
        candidates.set(line.uci, (candidates.get(line.uci) ?? 0) + BOOK_A * priorP[i]!),
      );
      const entries = [...candidates.entries()];
      const chosen =
        entries[
          drawIndex(
            entries.map(([, w]) => w / (total + BOOK_A)),
            random,
          )
        ]![0];
      const count = legalBook.find(([uci]) => uci === chosen)?.[1] ?? 0;
      const loss = lines.find((l) => l.uci === chosen)?.loss ?? null;
      if (count > 0) return make(chosen, 'book', loss, { count, total }, 0);
      return make(chosen, 'engine-normal', loss, null, 0);
    }
  }

  // 2. The engine, as the user would.
  const chance = Math.min(0.9, model.blunderRate(phase, clock) * complexityFactor(gap));
  const sizes = model.phaseLosses?.[phase] ?? { losses: model.blunderLosses, cap: model.maxLoss };
  const cap = sizes.cap;
  const guard = model.noFreeMaterial?.(phase) ?? false;
  const inRange = (l: Scored) => l.loss > model.blunderThreshold && l.loss <= cap;
  // Where giving material away is barred (F3), each candidate's own line can be too short to show
  // the reply (a searchmoves line may hold the move alone), so the opponent's best answer to it is
  // searched, and material is counted along the move and that answer.
  const keeps = async (candidates: Scored[]): Promise<Scored[]> => {
    if (!guard) return candidates;
    const kept: Scored[] = [];
    for (const l of candidates) {
      const after = new Chess(fen);
      after.move({ from: l.uci.slice(0, 2), to: l.uci.slice(2, 4), promotion: l.uci[4] });
      let line: readonly string[] = [];
      if (!after.isGameOver()) {
        const reply = await ctx.engine.evaluate(after.fen(), DEPTH, ctx.signal, {
          nodes: GUARD_NODES,
          latest: true,
          movetimeMs: MOVETIME_MS,
        });
        line = [l.uci, ...(reply.lines[0]?.pv ?? [])];
      }
      // The worse of the candidate's own line and the searched answer.
      const drop = Math.max(materialDrop(fen, l.pv), materialDrop(fen, line));
      if (drop < FREE_MATERIAL) kept.push(l);
    }
    return kept;
  };
  const rolled = random() < chance;
  if (rolled || owed > 0) {
    const target = targetBlunderLoss(model, sizes.losses, random);
    const looksFine = (uci: string) => quickDrop(fen, uci) === 0;
    let pool = await keeps(lines.filter((l) => inRange(l) && looksFine(l.uci)));
    if (pool.length === 0) {
      const seen = new Set(lines.map((l) => l.uci));
      const others = legal
        .filter((m) => !seen.has(m.from + m.to + (m.promotion ?? '')))
        .map((m) => ({
          move: m,
          weight:
            humanWeight(chess, m, ctx.lastMove, model.pieces) *
            undoWeight(m.from + m.to + (m.promotion ?? ''), ctx.ownLastMove),
        }))
        .sort((a, b) => b.weight - a.weight)
        .slice(0, LOOKED_AT)
        .filter((o) => looksFine(o.move.from + o.move.to + (o.move.promotion ?? '')))
        .slice(0, MULTI_PV);
      if (others.length > 0) {
        const second = await ctx.engine.evaluate(fen, DEPTH, ctx.signal, {
          nodes: BLUNDER_NODES,
          latest: true,
          movetimeMs: MOVETIME_MS,
          searchMoves: others.map((o) => o.move.from + o.move.to + (o.move.promotion ?? '')),
        });
        pool = await keeps(scored(second, best).filter(inRange));
      }
    }
    if (pool.length > 0) {
      const weights = pool.map((l) => {
        const move = legal.find((m) => m.from + m.to + (m.promotion ?? '') === l.uci)!;
        return (
          humanWeight(chess, move, ctx.lastMove, model.pieces) *
          undoWeight(l.uci, ctx.ownLastMove) *
          Math.exp(-Math.abs(l.loss - target) / 5)
        );
      });
      const chosen = pool[drawIndex(weights, random)]!;
      // A roll's own blunder leaves the debt as it is; a blunder made without a roll pays one off.
      return make(chosen.uci, 'engine-blunder', chosen.loss, null, chance, rolled ? owed : owed - 1);
    }
  }
  const owedAfter = rolled ? Math.min(MAX_OWED, owed + 1) : owed;

  const bestDrop = materialDrop(fen, lines[0]!.pv);
  const normal = lines.filter(
    (l, i) =>
      l.loss <= model.blunderThreshold &&
      (i === 0 || materialDrop(fen, l.pv) - bestDrop < FREE_MATERIAL),
  );
  const pool = normal.length > 0 ? normal : lines.slice(0, 1);
  const t = solveTemperature(
    pool.map((l) => l.loss),
    model.meanLoss,
  );
  const chosen =
    pool[
      drawIndex(
        softmax(
          pool.map((l) => l.loss),
          t,
        ).map((p, i) => p * undoWeight(pool[i]!.uci, ctx.ownLastMove)),
        random,
      )
    ]!;
  return make(chosen.uci, 'engine-normal', chosen.loss, null, chance, owedAfter);
}
