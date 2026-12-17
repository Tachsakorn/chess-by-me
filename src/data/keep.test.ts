import { describe, expect, it } from 'vitest';
import { BACKGROUND_KEEP, KEEP_PER_ACCOUNT, gamesToDrop } from './keep';

const game = (id: string, playedAt: string | null) => ({ id, playedAt });

// Fable review A6-02: each account keeps its newest games; an analysed game is never dropped.
describe('gamesToDrop', () => {
  it('drops nothing up to the limit', () => {
    const rows = [game('a', '2026-11-01T00:00:00Z'), game('b', '2026-11-02T00:00:00Z')];
    expect(gamesToDrop(rows, new Set(), 2)).toEqual([]);
  });

  it('drops the oldest games beyond the limit, whatever order they come in', () => {
    const rows = [
      game('old', '2026-01-01T00:00:00Z'),
      game('new', '2026-11-01T00:00:00Z'),
      game('mid', '2026-06-01T00:00:00Z'),
    ];
    expect(gamesToDrop(rows, new Set(), 1).sort()).toEqual(['mid', 'old']);
  });

  it('never drops an analysed game, and does not keep a newer one in its place', () => {
    const rows = [
      game('new', '2026-11-01T00:00:00Z'),
      game('mid', '2026-06-01T00:00:00Z'),
      game('old', '2026-01-01T00:00:00Z'),
    ];
    // "new" fills the one place; "old" is analysed and stays on top of that.
    expect(gamesToDrop(rows, new Set(['old']), 1)).toEqual(['mid']);
  });

  it('drops a game with no date before any dated one', () => {
    const rows = [game('dated', '2020-01-01T00:00:00Z'), game('undated', null)];
    expect(gamesToDrop(rows, new Set(), 1)).toEqual(['undated']);
  });

  it('keeps 200 games per account', () => {
    expect(KEEP_PER_ACCOUNT).toBe(200);
  });

  it('keeps 400 background-analysed games per account (R4 decision 3)', () => {
    expect(BACKGROUND_KEEP).toBe(400);
  });
});

// R4 Task 4: games the background analysed have their own cap; the reader's own are kept as today.
describe('gamesToDrop with background-analysed games', () => {
  /** Game `i` played `i` hours after the first: a higher number is newer. */
  const nth = (prefix: string, i: number) =>
    game(`${prefix}${i}`, new Date(Date.UTC(2026, 0, 1) + i * 3_600_000).toISOString());
  const background = (n: number) => Array.from({ length: n }, (_, i) => nth('bg', i));
  const ids = (rows: readonly { id: string }[]) => new Set(rows.map((row) => row.id));

  it('drops the oldest background-analysed games beyond the cap', () => {
    const rows = background(450);
    const drop = gamesToDrop(rows, new Set(), 200, { ids: ids(rows), cap: 400 });
    expect(drop.sort()).toEqual(Array.from({ length: 50 }, (_, i) => `bg${i}`).sort());
  });

  it('never drops one the reader opened, and it takes no place', () => {
    const rows = background(450);
    // bg3, among the oldest 50, was opened (a progress entry): kept, so 49 go.
    const drop = gamesToDrop(rows, new Set(['bg3']), 200, { ids: ids(rows), cap: 400 });
    expect(drop).not.toContain('bg3');
    expect(drop).toHaveLength(49);
    // bg3 takes no place: 400 others stay, so bg0..bg49 without bg3 go.
    expect(drop).toContain('bg49');
    expect(drop).not.toContain('bg50');
  });

  it('never drops a game analysed by hand', () => {
    const rows = [...background(401), nth('hand', -5)];
    const drop = gamesToDrop(rows, new Set(['hand-5']), 0, {
      ids: ids(background(401)),
      cap: 400,
    });
    expect(drop).toEqual(['bg0']);
  });

  it('counts unanalysed and background-analysed games apart', () => {
    const unanalysed = Array.from({ length: 3 }, (_, i) => nth('new', 1000 + i));
    const rows = [...background(5), ...unanalysed];
    const drop = gamesToDrop(rows, new Set(), 2, { ids: ids(background(5)), cap: 4 });
    // The oldest unanalysed game beyond 2, and the oldest background one beyond 4.
    expect(drop.sort()).toEqual(['bg0', 'new1000']);
  });

  it('without the background list, background games are kept as analysed ones are today', () => {
    const rows = background(450);
    expect(gamesToDrop(rows, ids(rows), 200)).toEqual([]);
  });
});
