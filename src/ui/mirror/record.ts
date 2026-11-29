/**
 * A finished Mirror game as a PGN game of the app (1.4, plan M5; owner's answer 4a: no contract
 * change). Written with `[%clk]` after every move, the way Lichess exports, and read back with the
 * app's own importer, so the review screen opens it like any pasted game.
 */
import type { GameRecord } from '@/contract';
import { gameFromPgn } from '@/data/pgn';
import type { Mode } from './choices';
import type { MirrorGame } from './game';

const pad = (n: number) => String(n).padStart(2, '0');

function clock(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
}

function result(game: MirrorGame): '1-0' | '0-1' | '1/2-1/2' | '*' {
  if (!game.result) return '*';
  if (game.result.winner === null) return '1/2-1/2';
  return game.result.winner === 'white' ? '1-0' : '0-1';
}

export function mirrorPgn(
  game: MirrorGame,
  names: { user: string; bot: string },
  mode: Mode,
): string {
  const at = new Date(game.startedAt);
  const date = `${at.getUTCFullYear()}.${pad(at.getUTCMonth() + 1)}.${pad(at.getUTCDate())}`;
  const time = `${pad(at.getUTCHours())}:${pad(at.getUTCMinutes())}:${pad(at.getUTCSeconds())}`;
  const white = game.userColor === 'white' ? names.user : names.bot;
  const black = game.userColor === 'white' ? names.bot : names.user;
  const res = result(game);
  const onClock = game.result?.reason === 'timeout' || game.result?.reason === 'timeoutDraw';
  const { initial, increment } = game.timeControl;
  const headers = [
    ['Event', `Mirror · ${mode === 'serious' ? 'Serious' : 'Practice'}`],
    ['Site', 'https://chessby.me'],
    ['Date', date],
    ['UTCDate', date],
    ['UTCTime', time],
    ['White', white],
    ['Black', black],
    ['Result', res],
    ['TimeControl', `${initial}+${increment}`],
    ['Termination', onClock ? 'Time forfeit' : 'Normal'],
  ];
  const moves = game.moves.map((move, i) => {
    const number = move.color === 'white' ? `${Math.floor(i / 2) + 1}. ` : '';
    return `${number}${move.san} {[%clk ${clock(move.clockMs)}]}`;
  });
  // Ends with a blank line, so games shared one by one and pasted end to end stay apart (PGN
  // standard; the owner's file of 2026-11-28 had two games run together).
  return `${headers.map(([k, v]) => `[${k} "${v}"]`).join('\n')}\n\n${[...moves, res].join(' ')}\n\n`;
}

/** The game to save, or null for a game not finished or with no move. */
export function mirrorRecord(
  game: MirrorGame,
  names: { user: string; bot: string },
  mode: Mode,
): GameRecord | null {
  if (!game.result || game.moves.length < 2) return null;
  return gameFromPgn(mirrorPgn(game, names, mode), {
    playedAt: new Date(game.startedAt).toISOString(),
  });
}
