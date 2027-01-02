/**
 * A public puzzle, step by step (R5): the reader finds each stored move, and the stored reply is
 * played in between, to the end of the line. Pure and without an engine: what is right is judged by
 * `judgePublicMove`. The screen feeds in what the reader did and draws the result.
 */
import type { Color, GameMove } from '@/contract';
import type { StudyResult } from '@/data/local';
import type { PublicPuzzle } from '@/data/publicPuzzles';
import { moveIn } from '@/ui/review/tryLine';
import { judgePublicMove } from './publicPuzzles';

export interface PublicState {
  /** `right`: a right move that is not the last, on the board until the stored reply comes. */
  stage: 'find' | 'right' | 'wrong' | 'solved' | 'shown';
  /** Moves of the stored line on the board; 1 at the start (the opponent's move). */
  at: number;
  /** The wrong move, or another mate, on the board after them. */
  own: GameMove | null;
  /** The first move, and each wrong one after it: one more than the wrong moves, once solved. */
  tries: number;
  failed: boolean;
  /** The answer was shown on this visit: what was kept then stays. */
  answerSeen: boolean;
}

export type PublicAction =
  /** A move made on the board, in UCI, when the board shows `on`. */
  | { type: 'move'; uci: string; on: string }
  /** The stored reply to a right move. */
  | { type: 'reply' }
  | { type: 'try-again' }
  /** Show the answer: the stored move of the position on the board. */
  | { type: 'show' };

export function initialPublic(): PublicState {
  return { stage: 'find', at: 1, own: null, tries: 0, failed: false, answerSeen: false };
}

/** The stored line as moves, numbered as in the game; the first is the opponent's. */
export function publicLine(puzzle: PublicPuzzle): GameMove[] {
  const [, turn, , , , number] = puzzle.fen.split(' ');
  const first = 2 * Number(number) - (turn === 'b' ? 0 : 1);
  const line: GameMove[] = [];
  let fen = puzzle.fen;
  for (const uci of puzzle.moves) {
    const move = moveIn(fen, uci, first + line.length);
    if (!move) break;
    line.push(move);
    fen = move.fenAfter;
  }
  return line;
}

/** The position on the board, the move that led to it, and whose turn it is. */
export function publicBoard(
  puzzle: PublicPuzzle,
  state: PublicState,
): { fen: string; lastMove: string | null; turn: Color } {
  const move = state.own ?? publicLine(puzzle)[state.at - 1];
  const fen = move?.fenAfter ?? puzzle.fen;
  return {
    fen,
    lastMove: move?.uci ?? null,
    turn: fen.split(' ')[1] === 'b' ? 'black' : 'white',
  };
}

export function publicReducer(
  state: PublicState,
  action: PublicAction,
  puzzle: PublicPuzzle,
): PublicState {
  const { stage, at } = state;
  switch (action.type) {
    case 'move': {
      const before = publicLine(puzzle)[at - 1];
      const answer = puzzle.moves[at];
      if (stage !== 'find' || !before || !answer || action.on !== before.fenAfter) return state;
      const move = moveIn(before.fenAfter, action.uci, before.ply + 1);
      if (!move) return state;
      if (judgePublicMove(before.fenAfter, move.uci, answer) === 'wrong') {
        return { ...state, stage: 'wrong', own: move, tries: state.tries + 1, failed: true };
      }
      const tries = at === 1 ? state.tries + 1 : state.tries;
      // Another mate ends the game where it is played.
      if (move.uci !== answer) return { ...state, stage: 'solved', own: move, tries };
      const last = at === puzzle.moves.length - 1;
      return { ...state, stage: last ? 'solved' : 'right', at: at + 1, tries };
    }
    case 'reply':
      return stage === 'right' ? { ...state, stage: 'find', at: at + 1 } : state;
    case 'try-again':
      if (stage === 'wrong') return { ...state, stage: 'find', own: null };
      if (stage === 'shown') return { ...state, stage: 'find', at: at - 1 };
      return state;
    case 'show':
      // Not before the reader has tried: Skip is offered then, as in Study.
      if (state.tries === 0 || (stage !== 'find' && stage !== 'wrong')) return state;
      return { ...state, stage: 'shown', at: at + 1, own: null, answerSeen: true };
  }
}

/**
 * What to keep on the device; null while the puzzle goes on, and when nothing may replace what is
 * kept: a puzzle once solved stays solved, and after the answer was shown on this visit the result
 * stays (as `resultToSave`).
 */
export function publicResult(
  state: PublicState,
  kept?: StudyResult['result'],
): StudyResult['result'] | null {
  if (kept === 'solved') return null;
  if (state.stage === 'shown') return 'shown';
  if (state.answerSeen) return null;
  if (state.stage === 'solved') return 'solved';
  return state.stage === 'wrong' ? 'failed' : null;
}
