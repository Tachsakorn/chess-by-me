import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { winPercentFromCp } from '@/analysis/accuracy/winPercent';
import type { RawEval, SearchOptions } from '@/analysis/engine/uciEngine';
import { emptyBook } from './book';
import { fen4 } from './fen4';
import {
  complexityFactor,
  drawIndex,
  pickMove,
  solveTemperature,
  type BotModel,
  type PickContext,
  type PickerEngine,
  undoWeight,
  UNDO_WEIGHT,
} from './picker';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** A fake engine: answers the first search with `lines`, a searchmoves search with `others`. */
function fakeEngine(
  lines: Array<[string, number, string[]?]>,
  others: Array<[string, number, string[]?]> = [],
  /** The best line the engine gives in other positions (the replies the F3 guard asks for). */
  replies: Record<string, string[]> = {},
) {
  const calls: SearchOptions[] = [];
  const engine: PickerEngine = {
    evaluate(fen: string, _depth: number, _signal?: AbortSignal, options: SearchOptions = {}) {
      calls.push(options);
      const reply = replies[fen];
      if (reply) {
        return Promise.resolve({
          depth: 12,
          lines: [{ rank: 1, score: { kind: 'cp', value: 0 }, pv: reply }],
        } as RawEval);
      }
      const use = options.searchMoves ? others : lines;
      const result: RawEval = {
        depth: 12,
        lines: use.map(([uci, cp, pv], i) => ({
          rank: i + 1,
          score: { kind: 'cp', value: cp },
          pv: pv ?? [uci],
        })),
      };
      return Promise.resolve(result);
    },
  };
  return { engine, calls };
}

/** A random source that returns these values in turn, then 0.5. */
function sequence(...values: number[]) {
  let i = 0;
  return () => (i < values.length ? values[i++]! : 0.5);
}

function model(over: Partial<BotModel> = {}): BotModel {
  return {
    book: null,
    meanLoss: 2,
    blunderThreshold: 15,
    blunderRate: () => 0,
    blunderLosses: [20, 30, 40],
    maxLoss: 45,
    pieces: {},
    ...over,
  };
}

function ctx(over: Partial<PickContext>): PickContext {
  return {
    fen: START,
    ply: 0,
    clockSeconds: 300,
    lastMove: null,
    model: model(),
    engine: fakeEngine([['e2e4', 30]]).engine,
    random: sequence(),
    ...over,
  };
}

const QUIET = [
  ['e2e4', 30],
  ['d2d4', 25],
  ['g1f3', 20],
  ['c2c4', 15],
  ['b1c3', 5],
  ['g2g3', 0],
] as Array<[string, number]>;

describe('drawIndex and solveTemperature', () => {
  it('draws in proportion to the weights', () => {
    expect(drawIndex([1, 3], () => 0.2)).toBe(0);
    expect(drawIndex([1, 3], () => 0.3)).toBe(1);
  });

  it('finds the temperature whose expected loss is the target', () => {
    const losses = [0, 2, 5, 10];
    const t = solveTemperature(losses, 3);
    const weights = losses.map((l) => Math.exp(-l / t));
    const total = weights.reduce((a, b) => a + b, 0);
    const expected = weights.reduce((sum, w, i) => sum + (w / total) * losses[i]!, 0);
    expect(expected).toBeCloseTo(3, 3);
  });

  it('makes only-move positions likelier to go wrong, within 0.75-1.5', () => {
    expect(complexityFactor(0)).toBe(0.75);
    expect(complexityFactor(40)).toBe(1.5);
  });
});

describe('pickMove: book', () => {
  it('plays from the user book when it has enough weight here', async () => {
    const book = emptyBook();
    book.white[fen4(START)] = { d2d4: 5 };
    const pick = await pickMove(
      ctx({
        model: model({ book: { bucket: null, all: book } }),
        engine: fakeEngine(QUIET).engine,
        random: () => 0,
      }),
    );
    expect(pick).toMatchObject({
      uci: 'd2d4',
      san: 'd4',
      source: 'book',
      book: { count: 5, total: 5 },
    });
  });

  it('prefers the book of this kind of game and falls back to the whole book when it is thin', async () => {
    const all = emptyBook();
    all.white[fen4(START)] = { c2c4: 4 };
    const bucket = emptyBook();
    bucket.white[fen4(START)] = { d2d4: 1 };
    const pick = await pickMove(
      ctx({
        model: model({ book: { bucket, all } }),
        engine: fakeEngine(QUIET).engine,
        random: () => 0,
      }),
    );
    expect(pick.uci).toBe('c2c4');
  });

  it('ignores an illegal book move and goes to the engine below the threshold', async () => {
    const book = emptyBook();
    book.white[fen4(START)] = { e2e5: 10, d2d4: 1 };
    const pick = await pickMove(
      ctx({
        model: model({ book: { bucket: null, all: book } }),
        engine: fakeEngine(QUIET).engine,
      }),
    );
    expect(pick.source).toBe('engine-normal');
  });
});

describe('pickMove: engine', () => {
  it('plays a normal move among the lines that are not blunders', async () => {
    const lines: Array<[string, number]> = [...QUIET.slice(0, 5), ['f2f3', -330]];
    const { engine, calls } = fakeEngine(lines);
    for (const r of [0.01, 0.5, 0.99]) {
      const pick = await pickMove(ctx({ engine, random: sequence(0.99, r) }));
      expect(pick.source).toBe('engine-normal');
      expect(pick.uci).not.toBe('f2f3');
      expect(pick.loss!).toBeLessThanOrEqual(15);
    }
    expect(calls[0]).toMatchObject({ nodes: 100_000, latest: true, movetimeMs: 1200 });
  });

  it('blunders with a line in the user range when the roll says so', async () => {
    const lines: Array<[string, number]> = [...QUIET.slice(0, 5), ['f2f3', -330]];
    const pick = await pickMove(
      ctx({
        model: model({ blunderRate: () => 1 }),
        engine: fakeEngine(lines).engine,
        random: sequence(0),
      }),
    );
    expect(pick.source).toBe('engine-blunder');
    expect(pick.uci).toBe('f2f3');
    expect(pick.loss).toBeCloseTo(winPercentFromCp(30) - winPercentFromCp(-330));
  });

  it('searches human-looking other moves when the six lines hold no blunder', async () => {
    const { engine, calls } = fakeEngine(QUIET, [
      ['h2h4', -330],
      ['a2a4', 0],
    ]);
    const pick = await pickMove(
      ctx({ model: model({ blunderRate: () => 1 }), engine, random: sequence(0) }),
    );
    expect(calls[1]).toMatchObject({ nodes: 20_000, latest: true });
    expect(calls[1]!.searchMoves).toHaveLength(6);
    expect(calls[1]!.searchMoves).not.toContain('e2e4');
    expect(pick).toMatchObject({ uci: 'h2h4', source: 'engine-blunder' });
  });

  it('never gives away more than the user ever did (no free queen)', async () => {
    const { engine } = fakeEngine(QUIET, [['f2f3', -1000]]);
    const pick = await pickMove(
      ctx({ model: model({ blunderRate: () => 1, maxLoss: 40 }), engine, random: sequence(0) }),
    );
    expect(pick.source).toBe('engine-normal');
    expect(pick.uci).not.toBe('f2f3');
  });

  it('caps the blunder chance at 0.9 and reports it with the phase and clock', async () => {
    const pick = await pickMove(
      ctx({
        model: model({ blunderRate: () => 5 }),
        engine: fakeEngine(QUIET).engine,
        random: sequence(0.95),
        clockSeconds: 15,
      }),
    );
    expect(pick.blunderChance).toBe(0.9);
    expect(pick).toMatchObject({ phase: 'opening', clock: 'under20', source: 'engine-normal' });
  });
});

describe('no free material for a bot without blunders of its own (F3, owner 2026-11-27)', () => {
  // 1.c4 Nf6 2.Nc3 g6 3.h3 Bg7 4.d4 O-O: the owner's game, where Hikaru's mirror played 5.Ne4??.
  const HIKARU = 'rnbq1rk1/ppppppbp/5np1/8/2PP4/2N4P/PP2PPP1/R1BQKBNR w KQ - 1 5';
  const lines: Array<[string, number, string[]]> = [
    ['e2e4', 40, ['e2e4', 'd7d6', 'g1f3']],
    ['d4d5', 30, ['d4d5', 'd7d6']],
    ['c3e4', -330, ['c3e4', 'f6e4', 'g1f3']],
  ];
  const others: Array<[string, number, string[]]> = [['g2g4', -120, ['g2g4', 'd7d6', 'g1f3']]];
  const always = model({ blunderRate: () => 1, blunderLosses: [30, 40], maxLoss: 85 });
  const after = (uci: string) => {
    const chess = new Chess(HIKARU);
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4) });
    return chess.fen();
  };
  const replies = { [after('c3e4')]: ['f6e4', 'g1f3'], [after('g2g4')]: ['d7d6', 'g1f3'] };

  it('even without the rule, the quick look bars the free knight (plausible blunders)', async () => {
    const { engine } = fakeEngine(lines, others);
    const pick = await pickMove(
      ctx({ fen: HIKARU, ply: 8, model: always, engine, random: sequence(0, 0.1, 0) }),
    );
    // g4 (about 15 win%) is under the blunder line, so nothing is left: a normal move.
    expect(pick).toMatchObject({ uci: 'e2e4', source: 'engine-normal', owed: 1 });
  });

  it('with it, the knight is never given away; another blunder or a normal move instead', async () => {
    const guarded = { ...always, noFreeMaterial: () => true };
    for (const r of [0, 0.3, 0.6, 0.99]) {
      const { engine } = fakeEngine(lines, others, replies);
      const pick = await pickMove(
        ctx({ fen: HIKARU, ply: 8, model: guarded, engine, random: sequence(0, r, r, r) }),
      );
      expect(pick.uci).not.toBe('c3e4');
    }
  });

  it('uses the blunder sizes and cap of the phase when the model has them (F2)', async () => {
    const capped = { ...always, phaseLosses: { opening: { losses: [16, 18], cap: 20 } } };
    const { engine } = fakeEngine(lines, others);
    const pick = await pickMove(
      ctx({ fen: HIKARU, ply: 8, model: capped, engine, random: sequence(0, 0.1, 0) }),
    );
    // The knight (about 40 win%) is over the opening cap of 20: not a candidate.
    expect(pick.uci).not.toBe('c3e4');
  });
});

describe('plausible blunders only (owner, 2026-11-28)', () => {
  // 1.e4 e5 2.Nf3 Nc6 3.Bc4 h6 4.d3: 4...? White to move; Bxh6 gxh6 gives a bishop for a pawn.
  const BISHOP = 'r1bqkbnr/pppp1pp1/2n4p/4p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 4';
  const always = model({ blunderRate: () => 1, blunderLosses: [20, 30, 40], maxLoss: 60 });

  it('never blunders with a move a quick look sees giving material away', async () => {
    const lines: Array<[string, number]> = [
      ['e1g1', 40],
      ['b1c3', 35],
      ['c1h6', -250],
    ];
    for (const r of [0, 0.3, 0.6, 0.99]) {
      const { engine } = fakeEngine(lines, [['a2a4', -200]]);
      const pick = await pickMove(
        ctx({ fen: BISHOP, ply: 7, model: always, engine, random: sequence(0, r, r) }),
      );
      expect(pick.uci).not.toBe('c1h6');
    }
  });

  it('keeps a blunder that looks fine but loses deeper', async () => {
    // a2a4 loses 240 cp in the engine's eyes (say, to a fork next move) but gives nothing away
    // to captures: it stays a candidate.
    const { engine } = fakeEngine(
      [
        ['e1g1', 40],
        ['b1c3', 35],
        ['a2a4', -200],
      ],
      [],
    );
    const pick = await pickMove(
      ctx({ fen: BISHOP, ply: 7, model: always, engine, random: sequence(0, 0.5, 0.5) }),
    );
    expect(pick).toMatchObject({ uci: 'a2a4', source: 'engine-blunder' });
  });

  it('gives only moves that pass the quick look to the second search', async () => {
    const { engine, calls } = fakeEngine(
      [
        ['e1g1', 40],
        ['b1c3', 35],
      ],
      [['a2a4', -200]],
    );
    await pickMove(ctx({ fen: BISHOP, ply: 7, model: always, engine, random: sequence(0) }));
    const searched = calls[1]!.searchMoves!;
    expect(searched.length).toBeGreaterThan(0);
    // Captures come first by how human they look, but these give material away.
    expect(searched).not.toContain('c1h6');
    expect(searched).not.toContain('c4f7');
  });

  it('owes a blunder when a roll finds none, and makes it at a later move', async () => {
    const quiet = fakeEngine(QUIET).engine; // nothing in range, nothing in the second search
    const first = await pickMove(
      ctx({ model: model({ blunderRate: () => 0.5 }), engine: quiet, random: sequence(0) }),
    );
    expect(first).toMatchObject({ source: 'engine-normal', owed: 1 });

    // No roll this time (0.99), but the debt finds a plausible blunder.
    const lines: Array<[string, number]> = [...QUIET.slice(0, 5), ['f2f3', -330]];
    const second = await pickMove(
      ctx({
        model: model({ blunderRate: () => 0.5 }),
        engine: fakeEngine(lines).engine,
        random: sequence(0.99),
        owed: first.owed,
      }),
    );
    expect(second).toMatchObject({ uci: 'f2f3', source: 'engine-blunder', owed: 0 });
  });

  it('owes at most MAX_OWED blunders, and a roll that finds one keeps the debt', async () => {
    const quiet = fakeEngine(QUIET).engine;
    const missed = await pickMove(
      ctx({ model: model({ blunderRate: () => 1 }), engine: quiet, random: sequence(0), owed: 5 }),
    );
    expect(missed.owed).toBe(2);
    const lines: Array<[string, number]> = [...QUIET.slice(0, 5), ['f2f3', -330]];
    const made = await pickMove(
      ctx({
        model: model({ blunderRate: () => 1 }),
        engine: fakeEngine(lines).engine,
        random: sequence(0),
        owed: 1,
      }),
    );
    expect(made).toMatchObject({ source: 'engine-blunder', owed: 1 });
  });
});

describe('normal moves keep material, and rarely take a move back (owner, 2026-11-28)', () => {
  /** A seeded random source, the same each run. */
  const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  it('never gives a piece away as a normal move, even in a lost position', async () => {
    // Lost already (-8 pawns): win% is flat, so Bxh6 gxh6 costs almost nothing in win%.
    const BISHOP = 'r1bqkbnr/pppp1pp1/2n4p/4p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 4';
    const lines: Array<[string, number, string[]]> = [
      ['e1g1', -800, ['e1g1', 'g8f6', 'b1c3']],
      ['c1h6', -805, ['c1h6', 'g7h6', 'b1c3']],
      ['b1c3', -810, ['b1c3', 'g8f6', 'e1g1']],
    ];
    const { engine } = fakeEngine(lines);
    for (let seed = 1; seed <= 40; seed++) {
      const pick = await pickMove(ctx({ fen: BISHOP, ply: 7, engine, random: seeded(seed) }));
      expect(pick.uci).not.toBe('c1h6');
    }
  });

  it('still plays a sacrifice the engine thinks best', async () => {
    const BISHOP = 'r1bqkbnr/pppp1pp1/2n4p/4p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 4';
    const { engine } = fakeEngine([['c1h6', 50, ['c1h6', 'g7h6', 'd1d2']]]);
    const pick = await pickMove(ctx({ fen: BISHOP, ply: 7, engine }));
    expect(pick.uci).toBe('c1h6');
  });

  it('tells a move that goes straight back', () => {
    expect(undoWeight('f3g1', 'g1f3')).toBe(UNDO_WEIGHT);
    expect(undoWeight('f3e5', 'g1f3')).toBe(1);
    expect(undoWeight('f3g1', null)).toBe(1);
  });

  it('makes 3.Ng1 after 2.Nf3 rare, but not impossible', async () => {
    // 1.e4 e5 2.Nf3 c6: White to move. Ng1 loses a little, as the other lines do.
    const fen = 'rnbqkbnr/pp1p1ppp/2p5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3';
    const lines: Array<[string, number]> = [
      ['d2d4', 40],
      ['b1c3', 35],
      ['f1c4', 30],
      ['f3g1', 25],
    ];
    const count = async (own: string | null) => {
      let n = 0;
      for (let seed = 1; seed <= 120; seed++) {
        const { engine } = fakeEngine(lines);
        const pick = await pickMove(
          ctx({
            fen,
            ply: 4,
            engine,
            random: seeded(seed),
            ownLastMove: own,
            model: model({ meanLoss: 4 }),
          }),
        );
        if (pick.uci === 'f3g1') n += 1;
      }
      return n;
    };
    const free = await count(null);
    const back = await count('g1f3');
    expect(free).toBeGreaterThan(12);
    expect(back).toBeLessThan(free / 4);
    // 240 picks: half a second alone, but a busy full run once took it past the 5 s default.
  }, 30_000);
});
