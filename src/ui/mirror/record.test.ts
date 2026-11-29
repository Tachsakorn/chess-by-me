import { describe, expect, it } from 'vitest';
import { checkFlag, newGame, parseTimeChoice, playMove, resign, type MirrorGame } from './game';
import { parsePgn } from '@/data/pgn';
import { mirrorPgn, mirrorRecord } from './record';

const START = Date.UTC(2026, 10, 27, 14, 5, 9);
const names = { user: 'ni5hu', bot: 'Mirror of ni5hu' };

function play(game: MirrorGame, moves: string[]): MirrorGame {
  let g = game;
  moves.forEach((uci, i) => {
    g = playMove(g, uci, START + (i + 1) * 3000);
  });
  return g;
}

describe('the PGN of a Mirror game', () => {
  const game = () => newGame(parseTimeChoice('3+2'), 'white', START);

  it('has the players, the date in UTC, the time control and every clock', () => {
    const g = resign(play(game(), ['e2e4', 'e7e5', 'g1f3']), 'black', START + 20_000);
    const pgn = mirrorPgn(g, names, 'practice');
    expect(pgn).toContain('[Event "Mirror · Practice"]');
    expect(pgn).toContain('[White "ni5hu"]');
    expect(pgn).toContain('[Black "Mirror of ni5hu"]');
    expect(pgn).toContain('[UTCDate "2026.11.27"]');
    expect(pgn).toContain('[UTCTime "14:05:09"]');
    expect(pgn).toContain('[TimeControl "180+2"]');
    expect(pgn).toContain('[Result "1-0"]');
    expect(pgn).toContain('1. e4 {[%clk 0:03:00]} e5 {[%clk 0:03:00]} 2. Nf3 {[%clk 0:02:59]} 1-0');
  });

  it('ends with a blank line, so two exports pasted end to end are two games', () => {
    const one = mirrorPgn(
      resign(play(game(), ['e2e4', 'e7e5']), 'black', START + 9000),
      names,
      'practice',
    );
    const two = mirrorPgn(
      resign(play(game(), ['d2d4', 'd7d5']), 'white', START + 9000),
      names,
      'serious',
    );
    expect(one.endsWith('1-0\n\n')).toBe(true);
    const joined = one + two;
    expect(joined).toContain('1-0\n\n[Event "Mirror · Serious"]');
    const read = parsePgn(joined);
    expect(read.ok && read.games.map((g) => g.moves[0]!.san)).toEqual(['e4', 'd4']);
  });

  it('reads back as a game of the app, its ending and clocks included', () => {
    const resigned = resign(play(game(), ['e2e4', 'e7e5', 'g1f3']), 'black', START + 20_000);
    const record = mirrorRecord(resigned, names, 'serious')!;
    expect(record.id).toMatch(/^pgn:/);
    expect(record.source).toBe('pgn');
    expect(record.playedAt).toBe('2026-11-27T14:05:09.000Z');
    expect(record.white.name).toBe('ni5hu');
    expect(record.result).toBe('1-0');
    expect(record.termination).toBe('resignation');
    expect(record.moves.map((m) => m.clockSeconds)).toEqual([180, 180, 179]);
    expect(record.timeControl).toMatchObject({ initialSeconds: 180, incrementSeconds: 2 });

    const mate = play(game(), ['f2f3', 'e7e5', 'g2g4', 'd8h4']);
    expect(mirrorRecord(mate, names, 'practice')!.termination).toBe('checkmate');

    const flagged = checkFlag(play(game(), ['e2e4', 'e7e5']), START + 6000 + 180_000);
    const onTime = mirrorRecord(flagged, names, 'practice')!;
    expect(onTime.result).toBe('0-1');
    expect(onTime.termination).toBe('timeout');
  });

  it('is nothing for a game without a move or not finished', () => {
    expect(mirrorRecord(resign(game(), 'white', START), names, 'practice')).toBeNull();
    expect(mirrorRecord(play(game(), ['e2e4']), names, 'practice')).toBeNull();
  });
});
