import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type {
  GameAnalysis,
  GameMove,
  GameRecord,
  MoveCategory,
  MoveReview,
  PositionEval,
} from '@/contract';
import {
  answerMove,
  initialPuzzle,
  playOnMoves,
  playOnReply,
  puzzleArrows,
  puzzleBoard,
  puzzleReducer,
  resultToSave,
  slipAnswer,
  slippedAt,
  type PuzzleAction,
  type PuzzleState,
  replyHoldMs,
} from './puzzleFlow';
import { moveIn, type TryLine } from '@/ui/review/tryLine';

const readJson = <T>(relative: string): T =>
  JSON.parse(readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')) as T;

// The first Study puzzle of the fixtures: 8. Bh4 in f6WkG3uO (ply 15), from the position before it.
const game = readJson<GameRecord>('../../../fixtures/lichess-f6WkG3uO/game.json');
const analysis = readJson<GameAnalysis>('../../../fixtures/lichess-f6WkG3uO/analysis-lite.json');
const FROM = 14;
const START = game.moves[FROM]!.fenBefore;

const run = (actions: PuzzleAction[], state: PuzzleState = initialPuzzle()) =>
  actions.reduce((s, a) => puzzleReducer(s, a, game, FROM), state);
const fenNow = (state: PuzzleState) => puzzleBoard(game, FROM, state).fen;

/** Plays `uci` on whatever the board shows. */
const move = (state: PuzzleState, uci: string) =>
  puzzleReducer(state, { type: 'move', uci, on: fenNow(state) }, game, FROM);

const evalOf = (fen: string, uci: string, ply: number): PositionEval => ({
  ply,
  fen,
  score: { kind: 'cp', value: 50 },
  whiteExpected: 0.55,
  depth: 14,
  source: 'engine',
  lines: [{ rank: 1, san: [''], uci: [uci], score: { kind: 'cp', value: 50 } }],
});

describe('puzzleReducer', () => {
  it('starts at the puzzle position, the opponent move before it highlighted', () => {
    const board = puzzleBoard(game, FROM, initialPuzzle());
    expect(board.fen).toBe(START);
    expect(board.lastMove).toBe(game.moves[FROM - 1]!.uci);
    expect(board.turn).toBe('white');
  });

  it('a move: the line starts and the move is checked', () => {
    const state = move(initialPuzzle(), 'g5f6');
    expect(state.stage).toBe('checking');
    expect(state.tries).toBe(1);
    expect(state.line?.moves.map((m) => m.san)).toEqual(['Bxf6']);
    expect(state.line?.from).toBe(FROM);
  });

  it('an illegal move or a move on another position changes nothing', () => {
    const start = initialPuzzle();
    expect(move(start, 'g5g8')).toBe(start);
    expect(puzzleReducer(start, { type: 'move', uci: 'g5f6', on: 'x' }, game, FROM)).toBe(start);
  });

  it('correct: play on; a mate proves it at once', () => {
    const checked = move(initialPuzzle(), 'g5f6');
    expect(run([{ type: 'judged', verdict: 'correct', mate: false }], checked).stage).toBe(
      'playing',
    );
    expect(run([{ type: 'judged', verdict: 'correct', mate: true }], checked).stage).toBe('proved');
  });

  it('correct, and the game is over by the rules (a draw): the verdict on the result ends it', () => {
    const checked = move(initialPuzzle(), 'g5f6');
    const kept = run([{ type: 'judged', verdict: 'correct', ended: 'proved' }], checked);
    expect(kept.stage).toBe('proved');
    expect(resultToSave(kept)).toBe('solved');
    const lost = run([{ type: 'judged', verdict: 'correct', ended: 'slipped' }], checked);
    expect(lost.stage).toBe('slipped');
    expect(resultToSave(lost)).toBe('failed');
    // Never Play on from a finished game.
    expect(
      run([{ type: 'judged', verdict: 'correct-better-exists', ended: 'proved' }], checked).stage,
    ).toBe('proved');
    // A wrong or merely good move stays what it is.
    expect(run([{ type: 'judged', verdict: 'wrong', ended: 'slipped' }], checked).stage).toBe(
      'wrong',
    );
    expect(run([{ type: 'judged', verdict: 'good', ended: 'proved' }], checked).stage).toBe('good');
  });

  it("the engine's reply ends the game: the verdict on the result, on the reader's turn only", () => {
    let state = run([{ type: 'judged', verdict: 'correct' }], move(initialPuzzle(), 'g5f6'));
    // Before the reply, an end is not the reply's.
    expect(run([{ type: 'ended', result: 'slipped' }], state)).toBe(state);
    state = run([{ type: 'reply', uci: 'g7f6', on: fenNow(state) }], state);
    const drawn = run([{ type: 'ended', result: 'proved' }], state);
    expect(drawn).toMatchObject({ stage: 'proved', judged: 2 });
    expect(resultToSave(drawn)).toBe('solved');
    const mated = run([{ type: 'ended', result: 'slipped' }], state);
    expect(mated.stage).toBe('slipped');
    // Only while playing on.
    expect(run([{ type: 'ended', result: 'proved' }], mated)).toBe(mated);
  });

  it('good: try again goes back to the position, the try counted', () => {
    const good = run([{ type: 'judged', verdict: 'good' }], move(initialPuzzle(), 'g5e3'));
    expect(good.stage).toBe('good');
    const again = run([{ type: 'try-again' }], good);
    expect(again).toMatchObject({ stage: 'find', line: null, tries: 1 });
    expect(move(again, 'g5f6').tries).toBe(2);
  });

  it('wrong: the game move again', () => {
    const state = run([{ type: 'judged', verdict: 'wrong' }], move(initialPuzzle(), 'g5h4'));
    expect(state.stage).toBe('wrong');
    expect(resultToSave(state)).toBe('failed');
  });

  it('correct, but a better move exists: Play on starts the proof, Try again goes back', () => {
    const state = run(
      [{ type: 'judged', verdict: 'correct-better-exists' }],
      move(initialPuzzle(), 'g5e3'),
    );
    expect(state.stage).toBe('better-exists');
    expect(run([{ type: 'try-again' }], state).stage).toBe('find');
    // Before Play on, the engine does not reply.
    expect(run([{ type: 'reply', uci: 'd7d5', on: fenNow(state) }], state)).toBe(state);
    const proving = run([{ type: 'prove' }], state);
    expect(proving).toMatchObject({ stage: 'playing', judged: 1, tries: 1 });
    expect(proving.line?.moves).toHaveLength(1);
    // Play on only from there.
    expect(run([{ type: 'prove' }], initialPuzzle()).stage).toBe('find');
    const replied = run([{ type: 'reply', uci: 'd7d5', on: fenNow(proving) }], proving);
    expect(replied.line?.moves).toHaveLength(2);
    expect(move(replied, 'e4d5').line?.moves).toHaveLength(3);
  });

  it('play on: the engine replies, the reader moves, and the verdict ends it', () => {
    let state = run([{ type: 'judged', verdict: 'correct' }], move(initialPuzzle(), 'g5f6'));
    // Not the reader's turn: a move is refused until the reply is on the board.
    expect(move(state, 'g1e2')).toBe(state);
    state = run([{ type: 'reply', uci: 'g7f6', on: fenNow(state) }], state);
    // A reply already played is not played twice.
    expect(run([{ type: 'reply', uci: 'g7f6', on: fenNow(state) }], state)).toBe(state);
    state = move(state, 'g1e2');
    expect(state.line?.moves.map((m) => m.san)).toEqual(['Bxf6', 'Bxf6', 'Ne2']);
    expect(playOnMoves(state)).toBe(1);
    // Waiting for the verdict on Ne2: no reply yet.
    expect(run([{ type: 'reply', uci: 'd7d5', on: fenNow(state) }], state)).toBe(state);
    const going = run([{ type: 'play-on', result: 'continue' }], state);
    expect(going.stage).toBe('playing');
    expect(
      run([{ type: 'reply', uci: 'd7d5', on: fenNow(going) }], going).line?.moves,
    ).toHaveLength(4);
    const proved = run([{ type: 'play-on', result: 'proved' }], state);
    expect(proved.stage).toBe('proved');
    expect(resultToSave(proved)).toBe('solved');
    const slipped = run([{ type: 'play-on', result: 'slipped' }], state);
    expect(slipped.stage).toBe('slipped');
    expect(resultToSave(slipped)).toBe('failed');
  });

  it('show: not before a first try (Skip is offered then)', () => {
    const start = initialPuzzle();
    expect(run([{ type: 'show', uci: 'g5f6' }], start)).toBe(start);
  });

  it('show, after a wrong try: the best move on the board, kept as shown', () => {
    const wrong = run([{ type: 'judged', verdict: 'wrong' }], move(initialPuzzle(), 'g5h4'));
    // From the wrong card, and after Try again.
    expect(run([{ type: 'show', uci: 'g5f6' }], wrong).stage).toBe('shown');
    const state = run([{ type: 'try-again' }, { type: 'show', uci: 'g5f6' }], wrong);
    expect(state.stage).toBe('shown');
    expect(state.line?.moves.map((m) => m.san)).toEqual(['Bxf6']);
    expect(resultToSave(state)).toBe('shown');
    // Try again after the answer: the position again.
    expect(run([{ type: 'try-again' }], state).stage).toBe('find');
  });

  it('after Show answer, the puzzle stays shown however it is played out on this visit', () => {
    const wrong = run([{ type: 'judged', verdict: 'wrong' }], move(initialPuzzle(), 'g5h4'));
    const shown = run([{ type: 'show', uci: 'g5f6' }], wrong);
    expect(resultToSave(shown, 'failed')).toBe('shown');
    // Try again, the found move, played on and proved: nothing replaces "shown".
    let again = run([{ type: 'try-again' }], shown);
    again = run([{ type: 'judged', verdict: 'correct' }], move(again, 'g5f6'));
    again = run([{ type: 'reply', uci: 'g7f6', on: fenNow(again) }], again);
    again = run([{ type: 'play-on', result: 'proved' }], move(again, 'g1e2'));
    expect(again.stage).toBe('proved');
    expect(resultToSave(again, 'shown')).toBeNull();
    // Nor a wrong move after it.
    const wrongAgain = run(
      [{ type: 'try-again' }, { type: 'judged', verdict: 'wrong' }],
      move(run([{ type: 'try-again' }], shown), 'g5h4'),
    );
    expect(wrongAgain.stage).toBe('wrong');
    expect(resultToSave(wrongAgain, 'shown')).toBeNull();
    // Shown again: still shown, with the tries since.
    expect(resultToSave(run([{ type: 'show', uci: 'g5f6' }], wrongAgain), 'shown')).toBe('shown');
  });

  it('a solved puzzle is never overwritten, on this visit or a later one', () => {
    const wrong = run([{ type: 'judged', verdict: 'wrong' }], move(initialPuzzle(), 'g5h4'));
    expect(resultToSave(wrong, 'solved')).toBeNull();
    expect(resultToSave(run([{ type: 'show', uci: 'g5f6' }], wrong), 'solved')).toBeNull();
    const proved = run(
      [{ type: 'judged', verdict: 'correct', mate: true }],
      move(initialPuzzle(), 'g5f6'),
    );
    expect(resultToSave(proved, 'solved')).toBeNull();
    // Over a failed or shown puzzle of an earlier visit, a solve is kept.
    expect(resultToSave(proved, 'failed')).toBe('solved');
    expect(resultToSave(proved, 'shown')).toBe('solved');
  });

  it('nothing to save while finding, checking or playing', () => {
    expect(resultToSave(initialPuzzle())).toBeNull();
    const checking = move(initialPuzzle(), 'g5f6');
    expect(resultToSave(checking)).toBeNull();
    expect(
      resultToSave(run([{ type: 'judged', verdict: 'correct', mate: false }], checking)),
    ).toBeNull();
  });
});

describe('answerMove', () => {
  const before = analysis.positions[FROM]!;
  const review = analysis.moves[FROM]!;
  const noLines: PositionEval = { ...before, lines: [] };

  it("is the engine's first move from the puzzle position", () => {
    expect(answerMove(before, review)).toBe('g5f6');
  });

  it("without a line there: the best move kept with the game move's review", () => {
    const other: MoveReview = { ...review, best: { uci: 'g5e3', san: 'Be3' } };
    expect(answerMove(noLines, other)).toBe('g5e3');
    expect(answerMove(undefined, other)).toBe('g5e3');
  });

  it('null when neither is known', () => {
    expect(answerMove(noLines, { ...review, best: null })).toBeNull();
    expect(answerMove(undefined, undefined)).toBeNull();
  });
});

describe('playOnReply', () => {
  const played = move(initialPuzzle(), 'g5f6');
  const line = played.line!;
  const after = line.moves[0]!.fenAfter;

  it('is null while the evaluation of the line move is unknown', () => {
    expect(playOnReply(line, [])).toBeNull();
    expect(playOnReply(line, [undefined])).toBeNull();
  });

  it("is the live evaluation's first move, on the position after the line move", () => {
    expect(playOnReply(line, [evalOf(after, 'g7f6', 16)])).toEqual({ uci: 'g7f6', on: after });
  });

  it('never reads the saved game evaluation of the same ply', () => {
    // The game's own analysis after ply 15 is of 8. Bh4, another position, with another best move.
    const saved = analysis.positions[FROM + 1]!;
    expect(saved.fen).not.toBe(after);
    expect(saved.lines[0]?.uci[0]).not.toBe('g7f6');
    expect(playOnReply(line, [evalOf(after, 'g7f6', 16)])?.uci).toBe('g7f6');
  });
});

describe('slippedAt', () => {
  // 15. Bxf6 Bxf6 16. Ne2 d5 17. Qxf6 (the queen given away): the reader's play-on moves are 2 and 4.
  const moves: GameMove[] = [];
  for (const uci of ['g5f6', 'g7f6', 'g1e2', 'd7d5', 'f3f6']) {
    moves.push(moveIn(moves.at(-1)?.fenAfter ?? START, uci, FROM + moves.length + 1)!);
  }
  const line: TryLine = { from: FROM, moves, at: moves.length };
  const review = (category: MoveCategory) => ({ category }) as MoveReview;

  it('is the first play-on move labelled Inaccuracy or worse', () => {
    expect(line.moves.map((m) => m.san)).toEqual(['Bxf6', 'Bxf6', 'Ne2', 'd5', 'Qxf6']);
    const reviews = [review('best'), undefined, review('good'), undefined, review('blunder')];
    expect(slippedAt(line, reviews)).toBe(4);
    for (const category of ['inaccuracy', 'mistake', 'miss', 'blunder'] as const) {
      expect(
        slippedAt(line, [
          review('best'),
          undefined,
          review(category),
          undefined,
          review('blunder'),
        ]),
      ).toBe(2);
    }
  });

  it("never the first, found move, nor the engine's replies", () => {
    const reviews = [
      review('blunder'),
      review('blunder'),
      review('best'),
      review('blunder'),
      review('mistake'),
    ];
    expect(slippedAt(line, reviews)).toBe(4);
  });

  it("when no move is labelled a slip (the lead ran out): the reader's last move", () => {
    expect(
      slippedAt(line, [review('best'), undefined, review('good'), undefined, review('excellent')]),
    ).toBe(4);
    expect(slippedAt(line, [])).toBe(4);
  });

  it('is null before any play-on move', () => {
    expect(slippedAt({ ...line, moves: line.moves.slice(0, 2), at: 2 }, [])).toBeNull();
  });
});

describe('after a slip: Show answer', () => {
  /** 15. Bxf6 Bxf6 16. Ne2 d5 17. Qxf6, judged slipped. */
  const slipped = (() => {
    let state = run([{ type: 'judged', verdict: 'correct' }], move(initialPuzzle(), 'g5f6'));
    state = run([{ type: 'reply', uci: 'g7f6', on: fenNow(state) }], state);
    state = run([{ type: 'play-on', result: 'continue' }], move(state, 'g1e2'));
    state = run([{ type: 'reply', uci: 'd7d5', on: fenNow(state) }], state);
    return run([{ type: 'play-on', result: 'slipped' }], move(state, 'f3f6'));
  })();

  it('the position before the move that slipped, and the engine move there', () => {
    expect(slipped.stage).toBe('slipped');
    expect(slipped.line?.moves.map((m) => m.san)).toEqual(['Bxf6', 'Bxf6', 'Ne2', 'd5', 'Qxf6']);
    const shown = run([{ type: 'show-slip', at: 4, uci: 'e4d5' }], slipped);
    expect(shown.stage).toBe('slip-shown');
    expect(shown.answer?.san).toBe('exd5');
    // The board: after 16... d5, the move before Qxf6; the line itself is kept.
    expect(shown.line?.at).toBe(4);
    expect(shown.line?.moves).toHaveLength(5);
    expect(puzzleBoard(game, FROM, shown)).toMatchObject({
      fen: slipped.line!.moves[3]!.fenAfter,
      lastMove: 'd7d5',
    });
    expect(puzzleArrows(shown, [], [])).toEqual([{ uci: 'e4d5', kind: 'hint' }]);
    // Still failed: the answer was shown after a slip.
    expect(resultToSave(shown)).toBe('failed');
    // No move on the board while the answer shows.
    expect(move(shown, 'e4d5')).toBe(shown);
  });

  it('only for a play-on move of the reader, with a legal move, after a slip', () => {
    for (const at of [0, 1, 3, 5]) {
      expect(run([{ type: 'show-slip', at, uci: 'e4d5' }], slipped)).toBe(slipped);
    }
    expect(run([{ type: 'show-slip', at: 4, uci: 'e4e6' }], slipped)).toBe(slipped);
    const playing = run([{ type: 'judged', verdict: 'correct' }], move(initialPuzzle(), 'g5f6'));
    expect(run([{ type: 'show-slip', at: 2, uci: 'g1e2' }], playing)).toBe(playing);
  });

  it("the first move's answer is not shown after a slip: the puzzle stays failed", () => {
    expect(run([{ type: 'show', uci: 'g5f6' }], slipped)).toBe(slipped);
    const shown = run([{ type: 'show-slip', at: 4, uci: 'e4d5' }], slipped);
    expect(run([{ type: 'show', uci: 'g5f6' }], shown)).toBe(shown);
  });

  it('Try again: the puzzle position, no arrow, the tries kept', () => {
    const shown = run([{ type: 'show-slip', at: 4, uci: 'e4d5' }], slipped);
    const again = run([{ type: 'try-again' }], shown);
    // The answer seen is remembered: what was kept then stays (resultToSave).
    expect(again).toEqual({ stage: 'find', tries: 1, line: null, judged: 0, answerSeen: true });
    expect(puzzleArrows(again, [], [])).toEqual([]);
  });

  it("slipAnswer: the move that slipped and the engine's move before it, once known", () => {
    const line = slipped.line!;
    const evals = line.moves.map((m, i) =>
      evalOf(m.fenAfter, i === 3 ? 'e4d5' : 'a7a6', FROM + i + 1),
    );
    expect(slipAnswer(line, [], evals)).toEqual({ at: 4, uci: 'e4d5' });
    expect(slipAnswer(line, [], evals.slice(0, 3))).toBeNull();
  });
});

describe('puzzleArrows: the reply that punishes a wrong move', () => {
  const review = (category: MoveCategory) => ({ category }) as MoveReview;
  /** The live evaluations of the line, `best[i]` the engine's move after line move i. */
  const evalsOf = (state: PuzzleState, best: string[]) =>
    state.line!.moves.map((m, i) => evalOf(m.fenAfter, best[i] ?? 'a7a6', FROM + i + 1));

  it("a wrong first move: the engine's best reply to it, in red", () => {
    const wrong = run([{ type: 'judged', verdict: 'wrong' }], move(initialPuzzle(), 'g5h4'));
    expect(puzzleArrows(wrong, evalsOf(wrong, ['g7g5']), [review('mistake')])).toEqual([
      { uci: 'g7g5', kind: 'threat' },
    ]);
    // Not known yet: no arrow. Try again: none.
    expect(puzzleArrows(wrong, [], [])).toEqual([]);
    const again = run([{ type: 'try-again' }], wrong);
    expect(puzzleArrows(again, evalsOf(wrong, ['g7g5']), [])).toEqual([]);
  });

  it('no arrow on a good, better-exists, playing, proved or shown move', () => {
    const checked = move(initialPuzzle(), 'g5e3');
    for (const verdict of ['good', 'correct-better-exists', 'correct'] as const) {
      const state = run([{ type: 'judged', verdict }], checked);
      expect(puzzleArrows(state, evalsOf(state, ['d7d5']), [])).toEqual([]);
    }
    const shown = run(
      [
        { type: 'judged', verdict: 'wrong' },
        { type: 'show', uci: 'g5f6' },
      ],
      move(initialPuzzle(), 'g5h4'),
    );
    expect(puzzleArrows(shown, evalsOf(shown, ['g7f6']), [])).toEqual([]);
  });

  it("a slip: the engine's best reply to the move that slipped", () => {
    let state = run([{ type: 'judged', verdict: 'correct' }], move(initialPuzzle(), 'g5f6'));
    state = run([{ type: 'reply', uci: 'g7f6', on: fenNow(state) }], state);
    state = run([{ type: 'play-on', result: 'slipped' }], move(state, 'f3f6'));
    expect(state.stage).toBe('slipped');
    const evals = evalsOf(state, ['g7f6', 'f3f6', 'd8f6']);
    const reviews = [review('best'), null, review('blunder')];
    expect(puzzleArrows(state, evals, reviews)).toEqual([{ uci: 'd8f6', kind: 'threat' }]);
    // Show answer replaces it with the answer's arrow.
    const shown = run([{ type: 'show-slip', at: 2, uci: 'g1e2' }], state);
    expect(puzzleArrows(shown, evals, reviews)).toEqual([{ uci: 'g1e2', kind: 'hint' }]);
  });
});

describe('replyHoldMs', () => {
  it('holds a move about a second, a Brilliant one until its name strip has faded', () => {
    expect(replyHoldMs('best')).toBe(1000);
    expect(replyHoldMs('blunder')).toBe(1000);
    expect(replyHoldMs(null)).toBe(1000);
    // The strip (BoardBadge) rises, holds and fades in 1250 ms; the badge then shows a moment.
    expect(replyHoldMs('brilliant')).toBeGreaterThan(1250);
  });
});
