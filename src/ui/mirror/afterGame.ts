/**
 * What the after-game card says (1.4, plan M5; drawing 5 of docs/reports/mirror-screens.pdf):
 * where the bot played the user's own book, and the bot's biggest slip with how often the user
 * slips in such a spot. Pure; read from the moves the bot played (`PlayedMove.bot`).
 */
import type { ClockBucket } from '@/analysis/mirror/clock';
import type { Phase } from '@/analysis/mirror/phase';
import type { MirrorGame, PlayedMove } from './game';

export interface BookNote {
  /** "1. e4": the first move of the game. */
  first: string;
  /** "4. O-O": the bot's last move from the book. */
  last: string;
  san: string;
  /** How often the user played that last move there, rounded (the book's counts are weighted). */
  count: number;
  total: number;
}

export interface SlipNote {
  move: string;
  phase: Phase;
  clock: ClockBucket;
  /** The slip chance the bot used there, in whole percent. */
  percent: number;
}

function label(move: PlayedMove, index: number): string {
  return `${Math.floor(index / 2) + 1}${move.color === 'white' ? '.' : '...'} ${move.san}`;
}

function bookNote(game: MirrorGame): BookNote | null {
  let last = -1;
  for (const [i, move] of game.moves.entries()) {
    if (!move.bot) continue;
    if (move.bot.source !== 'book') break;
    last = i;
  }
  const move = game.moves[last];
  const counts = move?.bot?.book;
  if (!move || !counts) return null;
  const total = Math.round(counts.total);
  if (total < 1) return null;
  return {
    first: label(game.moves[0]!, 0),
    last: label(move, last),
    san: move.san,
    count: Math.min(total, Math.round(counts.count)),
    total,
  };
}

function slipNote(game: MirrorGame): SlipNote | null {
  let best: { move: PlayedMove; index: number } | null = null;
  for (const [index, move] of game.moves.entries()) {
    if (move.bot?.source !== 'engine-blunder') continue;
    if (!best || (move.bot.loss ?? 0) > (best.move.bot!.loss ?? 0)) best = { move, index };
  }
  if (!best) return null;
  const bot = best.move.bot!;
  return {
    move: label(best.move, best.index),
    phase: bot.phase,
    clock: bot.clock,
    percent: Math.max(1, Math.round(bot.blunderChance * 100)),
  };
}

export function afterGameNotes(game: MirrorGame): {
  book: BookNote | null;
  slip: SlipNote | null;
} {
  return { book: bookNote(game), slip: slipNote(game) };
}
