import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type {
  Color,
  GameAnalysis,
  GameMove,
  GameRecord,
  MoveCategory,
  MoveReview,
  PositionEval,
  Score,
  TimeClass,
} from '@/contract';
import { RULES_VERSION } from '../classify';
import {
  findStudyPuzzles,
  lowTimeBefore,
  orderStudyPuzzles,
  STUDY_MIN_EXPECTED,
  studyPuzzlesOf,
  type StudySource,
} from './select';

const readJson = <T>(relative: string): T =>
  JSON.parse(readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')) as T;

const fixture = (id: string): StudySource => ({
  game: readJson<GameRecord>(`../../../fixtures/lichess-${id}/game.json`),
  analysis: readJson<GameAnalysis>(`../../../fixtures/lichess-${id}/analysis-lite.json`),
  // ni5hu, the account of the fixtures: Black in LAGvRNey, White in the other two.
  userColor: id === 'LAGvRNey' ? 'black' : 'white',
});

// Every piece on the board: a middlegame once past ply 20 and the book.
const FULL = 'r1bq1rk1/pp2bppp/2n1pn2/3p4/3P4/2NBPN2/PP3PPP/R1BQ1RK1 w - - 0 10';
// Rook and bishop against a rook (13): an endgame.
const ENDING = '6k1/5ppp/8/8/8/8/r4PPP/3RB1K1 w - - 0 40';

interface Step {
  category: MoveCategory;
  /** White's score of the position before this move, in centipawns. */
  before: number;
  clock?: number | null;
  fen?: string;
  /** The engine's best move (UCI) in the position before this move; h2h3 when not given. */
  best?: string | null;
}

/**
 * A game of `steps.length` plies, White first, carrying only what the selection reads: colours,
 * FENs, clocks, the scores before each move and the labels.
 */
function source(
  steps: Step[],
  options: {
    id?: string;
    user?: Color;
    timeClass?: TimeClass | null;
    initialSeconds?: number | null;
    playedAt?: string | null;
    rulesVersion?: number;
    lastBookPly?: number;
  } = {},
): StudySource {
  const id = options.id ?? 'lichess:test';
  const color = (index: number): Color => (index % 2 === 0 ? 'white' : 'black');
  const moves: GameMove[] = steps.map((step, index) => ({
    ply: index + 1,
    moveNumber: Math.floor(index / 2) + 1,
    color: color(index),
    san: 'a3',
    uci: 'a2a3',
    fenBefore: step.fen ?? FULL,
    fenAfter: step.fen ?? FULL,
    clockSeconds: step.clock ?? null,
    spentSeconds: null,
  }));
  const score = (value: number): Score => ({ kind: 'cp', value });
  const positions: PositionEval[] = [...steps.map((step) => step.before), 0].map((value, ply) => ({
    ply,
    fen: FULL,
    score: score(value),
    whiteExpected: 0.5,
    depth: 18,
    lines: [],
    source: 'engine',
  }));
  const reviews: MoveReview[] = steps.map((step, index) => ({
    ply: index + 1,
    category: step.category,
    pointLoss: 0,
    accuracy: 50,
    playedIsBest: false,
    best: step.best === null ? null : { uci: step.best ?? 'h2h3', san: 'x' },
    tags: [],
  }));
  const timeClass = options.timeClass === undefined ? 'rapid' : options.timeClass;
  const initialSeconds = options.initialSeconds === undefined ? 600 : options.initialSeconds;
  const game = {
    id,
    source: 'lichess',
    sourceUrl: null,
    playedAt: options.playedAt === undefined ? '2026-11-01T10:00:00Z' : options.playedAt,
    white: { name: 'w', rating: null, title: null },
    black: { name: 'b', rating: null, title: null },
    result: '1-0',
    termination: 'resignation',
    timeControl:
      timeClass === null ? null : { raw: '', initialSeconds, incrementSeconds: 0, timeClass },
    rated: true,
    initialFen: FULL,
    moves,
    pgn: '',
  } as GameRecord;
  const analysis = {
    gameId: id,
    opening:
      options.lastBookPly === undefined
        ? null
        : { eco: 'A00', name: 'x', lastBookPly: options.lastBookPly },
    positions,
    moves: reviews,
    rulesVersion: options.rulesVersion ?? RULES_VERSION,
  } as GameAnalysis;
  return { game, analysis, userColor: options.user ?? 'white' };
}

/** `n` good White/Black moves, then the steps given: puts the steps past the opening. */
const after = (n: number, steps: Step[]): Step[] => [
  ...Array.from({ length: n }, (): Step => ({ category: 'good', before: 0 })),
  ...steps,
];

describe('findStudyPuzzles', () => {
  it("takes the user's Miss as tactics, however good the position was", () => {
    const [puzzle] = findStudyPuzzles([source(after(30, [{ category: 'miss', before: 900 }]))]);
    expect(puzzle).toMatchObject({
      id: 'lichess:test#31',
      gameId: 'lichess:test',
      ply: 31,
      color: 'white',
      category: 'tactics',
      label: 'miss',
      lowTime: false,
    });
  });

  it('takes a Blunder played from an equal position, in its phase', () => {
    const puzzles = findStudyPuzzles([
      source(after(30, [{ category: 'blunder', before: 0 }])),
      source([{ category: 'mistake', before: 30 }], { id: 'lichess:early' }),
      source(after(40, [{ category: 'blunder', before: 10, fen: ENDING }]), { id: 'lichess:end' }),
    ]);
    // Same time class and date: by game id, so the order never depends on how games were read.
    expect(puzzles.map((p) => [p.id, p.category, p.label])).toEqual([
      ['lichess:early#1', 'opening', 'mistake'],
      ['lichess:end#41', 'endgame', 'blunder'],
      ['lichess:test#31', 'middlegame', 'blunder'],
    ]);
    expect(puzzles[2]!.moverExpected).toBeCloseTo(0.5, 5);
  });

  it('skips a Blunder played from a lost position', () => {
    // -400 cp for White: 0.20 expected points.
    expect(findStudyPuzzles([source(after(30, [{ category: 'blunder', before: -400 }]))])).toEqual(
      [],
    );
  });

  it('keeps a Mistake on the 0.33 line and skips one just under it', () => {
    expect(STUDY_MIN_EXPECTED).toBe(0.33);
    // 1 / (1 + e^(0.0035 x 202)) = 0.3302; at 203 cp it is 0.3294.
    expect(
      findStudyPuzzles([source(after(30, [{ category: 'mistake', before: -202 }]))]),
    ).toHaveLength(1);
    expect(findStudyPuzzles([source(after(30, [{ category: 'mistake', before: -203 }]))])).toEqual(
      [],
    );
  });

  it('measures "still level" from the mover\'s side', () => {
    // +300 cp for White is 0.26 for Black: a Black blunder from there is not taken.
    const black = source(after(31, [{ category: 'blunder', before: 300 }]), { user: 'black' });
    expect(findStudyPuzzles([black])).toEqual([]);
    const level = source(after(31, [{ category: 'blunder', before: -300 }]), { user: 'black' });
    expect(findStudyPuzzles([level]).map((p) => [p.ply, p.color])).toEqual([[32, 'black']]);
  });

  it('skips Inaccuracy, Good and better', () => {
    const steps: Step[] = (
      ['inaccuracy', 'good', 'excellent', 'best', 'great', 'brilliant', 'book'] as const
    ).flatMap((category) => [
      { category, before: 0 },
      { category: 'good', before: 0 },
    ]);
    expect(findStudyPuzzles([source(steps)])).toEqual([]);
  });

  it("skips the opponent's moves", () => {
    // Ply 32 is Black's; the user plays White.
    expect(findStudyPuzzles([source(after(31, [{ category: 'blunder', before: 0 }]))])).toEqual([]);
  });

  it('skips analyses of older rules, and those that do not say their rules', () => {
    const steps = after(30, [{ category: 'blunder', before: 0 }]);
    expect(findStudyPuzzles([source(steps, { rulesVersion: RULES_VERSION - 1 })])).toEqual([]);
    const unversioned = source(steps);
    delete unversioned.analysis.rulesVersion;
    expect(findStudyPuzzles([unversioned])).toEqual([]);
  });

  it('flags a move made on low time, and keeps it in the list', () => {
    const steps = after(28, [
      { category: 'good', before: 0, clock: 5 },
      { category: 'good', before: 0, clock: 100 },
      { category: 'blunder', before: 0, clock: 4 },
    ]);
    const [puzzle] = findStudyPuzzles([source(steps, { initialSeconds: 180 })]);
    expect(puzzle).toMatchObject({ ply: 31, lowTime: true });
  });

  it('orders slow games first, Daily with Classical, newest first inside', () => {
    const one = (id: string, timeClass: TimeClass | null, playedAt: string | null) =>
      source(after(30, [{ category: 'blunder', before: 0 }]), {
        id,
        timeClass,
        playedAt,
        initialSeconds: timeClass === 'daily' ? null : 600,
      });
    const puzzles = findStudyPuzzles([
      one('bullet', 'bullet', '2026-11-05T00:00:00Z'),
      one('blitz', 'blitz', '2026-11-05T00:00:00Z'),
      one('unknown', null, '2026-11-05T00:00:00Z'),
      one('rapid-old', 'rapid', '2026-10-01T00:00:00Z'),
      one('rapid-new', 'rapid', '2026-11-04T00:00:00Z'),
      one('rapid-undated', 'rapid', null),
      one('daily', 'daily', '2026-09-01T00:00:00Z'),
      one('classical', 'classical', '2026-11-01T00:00:00Z'),
    ]);
    expect(puzzles.map((p) => p.gameId)).toEqual([
      'classical',
      'daily',
      'rapid-new',
      'rapid-old',
      'rapid-undated',
      'blitz',
      'unknown',
      'bullet',
    ]);
    expect(puzzles.map((p) => p.timeClass)).toEqual([
      'classical',
      'daily',
      'rapid',
      'rapid',
      'rapid',
      'blitz',
      null,
      'bullet',
    ]);
  });

  it('within one game, earlier moves first', () => {
    const steps = after(30, [
      { category: 'blunder', before: 0, best: 'h2h3' },
      { category: 'good', before: 0 },
      { category: 'miss', before: 500, best: 'g2g4' },
    ]);
    expect(findStudyPuzzles([source(steps)]).map((p) => p.ply)).toEqual([31, 33]);
  });

  describe('one puzzle per missed idea', () => {
    const blunder = (best: string | null): Step => ({ category: 'blunder', before: 0, best });
    const reply: Step = { category: 'good', before: 0 };
    const plies = (steps: Step[], options?: Parameters<typeof source>[1]) =>
      findStudyPuzzles([source(after(30, steps), options)]).map((p) => p.ply);

    it('keeps the first when the next move of the reader misses the same best move', () => {
      // As b6 and then Ne8, both missing Nc5.
      expect(plies([blunder('c3c5'), reply, blunder('c3c5')])).toEqual([31]);
    });

    it('keeps only the first of a run of moves all missing the same move', () => {
      const run = [blunder('c3c5'), reply, blunder('c3c5'), reply, blunder('c3c5')];
      expect(plies(run)).toEqual([31]);
    });

    it('starts again after a different best move', () => {
      const steps = [blunder('c3c5'), reply, blunder('c3c5'), reply, blunder('d1d8')];
      expect(plies([...steps, reply, blunder('d1d8'), reply, blunder('c3c5')])).toEqual([
        31, 35, 39,
      ]);
    });

    it('keeps puzzles with different best moves', () => {
      expect(plies([blunder('c3c5'), reply, blunder('d1d8')])).toEqual([31, 33]);
    });

    it('keeps the same best move when the reader moves in between were not puzzles', () => {
      const steps = [blunder('c3c5'), reply, { category: 'good', before: 0 } as Step, reply];
      expect(plies([...steps, blunder('c3c5')])).toEqual([31, 35]);
      // The move before was a Mistake from a lost position (0.20 expected points): no puzzle.
      const lost: Step = { category: 'mistake', before: -400, best: 'c3c5' };
      expect(plies([lost, reply, blunder('c3c5')])).toEqual([33]);
    });

    it('a Miss counts too, whatever its topic', () => {
      const miss: Step = { category: 'miss', before: 500, best: 'c3c5' };
      expect(plies([blunder('c3c5'), reply, miss])).toEqual([31]);
      expect(plies([miss, reply, blunder('c3c5')])).toEqual([31]);
    });

    it('never joins moves without a best move', () => {
      expect(plies([blunder(null), reply, blunder(null)])).toEqual([31, 33]);
    });

    it('looks only within one game', () => {
      const steps = after(30, [blunder('c3c5'), reply, blunder('c3c5')]);
      const puzzles = findStudyPuzzles([
        source(steps, { id: 'lichess:one' }),
        source(steps, { id: 'lichess:two' }),
      ]);
      expect(puzzles.map((p) => p.id)).toEqual(['lichess:one#31', 'lichess:two#31']);
    });

    describe('a move on low time neither starts nor continues a run', () => {
      // 30 of 600 s left after ply 29: under 60 s, so ply 31 is played on low time.
      const lowAt31 = (steps: Step[]) =>
        findStudyPuzzles([
          source(after(28, [{ category: 'good', before: 0, clock: 30 }, reply, ...steps])),
        ]).map((p) => [p.ply, p.lowTime]);

      it('does not hide the next move of the same idea', () => {
        // Before, the second was dropped as the same idea and the first was then left out of the
        // course for low time: both were lost.
        expect(lowAt31([blunder('c3c5'), reply, blunder('c3c5')])).toEqual([
          [31, true],
          [33, false],
        ]);
      });

      it('breaks a run: the move after it starts a new one', () => {
        const steps = after(28, [
          { category: 'blunder', before: 0, best: 'c3c5', clock: 30 },
          reply,
          blunder('c3c5'),
          reply,
          blunder('c3c5'),
          reply,
          blunder('c3c5'),
        ]);
        // 29 starts the run; 31 is on low time; 33 starts again, and 35 is the same idea as 33.
        expect(findStudyPuzzles([source(steps)]).map((p) => [p.ply, p.lowTime])).toEqual([
          [29, false],
          [31, true],
          [33, false],
        ]);
      });
    });

    it("joins the reader's moves as Black too", () => {
      const black = (best: string): Step => ({ category: 'blunder', before: 0, best });
      expect(plies([reply, black('c6c4'), reply, black('c6c4')], { user: 'black' })).toEqual([32]);
    });
  });

  it('finds the puzzles of the three real fixture games', () => {
    // Checked by hand against the saved labels and scores (2026-12-07):
    // LAGvRNey: ni5hu's only Blunder (84...c3) comes from 0.18 expected points: none.
    // HKl8S22m (bullet, 60 s): 2.Nf3 Mistake from 0.55, 6.f3 Blunder from 0.40, 14.Bc3 Mistake
    //   from 0.44 with 16 s left (not under 10 s); 24.Qxe6+ (0.20) and 28.h4 (0.02) are left out.
    // f6WkG3uO (blitz, 180 s): 8.Bh4 and 17.e5, Mistakes from 0.44.
    const puzzles = findStudyPuzzles(['LAGvRNey', 'HKl8S22m', 'f6WkG3uO'].map(fixture));
    expect(puzzles.map((p) => [p.id, p.category, p.label, p.lowTime])).toEqual([
      ['lichess:f6WkG3uO#15', 'opening', 'mistake', false],
      ['lichess:f6WkG3uO#33', 'middlegame', 'mistake', false],
      ['lichess:HKl8S22m#3', 'opening', 'mistake', false],
      ['lichess:HKl8S22m#11', 'opening', 'blunder', false],
      ['lichess:HKl8S22m#27', 'middlegame', 'mistake', false],
    ]);
  });
});

// R4 Task 5: the puzzles of one game are kept in an index; the list is ordered across games after.
describe('studyPuzzlesOf and orderStudyPuzzles', () => {
  it('findStudyPuzzles equals orderStudyPuzzles of studyPuzzlesOf, on the fixtures', () => {
    const sources = ['LAGvRNey', 'HKl8S22m', 'f6WkG3uO'].map(fixture);
    const split = orderStudyPuzzles(sources.flatMap(studyPuzzlesOf));
    expect(split).toEqual(findStudyPuzzles(sources));
    expect(split).toHaveLength(5);
  });

  it('orders the same whatever order the games come in', () => {
    const sources = ['f6WkG3uO', 'LAGvRNey', 'HKl8S22m'].map(fixture);
    const reversed = [...sources].reverse().flatMap(studyPuzzlesOf);
    expect(orderStudyPuzzles(reversed)).toEqual(findStudyPuzzles(sources));
  });

  it('one game of older rules has no puzzles', () => {
    const old = fixture('HKl8S22m');
    expect(studyPuzzlesOf({ ...old, analysis: { ...old.analysis, rulesVersion: 1 } })).toEqual([]);
  });

  it('does not change the list it is given', () => {
    const puzzles = studyPuzzlesOf(fixture('HKl8S22m'));
    const copy = [...puzzles].reverse();
    const before = [...copy];
    orderStudyPuzzles(copy);
    expect(copy).toEqual(before);
  });
});

describe('lowTimeBefore', () => {
  const clocks = (values: (number | null)[], initialSeconds: number | null) =>
    source(
      values.map((clock) => ({ category: 'good', before: 0, clock })),
      { initialSeconds, timeClass: initialSeconds === null ? 'daily' : 'blitz' },
    ).game;

  it("uses the mover's clock after their previous move", () => {
    // White had 5 of 180 s left after ply 1: under max(10, 18) at ply 3.
    const game = clocks([5, 170, 4], 180);
    expect(lowTimeBefore(game, 3)).toBe(true);
    expect(lowTimeBefore(game, 2)).toBe(false);
  });

  it('a first move starts from the initial time', () => {
    expect(lowTimeBefore(clocks([170, 170], 180), 1)).toBe(false);
    expect(lowTimeBefore(clocks([5, 5], 8), 1)).toBe(true);
  });

  it('the line is 10 s, or 10% of a longer initial time', () => {
    expect(lowTimeBefore(clocks([9, 50, 9], 60), 3)).toBe(true);
    expect(lowTimeBefore(clocks([10, 50, 10], 60), 3)).toBe(false);
    expect(lowTimeBefore(clocks([59, 600, 59], 600), 3)).toBe(true);
    expect(lowTimeBefore(clocks([60, 600, 60], 600), 3)).toBe(false);
  });

  it('unknown clocks are not low time', () => {
    expect(lowTimeBefore(clocks([null, null, null], 180), 3)).toBe(false);
    expect(lowTimeBefore(clocks([5, 5, 5], null), 3)).toBe(false);
  });
});
