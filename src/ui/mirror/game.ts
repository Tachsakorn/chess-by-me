/**
 * A Mirror game (1.4): the moves, the two clocks and the result. Pure: every function takes the
 * time (`nowMs`) and returns a new game, so it is tested without waiting.
 *
 * Clock rules as on Lichess: no clock runs before each side has made its first move; after that
 * the mover pays the time spent, then gets the increment. Running out of time loses, unless the
 * other side has nothing left that could mate, which is a draw (FIDE 6.9).
 */
import { Chess } from 'chess.js';
import type { Color } from '@/contract';
import type { Pick as BotPick } from '@/analysis/mirror/picker';

/** What the bot knew of its own move (the after-game card reads it). */
export type BotMoveInfo = Omit<BotPick, 'uci' | 'san'>;

export interface MirrorTimeControl {
  /** Seconds on each clock at the start. */
  initial: number;
  /** Seconds added after each move. */
  increment: number;
}

/** The time chips of the setup screen (owner, 2026-11-27). */
export const TIME_CHOICES = ['1+0', '3+0', '3+2', '5+0', '10+0', '15+10'] as const;
export type TimeChoice = (typeof TIME_CHOICES)[number];

export function parseTimeChoice(choice: TimeChoice): MirrorTimeControl {
  const [minutes, increment] = choice.split('+').map(Number);
  return { initial: minutes! * 60, increment: increment! };
}

export type EndReason =
  | 'checkmate'
  | 'stalemate'
  | 'insufficient'
  | 'threefold'
  | 'fiftyMoves'
  | 'timeout'
  | 'timeoutDraw'
  | 'resignation'
  | 'agreement';

export interface MirrorResult {
  winner: Color | null;
  reason: EndReason;
}

export interface PlayedMove {
  uci: string;
  san: string;
  color: Color;
  fenAfter: string;
  /** A bot move drawn from the user's own book: marked on the move list. */
  fromBook: boolean;
  /** The bot's moves only. */
  bot: BotMoveInfo | null;
  /** Time the mover spent on it, in ms (0 before the clocks run). */
  spentMs: number;
  /** The mover's clock after the move, increment included, in ms. */
  clockMs: number;
  /** Both clocks just before the move, for a take-back. */
  clocksBefore: Record<Color, number>;
}

export interface MirrorGame {
  /** When the game started, ms since 1970 (UTC). */
  startedAt: number;
  startFen: string;
  timeControl: MirrorTimeControl;
  userColor: Color;
  moves: PlayedMove[];
  /** Each side's time left, as of `turnStart` for the side to move. */
  clocks: Record<Color, number>;
  /** When the side to move started thinking. */
  turnStart: number;
  result: MirrorResult | null;
}

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export function newGame(
  timeControl: MirrorTimeControl,
  userColor: Color,
  nowMs: number,
  startFen = START_FEN,
): MirrorGame {
  const full = timeControl.initial * 1000;
  return {
    startedAt: nowMs,
    startFen,
    timeControl,
    userColor,
    moves: [],
    clocks: { white: full, black: full },
    turnStart: nowMs,
    result: null,
  };
}

export function fenOf(game: MirrorGame): string {
  return game.moves.at(-1)?.fenAfter ?? game.startFen;
}

export function turnOf(game: MirrorGame): Color {
  return fenOf(game).split(' ')[1] === 'b' ? 'black' : 'white';
}

/** The clocks run once each side has moved once. */
function running(game: MirrorGame): boolean {
  return game.moves.length >= 2;
}

/** `color`'s time left at `nowMs`, in ms, never below 0. */
export function remaining(game: MirrorGame, color: Color, nowMs: number): number {
  const left = game.clocks[color];
  if (game.result || !running(game) || turnOf(game) !== color) return Math.max(0, left);
  return Math.max(0, left - (nowMs - game.turnStart));
}

const other = (color: Color): Color => (color === 'white' ? 'black' : 'white');

/** Whether `color` still has material that could ever mate (any pawn, rook, queen, or two minors). */
function canMate(fen: string, color: Color): boolean {
  const board = fen.split(' ')[0]!;
  const own = [...board].filter((c) => (color === 'white' ? /[PNBRQ]/.test(c) : /[pnbrq]/.test(c)));
  if (own.some((c) => /[PRQprq]/.test(c))) return true;
  return own.length >= 2;
}

/** The game with `color`'s flag fallen, if it has; otherwise the same game. */
export function checkFlag(game: MirrorGame, nowMs: number): MirrorGame {
  if (game.result) return game;
  const mover = turnOf(game);
  if (remaining(game, mover, nowMs) > 0) return game;
  const winner = other(mover);
  const result: MirrorResult = canMate(fenOf(game), winner)
    ? { winner, reason: 'timeout' }
    : { winner: null, reason: 'timeoutDraw' };
  return { ...game, clocks: { ...game.clocks, [mover]: 0 }, result };
}

function replay(game: MirrorGame, moves: readonly PlayedMove[]): Chess {
  const chess = new Chess(game.startFen);
  for (const move of moves) chess.move(move.uci);
  return chess;
}

function resultOf(chess: Chess): MirrorResult | null {
  if (chess.isCheckmate()) {
    return { winner: chess.turn() === 'w' ? 'black' : 'white', reason: 'checkmate' };
  }
  if (chess.isStalemate()) return { winner: null, reason: 'stalemate' };
  if (chess.isInsufficientMaterial()) return { winner: null, reason: 'insufficient' };
  if (chess.isThreefoldRepetition()) return { winner: null, reason: 'threefold' };
  if (chess.isDrawByFiftyMoves()) return { winner: null, reason: 'fiftyMoves' };
  return null;
}

/** Plays `uci` for the side to move at `nowMs`. Throws on an illegal move or a finished game. */
export function playMove(
  game: MirrorGame,
  uci: string,
  nowMs: number,
  bot: BotMoveInfo | null = null,
): MirrorGame {
  if (game.result) throw new Error('the game is over');
  const flagged = checkFlag(game, nowMs);
  if (flagged.result) return flagged;
  const chess = replay(game, game.moves);
  const color = turnOf(game);
  const played = chess.move({
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    promotion: uci[4] ?? undefined,
  });
  const spentMs = running(game) ? nowMs - game.turnStart : 0;
  const clockMs = running(game)
    ? game.clocks[color] - spentMs + game.timeControl.increment * 1000
    : game.clocks[color];
  const move: PlayedMove = {
    uci,
    san: played.san,
    color,
    fenAfter: chess.fen(),
    fromBook: bot?.source === 'book',
    bot,
    spentMs,
    clockMs,
    clocksBefore: { ...game.clocks },
  };
  return {
    ...game,
    moves: [...game.moves, move],
    clocks: { ...game.clocks, [color]: clockMs },
    turnStart: nowMs,
    result: resultOf(chess),
  };
}

export function resign(game: MirrorGame, color: Color, nowMs: number): MirrorGame {
  if (game.result) return game;
  const clocks = { ...game.clocks, [turnOf(game)]: remaining(game, turnOf(game), nowMs) };
  return { ...game, clocks, result: { winner: other(color), reason: 'resignation' } };
}

export function agreeDraw(game: MirrorGame, nowMs: number): MirrorGame {
  if (game.result) return game;
  const clocks = { ...game.clocks, [turnOf(game)]: remaining(game, turnOf(game), nowMs) };
  return { ...game, clocks, result: { winner: null, reason: 'agreement' } };
}

/**
 * Practice mode: back to just before the user's last move, with the clocks of that moment. The
 * same game when the user has not moved yet or the game is over.
 */
export function takeBack(game: MirrorGame, nowMs: number): MirrorGame {
  if (game.result) return game;
  const index = game.moves.findLastIndex((move) => move.color === game.userColor);
  if (index < 0) return game;
  const removed = game.moves[index]!;
  return {
    ...game,
    moves: game.moves.slice(0, index),
    clocks: { ...removed.clocksBefore },
    turnStart: nowMs,
  };
}
