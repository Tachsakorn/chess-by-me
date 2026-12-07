/**
 * A Study puzzle, step by step (R2, spec 3.2): find a better move from the position before the
 * reader's mistake, then prove it by playing on against the engine's best replies. Pure: the
 * screen feeds in what the reader did and what the engine found, and draws the result. What a move
 * is worth is worked out by src/analysis (`judgeAttempt`, `playOnVerdict`).
 */
import type {
  Color,
  GameMove,
  GameRecord,
  MoveCategory,
  MoveReview,
  PositionEval,
} from '@/contract';
import type { PlayOn, Verdict } from '@/analysis';
import { SLIPS } from '@/analysis/study';
import type { StudyResult } from '@/data/local';
import { positionAt } from '@/ui/model/games';
import type { BoardArrow } from '@/ui/review/arrows';
import { moveIn, type TryLine } from '@/ui/review/tryLine';

export type Stage =
  /** The position: find a better move. */
  | 'find'
  /** The engine is checking the reader's move. */
  | 'checking'
  /** Playable, but not the move to find. */
  | 'good'
  /** A mistake again. */
  | 'wrong'
  /** Correct, but a clearly better move exists: play on, or look again. */
  | 'better-exists'
  /** Correct: playing on against the engine's best replies. */
  | 'playing'
  | 'proved'
  | 'slipped'
  /** After a slip, the answer for the move that slipped: the position before it, and the move. */
  | 'slip-shown'
  /** The answer was shown. */
  | 'shown';

export interface PuzzleState {
  stage: Stage;
  /** Moves tried from the puzzle position. */
  tries: number;
  /** The moves on the board after the puzzle position: the reader's and the engine's replies. */
  line: TryLine | null;
  /** How many moves of the line had their verdict when it was last given (play on). */
  judged: number;
  /** After a slip, the engine's move in the position before the move that slipped. */
  answer?: GameMove;
  /**
   * An answer was shown on this visit to the puzzle (Show answer, or after a slip): what was kept
   * then stays (owner, 2026-12-07), however the reader plays it out afterwards.
   */
  answerSeen?: boolean;
}

export type PuzzleAction =
  /** A move made on the board, in UCI, when the board shows `on`. */
  | { type: 'move'; uci: string; on: string }
  /**
   * The verdict on the first move; `mate` when it gave checkmate; `ended` when it ended the game
   * by the rules (a draw), with the verdict on that result (`playOnEnded`).
   */
  | { type: 'judged'; verdict: Verdict; mate?: boolean; ended?: 'proved' | 'slipped' }
  /** The engine's reply while playing on, only on the position it was found for. */
  | { type: 'reply'; uci: string; on: string }
  /** The verdict after one of the reader's moves while playing on. */
  | { type: 'play-on'; result: PlayOn }
  /** The engine's reply ended the game by the rules: the verdict on the result (`playOnEnded`). */
  | { type: 'ended'; result: 'proved' | 'slipped' }
  /** Play on from a right move when a better one exists: the proof starts from the reader's move. */
  | { type: 'prove' }
  | { type: 'try-again' }
  /** Show the answer: the engine's best move from the puzzle position. */
  | { type: 'show'; uci: string }
  /** After a slip, show the answer for the move that slipped: line index `at`, the engine's `uci`. */
  | { type: 'show-slip'; at: number; uci: string };

export function initialPuzzle(): PuzzleState {
  return { stage: 'find', tries: 0, line: null, judged: 0 };
}

/** The position on the board, the move that led to it, and whose turn it is. */
export function puzzleBoard(
  game: GameRecord,
  from: number,
  state: PuzzleState,
): { fen: string; lastMove: string | null; turn: Color } {
  const move = state.line?.moves[state.line.at - 1];
  const { fen, lastMove } = move
    ? { fen: move.fenAfter, lastMove: move.uci }
    : positionAt(game, from);
  return { fen, lastMove, turn: fen.split(' ')[1] === 'b' ? 'black' : 'white' };
}

/**
 * The answer to the puzzle (Show answer, and the piece Hint picks up): the engine's first move from
 * the puzzle position in the saved analysis; when that position has no line, the best move kept
 * with the game move's review (`MoveReview.best`, the move Study's selection compares). Null when
 * neither is known: there is no answer to show.
 */
/**
 * How long each of the reader's moves is held on the board with its badge before the engine
 * replies (owner, 2026-12-07: the reply came at once, and the badge was gone before it was seen).
 * A Brilliant move is held until the review's name strip has shown and faded (BoardBadge, 1250 ms).
 * The same with reduced motion: only the board's slide is left out there.
 */
export function replyHoldMs(category: MoveCategory | null): number {
  return category === 'brilliant' ? 1500 : 1000;
}

export function answerMove(
  before: PositionEval | undefined,
  gameReview: MoveReview | null | undefined,
): string | null {
  return before?.lines[0]?.uci[0] ?? gameReview?.best?.uci ?? null;
}

/** The reader's turn while playing on: the last move on the board is the engine's. */
const readerToMove = (line: TryLine | null) => line !== null && line.moves.length % 2 === 0;

/** The reader's moves after the first one (the moves that prove it). */
export function playOnMoves(state: PuzzleState): number {
  return state.line ? Math.floor((state.line.moves.length - 1) / 2) : 0;
}

function withMove(line: TryLine, uci: string, from: number): TryLine | null {
  const last = line.moves[line.moves.length - 1]!;
  const move = moveIn(last.fenAfter, uci, from + line.moves.length + 1);
  return move ? { from, moves: [...line.moves, move], at: line.moves.length + 1 } : null;
}

export function puzzleReducer(
  state: PuzzleState,
  action: PuzzleAction,
  game: GameRecord,
  from: number,
): PuzzleState {
  const fen = puzzleBoard(game, from, state).fen;
  switch (action.type) {
    case 'move': {
      if (action.on !== fen) return state;
      if (state.stage === 'find') {
        const move = moveIn(fen, action.uci, from + 1);
        if (!move) return state;
        return {
          stage: 'checking',
          tries: state.tries + 1,
          line: { from, moves: [move], at: 1 },
          judged: 0,
          ...(state.answerSeen ? { answerSeen: true } : {}),
        };
      }
      if (state.stage === 'playing' && readerToMove(state.line)) {
        const line = withMove(state.line!, action.uci, from);
        return line ? { ...state, stage: 'playing', line } : state;
      }
      return state;
    }
    case 'judged': {
      if (state.stage !== 'checking') return state;
      const stage: Stage =
        action.verdict === 'correct' || action.verdict === 'correct-better-exists'
          ? action.mate
            ? 'proved'
            : action.ended
              ? action.ended
              : action.verdict === 'correct'
                ? 'playing'
                : 'better-exists'
          : action.verdict;
      return { ...state, stage, judged: 1 };
    }
    case 'reply': {
      const { line } = state;
      if (state.stage !== 'playing') return state;
      // Only after the reader's move, once its verdict is in, and on that very position.
      if (!line || readerToMove(line) || state.judged !== line.moves.length) return state;
      if (action.on !== fen) return state;
      const next = withMove(line, action.uci, from);
      return next ? { ...state, line: next } : state;
    }
    case 'play-on': {
      const { line } = state;
      if (state.stage !== 'playing' || !line || readerToMove(line)) return state;
      if (state.judged >= line.moves.length) return state;
      const judged = line.moves.length;
      if (action.result === 'continue') return { ...state, judged };
      return { ...state, stage: action.result, judged };
    }
    case 'ended': {
      // After the engine's reply, the reader's turn, on a board where the game is over.
      const { line } = state;
      if (state.stage !== 'playing' || !line || !readerToMove(line)) return state;
      if (state.judged >= line.moves.length) return state;
      return { ...state, stage: action.result, judged: line.moves.length };
    }
    case 'prove':
      return state.stage === 'better-exists' ? { ...state, stage: 'playing' } : state;
    case 'try-again': {
      if (state.stage === 'find' || state.stage === 'checking' || state.stage === 'playing') {
        return state;
      }
      return {
        stage: 'find',
        tries: state.tries,
        line: null,
        judged: 0,
        ...(state.answerSeen ? { answerSeen: true } : {}),
      };
    }
    case 'show': {
      // Not before the reader has tried (owner, 2026-12-07: Skip is offered then); not while
      // playing or once proved; after a slip the answer is the slip's (show-slip), so the puzzle
      // stays failed.
      if (
        state.tries === 0 ||
        state.stage === 'checking' ||
        state.stage === 'playing' ||
        state.stage === 'proved' ||
        state.stage === 'slipped' ||
        state.stage === 'slip-shown'
      ) {
        return state;
      }
      const start = positionAt(game, from).fen;
      const move = moveIn(start, action.uci, from + 1);
      if (!move) return state;
      return {
        ...state,
        stage: 'shown',
        line: { from, moves: [move], at: 1 },
        judged: 1,
        answerSeen: true,
      };
    }
    case 'show-slip': {
      const { line } = state;
      if (state.stage !== 'slipped' || !line) return state;
      // A play-on move of the reader's: an even index after the first move.
      const { at } = action;
      if (at < 2 || at % 2 !== 0 || at >= line.moves.length) return state;
      const answer = moveIn(line.moves[at - 1]!.fenAfter, action.uci, from + at + 1);
      if (!answer) return state;
      return { ...state, stage: 'slip-shown', line: { ...line, at }, answer, answerSeen: true };
    }
  }
}

/**
 * What to keep on the device once a puzzle ends; null while it goes on, and null when nothing may
 * replace what is kept (owner, 2026-12-07): a puzzle once solved (`kept`, on this visit or an
 * earlier one) stays solved, and after an answer was shown on this visit, what was kept then stays
 * (Show answer keeps "shown" even if the reader then plays it out).
 */
export function resultToSave(
  state: PuzzleState,
  kept?: StudyResult['result'],
): StudyResult['result'] | null {
  if (kept === 'solved') return null;
  if (state.answerSeen && state.stage !== 'shown' && state.stage !== 'slip-shown') return null;
  switch (state.stage) {
    case 'proved':
      return 'solved';
    case 'wrong':
    case 'slipped':
    case 'slip-shown':
      return 'failed';
    case 'shown':
      return 'shown';
    default:
      return null;
  }
}

/**
 * The engine's reply while playing on: the first move of the live evaluation of the line's last
 * move (the try evaluator's), played only on the position it was found for. Never the saved game
 * analysis: once the reader has left the game's moves, those are evaluations of other positions.
 */
export function playOnReply(
  line: TryLine,
  evals: readonly (PositionEval | undefined)[],
): { uci: string; on: string } | null {
  const move = line.moves[line.at - 1];
  const uci = evals[line.at - 1]?.lines[0]?.uci[0];
  return move && uci ? { uci, on: move.fenAfter } : null;
}

/**
 * The reader's play-on move that let the advantage slip, as an index of the line: the first one
 * labelled Inaccuracy or worse; when none is (the lead just ran out), the reader's last move. Null
 * when the reader has made no play-on move.
 */
export function slippedAt(
  line: TryLine,
  reviews: readonly (MoveReview | null | undefined)[],
): number | null {
  let last: number | null = null;
  for (let i = 2; i < line.moves.length; i += 2) {
    const category = reviews[i]?.category;
    if (category && SLIPS.has(category)) return i;
    last = i;
  }
  return last;
}

/**
 * The arrows on the board. On a wrong move (the first move, or the play-on move that slipped): the
 * opponent's reply that punishes it, the engine's best move after it (its live evaluation). After a
 * slip, Show answer: the engine's move in the position before the move that slipped.
 */
export function puzzleArrows(
  state: PuzzleState,
  evals: readonly (PositionEval | undefined)[],
  reviews: readonly (MoveReview | null | undefined)[],
): BoardArrow[] {
  const { line } = state;
  if (!line) return [];
  if (state.stage === 'slip-shown') {
    return state.answer ? [{ uci: state.answer.uci, kind: 'hint' }] : [];
  }
  const punished =
    state.stage === 'wrong' ? 0 : state.stage === 'slipped' ? slippedAt(line, reviews) : null;
  // Only on the position after that move, where the reply is played.
  if (punished === null || punished !== line.at - 1) return [];
  const reply = evals[punished]?.lines[0]?.uci[0];
  return reply ? [{ uci: reply, kind: 'threat' }] : [];
}

/**
 * After a slip, the answer for the move that slipped: its line index and the engine's move in the
 * position before it (the live evaluation of the move before, the engine's reply). Null until known.
 */
export function slipAnswer(
  line: TryLine,
  reviews: readonly (MoveReview | null | undefined)[],
  evals: readonly (PositionEval | undefined)[],
): { at: number; uci: string } | null {
  const at = slippedAt(line, reviews);
  const uci = at !== null ? evals[at - 1]?.lines[0]?.uci[0] : undefined;
  return at !== null && uci ? { at, uci } : null;
}
