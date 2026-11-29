import { describe, expect, it } from 'vitest';
import {
  agreeDraw,
  checkFlag,
  fenOf,
  newGame,
  parseTimeChoice,
  playMove,
  remaining,
  resign,
  takeBack,
  turnOf,
  type MirrorGame,
} from './game';

const START = Date.UTC(2026, 10, 27, 12, 0, 0);

function play(game: MirrorGame, moves: string[], every = 1000): MirrorGame {
  let at = START;
  let g = game;
  for (const uci of moves) {
    at += every;
    g = playMove(g, uci, at);
  }
  return g;
}

describe('time choices', () => {
  it('reads minutes + increment seconds', () => {
    expect(parseTimeChoice('3+2')).toEqual({ initial: 180, increment: 2 });
    expect(parseTimeChoice('15+10')).toEqual({ initial: 900, increment: 10 });
  });
});

describe('a Mirror game', () => {
  const game = () => newGame(parseTimeChoice('3+2'), 'white', START);

  it('starts with both clocks full and white to move', () => {
    const g = game();
    expect(turnOf(g)).toBe('white');
    expect(remaining(g, 'white', START + 60_000)).toBe(180_000);
    expect(g.result).toBeNull();
  });

  it('runs no clock before each side has made its first move, as on Lichess', () => {
    const g = play(game(), ['e2e4', 'e7e5'], 5000);
    expect(g.clocks).toEqual({ white: 180_000, black: 180_000 });
    // From the third move the mover pays the time spent, then gets the increment.
    const after = playMove(g, 'g1f3', START + 10_000 + 4000);
    expect(after.clocks.white).toBe(180_000 - 4000 + 2000);
    expect(after.moves.at(-1)).toMatchObject({ san: 'Nf3', color: 'white', spentMs: 4000 });
  });

  it('shows the clock of the side to move running down', () => {
    const g = play(game(), ['e2e4', 'e7e5']);
    expect(remaining(g, 'white', START + 2000 + 30_000)).toBe(150_000);
    expect(remaining(g, 'black', START + 2000 + 30_000)).toBe(180_000);
  });

  it('refuses an illegal move and a move after the end', () => {
    expect(() => playMove(game(), 'e2e5', START + 1)).toThrow();
    const over = resign(game(), 'white', START + 1);
    expect(() => playMove(over, 'e2e4', START + 2)).toThrow();
  });

  it('ends in checkmate', () => {
    const g = play(game(), ['f2f3', 'e7e5', 'g2g4', 'd8h4']);
    expect(g.result).toEqual({ winner: 'black', reason: 'checkmate' });
  });

  it('ends on time, or in a draw when the other side cannot mate', () => {
    const g = play(game(), ['e2e4', 'e7e5']);
    expect(checkFlag(g, START + 2000 + 179_000).result).toBeNull();
    expect(checkFlag(g, START + 2000 + 180_000).result).toEqual({
      winner: 'black',
      reason: 'timeout',
    });
    const bare = newGame(parseTimeChoice('1+0'), 'white', START, '8/8/8/4k3/8/8/8/R3K3 w - - 0 1');
    // White runs out; black has a bare king and could never mate.
    const moved = play(bare, ['a1a2', 'e5e4']);
    expect(checkFlag(moved, START + 2000 + 60_000).result).toEqual({
      winner: null,
      reason: 'timeoutDraw',
    });
  });

  it('flags before accepting a move made too late', () => {
    const g = play(game(), ['e2e4', 'e7e5']);
    const late = playMove(g, 'g1f3', START + 2000 + 200_000);
    expect(late.result).toEqual({ winner: 'black', reason: 'timeout' });
    expect(late.moves).toHaveLength(2);
  });

  it('records resignation and an agreed draw', () => {
    expect(resign(game(), 'white', START).result).toEqual({
      winner: 'black',
      reason: 'resignation',
    });
    expect(agreeDraw(game(), START).result).toEqual({ winner: null, reason: 'agreement' });
  });

  it('takes back the user move and the bot reply, with the clocks of that moment', () => {
    const g = play(game(), ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4']);
    const back = takeBack(g, START + 9000);
    // The bot had not replied yet: only the user's move goes.
    expect(back.moves.map((m) => m.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6']);
    expect(turnOf(back)).toBe('white');
    // The bot had replied: both go, and it is the user's move again.
    const user = takeBack(play(game(), ['e2e4', 'e7e5', 'g1f3', 'b8c6']), START + 9000);
    expect(user.moves.map((m) => m.san)).toEqual(['e4', 'e5']);
    expect(turnOf(user)).toBe('white');
    expect(user.clocks.white).toBe(180_000);
    expect(fenOf(user)).toBe(fenOf(play(game(), ['e2e4', 'e7e5'])));
  });

  it('has nothing to take back before the user has moved', () => {
    const black = newGame(parseTimeChoice('3+0'), 'black', START);
    const g = play(black, ['e2e4']);
    expect(takeBack(g, START + 5000)).toBe(g);
  });

  it('calls a threefold repetition a draw', () => {
    const shuffle = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
    const g = play(game(), [...shuffle, ...shuffle]);
    expect(g.result).toEqual({ winner: null, reason: 'threefold' });
  });
});
