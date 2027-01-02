import { describe, expect, it } from 'vitest';
import type { PublicPuzzle } from '@/data/publicPuzzles';
import {
  initialPublic,
  publicBoard,
  publicLine,
  publicReducer,
  publicResult,
  type PublicAction,
  type PublicState,
} from './publicPuzzleFlow';

/** Two moves by Black: 53... Ke6 (after 53. Kf4), then 54... Kxe5. From the shipped files. */
const TWO: PublicPuzzle = {
  id: 'two',
  topic: 'endgame',
  fen: '8/5k2/p7/Pp1pPp1p/1Pp4P/2P1PK2/8/8 w - - 2 53',
  moves: ['f3f4', 'f7e6', 'f4g3', 'e6e5'],
  rating: 1199,
};
/** White mates in one, with two rooks that can both give it: Ra8 (stored) or Rb8. */
const MATE: PublicPuzzle = {
  id: 'mate',
  topic: 'endgame',
  fen: '6k1/5ppp/8/2p5/8/7p/RR6/6K1 b - - 0 30',
  moves: ['h3h2', 'g1h1', 'c5c4', 'a2a8'],
  rating: 900,
};

const fenOf = (puzzle: PublicPuzzle, state: PublicState) => publicBoard(puzzle, state).fen;
/** Plays the actions in turn; a move given as text is made on the position then on the board. */
function run(puzzle: PublicPuzzle, ...steps: (string | PublicAction)[]): PublicState {
  return steps.reduce<PublicState>(
    (state, step) =>
      publicReducer(
        state,
        typeof step === 'string' ? { type: 'move', uci: step, on: fenOf(puzzle, state) } : step,
        puzzle,
      ),
    initialPublic(),
  );
}
const REPLY = { type: 'reply' } as const;
const AGAIN = { type: 'try-again' } as const;
const SHOW = { type: 'show' } as const;

describe('publicLine', () => {
  it('is the stored line as moves, numbered as in the game', () => {
    const line = publicLine(TWO);
    expect(line.map((move) => move.san)).toEqual(['Kf4', 'Ke6', 'Kg3', 'Kxe5']);
    expect(line.map((move) => move.moveNumber)).toEqual([53, 53, 54, 54]);
    expect(line.map((move) => move.color)).toEqual(['white', 'black', 'white', 'black']);
  });
});

describe('publicReducer', () => {
  it("starts after the opponent's move, for the reader to play", () => {
    const state = initialPublic();
    expect(state).toEqual({
      stage: 'find',
      at: 1,
      own: null,
      tries: 0,
      failed: false,
      answerSeen: false,
    });
    expect(publicBoard(TWO, state)).toEqual({
      fen: publicLine(TWO)[0]!.fenAfter,
      lastMove: 'f3f4',
      turn: 'black',
    });
  });

  it('a right move that is not the last waits for the reply, then asks for the next', () => {
    const right = run(TWO, 'f7e6');
    expect(right).toMatchObject({ stage: 'right', at: 2, own: null, tries: 1, failed: false });
    expect(publicBoard(TWO, right).lastMove).toBe('f7e6');
    const next = run(TWO, 'f7e6', REPLY);
    expect(next).toMatchObject({ stage: 'find', at: 3 });
    expect(publicBoard(TWO, next)).toMatchObject({ lastMove: 'f4g3', turn: 'black' });
  });

  it('no move is taken while the reply is on its way', () => {
    const right = run(TWO, 'f7e6');
    expect(publicReducer(right, { type: 'move', uci: 'f3f4', on: fenOf(TWO, right) }, TWO)).toBe(
      right,
    );
  });

  it('the last right move solves it', () => {
    expect(run(TWO, 'f7e6', REPLY, 'e6e5')).toMatchObject({
      stage: 'solved',
      at: 4,
      own: null,
      tries: 1,
      failed: false,
    });
  });

  it('another mate at the end solves it too, and stays on the board', () => {
    const start = run(MATE, 'g1h1', REPLY);
    const solved = run(MATE, 'g1h1', REPLY, 'b2b8');
    expect(start.stage).toBe('find');
    expect(solved.stage).toBe('solved');
    expect(solved.own?.san).toBe('Rb8#');
    expect(publicBoard(MATE, solved)).toEqual({
      fen: solved.own!.fenAfter,
      lastMove: 'b2b8',
      turn: 'black',
    });
  });

  it('a wrong move shows on the board; Try again goes back to where it was played', () => {
    const wrong = run(TWO, 'f7e6', REPLY, 'e6e7');
    expect(wrong).toMatchObject({ stage: 'wrong', at: 3, failed: true });
    expect(publicBoard(TWO, wrong).lastMove).toBe('e6e7');
    const again = publicReducer(wrong, AGAIN, TWO);
    expect(again).toMatchObject({ stage: 'find', at: 3, own: null, failed: true });
    expect(publicBoard(TWO, again)).toEqual(publicBoard(TWO, run(TWO, 'f7e6', REPLY)));
  });

  it('ignores a move made for another position, and one that is not legal', () => {
    const start = initialPublic();
    expect(publicReducer(start, { type: 'move', uci: 'f7e6', on: TWO.fen }, TWO)).toBe(start);
    expect(publicReducer(start, { type: 'move', uci: 'f7f1', on: fenOf(TWO, start) }, TWO)).toBe(
      start,
    );
  });

  it('counts a try for the first move and for each wrong one after it', () => {
    expect(run(TWO, 'f7g6').tries).toBe(1);
    expect(run(TWO, 'f7g6', AGAIN, 'f7e6', REPLY, 'e6e5').tries).toBe(2);
    expect(run(TWO, 'f7e6', REPLY, 'e6e7', AGAIN, 'e6e5').tries).toBe(2);
  });

  it('Show answer: not before a try, and then the stored move on the board', () => {
    const start = initialPublic();
    expect(publicReducer(start, SHOW, TWO)).toBe(start);
    for (const before of [run(TWO, 'f7g6'), run(TWO, 'f7g6', AGAIN)]) {
      const shown = publicReducer(before, SHOW, TWO);
      expect(shown).toMatchObject({ stage: 'shown', at: 2, own: null, answerSeen: true });
      expect(publicBoard(TWO, shown).lastMove).toBe('f7e6');
    }
    // Later in the line: the move of that position.
    const later = run(TWO, 'f7e6', REPLY, SHOW);
    expect(later).toMatchObject({ stage: 'shown', at: 4 });
    expect(publicBoard(TWO, later).lastMove).toBe('e6e5');
  });

  it('Try again after the answer goes back to the position it was shown for', () => {
    expect(run(TWO, 'f7g6', SHOW, AGAIN)).toMatchObject({
      stage: 'find',
      at: 1,
      answerSeen: true,
    });
  });

  it('nothing is shown or tried again once solved, nor while the reply is on its way', () => {
    const solved = run(TWO, 'f7e6', REPLY, 'e6e5');
    expect(publicReducer(solved, SHOW, TWO)).toBe(solved);
    expect(publicReducer(solved, AGAIN, TWO)).toBe(solved);
    expect(publicReducer(solved, REPLY, TWO)).toBe(solved);
    const right = run(TWO, 'f7e6');
    expect(publicReducer(right, SHOW, TWO)).toBe(right);
    expect(publicReducer(right, AGAIN, TWO)).toBe(right);
  });
});

describe('publicResult', () => {
  const solved = run(TWO, 'f7e6', REPLY, 'e6e5');
  const wrong = run(TWO, 'f7g6');
  const shown = run(TWO, 'f7g6', SHOW);

  it('nothing while it goes on', () => {
    expect(publicResult(initialPublic())).toBeNull();
    expect(publicResult(run(TWO, 'f7e6'))).toBeNull();
    expect(publicResult(run(TWO, 'f7g6', AGAIN))).toBeNull();
  });
  it('solved, failed or shown', () => {
    expect(publicResult(solved)).toBe('solved');
    expect(publicResult(wrong)).toBe('failed');
    expect(publicResult(shown)).toBe('shown');
  });
  it('solved after a wrong move is solved', () => {
    expect(publicResult(run(TWO, 'f7g6', AGAIN, 'f7e6', REPLY, 'e6e5'), 'failed')).toBe('solved');
  });
  it('after the answer, what was kept stays for the visit', () => {
    expect(publicResult(run(TWO, 'f7g6', SHOW, AGAIN, 'f7e6', REPLY, 'e6e5'), 'shown')).toBeNull();
    expect(publicResult(run(TWO, 'f7g6', SHOW, AGAIN, 'f7g6'), 'shown')).toBeNull();
  });
  it('a kept "solved" is never replaced', () => {
    expect(publicResult(wrong, 'solved')).toBeNull();
    expect(publicResult(shown, 'solved')).toBeNull();
  });
});
