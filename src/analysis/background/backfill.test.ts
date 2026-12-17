import { describe, expect, it } from 'vitest';
import type { GameRecord } from '@/contract';
import { EMPTY_BACKFILL, type BackfillCursor } from '@/data/local';
import {
  BACKFILL_MONTHS,
  BACKFILL_OPEN_PUZZLES,
  BACKFILL_PAGE,
  advanceBackfill,
  backfillLimit,
  backfillRequest,
  backfillStart,
  type BackfillAccount,
} from './backfill';

const NOW = Date.UTC(2026, 11, 14, 8); // 2026-12-14T08:00Z
const DAY = 86_400_000;
const LIMIT = Date.UTC(2025, 11, 14, 8);

const game = (id: string, playedAt: string | null) => ({ id, playedAt }) as unknown as GameRecord;
const cursor = (change: Partial<BackfillCursor> = {}): BackfillCursor => ({
  ...EMPTY_BACKFILL,
  ...change,
});
const lichess = (change: Partial<BackfillAccount> = {}): BackfillAccount => ({
  site: 'lichess',
  cursor: cursor(),
  start: NOW - 30 * DAY,
  stored: 200,
  ...change,
});
const chesscom = (change: Partial<BackfillAccount> = {}): BackfillAccount => ({
  ...lichess(),
  site: 'chesscom',
  ...change,
});
const ask = (accounts: BackfillAccount[], openPuzzles = 0, allAnalysed = true) =>
  backfillRequest({ accounts, openPuzzles, allAnalysed, now: NOW });

describe('back-fill limits (owner decision 4)', () => {
  it('asks when fewer than 20 puzzles are open, one page of 50, 12 months back', () => {
    expect(BACKFILL_OPEN_PUZZLES).toBe(20);
    expect(BACKFILL_PAGE).toBe(50);
    expect(BACKFILL_MONTHS).toBe(12);
  });
});

describe('backfillLimit', () => {
  it('is the same instant 12 calendar months before', () => {
    expect(backfillLimit(NOW)).toBe(LIMIT);
    expect(backfillLimit(Date.UTC(2026, 2, 31))).toBe(Date.UTC(2025, 2, 31));
  });
});

describe('backfillStart', () => {
  const games = [
    game('new', '2026-12-10T00:00:00Z'),
    game('bg', '2026-11-01T00:00:00Z'),
    game('opened-long-ago', '2025-01-01T00:00:00Z'),
    game('undated', null),
  ];

  it('is the oldest game the background analysed, not an older one the reader kept', () => {
    expect(backfillStart(games, new Set(['new', 'bg']))).toBe(Date.parse('2026-11-01T00:00:00Z'));
  });

  it('is the oldest dated game when the background analysed none', () => {
    expect(backfillStart(games, new Set())).toBe(Date.parse('2025-01-01T00:00:00Z'));
  });

  it('is null with no dated game', () => {
    expect(backfillStart([game('undated', null)], new Set())).toBeNull();
  });
});

describe('backfillRequest', () => {
  it('asks only when Study has fewer than 20 open puzzles', () => {
    expect(ask([lichess()], 20)).toBeNull();
    expect(ask([lichess()], 19)).not.toBeNull();
  });

  it('asks only once every game kept is analysed', () => {
    expect(ask([lichess()], 0, false)).toBeNull();
  });

  it('Lichess: the page before the start, back to 12 months, 50 games', () => {
    const start = NOW - 30 * DAY;
    expect(ask([lichess({ start })])).toEqual({
      index: 0,
      request: { site: 'lichess', until: start - 1, since: LIMIT, max: 50 },
    });
  });

  it('Lichess: goes on from the cursor', () => {
    const before = NOW - 60 * DAY;
    expect(ask([lichess({ cursor: cursor({ before }) })])?.request).toMatchObject({
      until: before - 1,
    });
  });

  it('nothing when the start is older than 12 months', () => {
    expect(ask([lichess({ start: LIMIT })])).toBeNull();
    expect(ask([lichess({ cursor: cursor({ before: LIMIT - DAY }) })])).toBeNull();
  });

  it('never past 400 games stored for the account', () => {
    expect(ask([lichess({ stored: 380 })])?.request).toMatchObject({ max: 20 });
    expect(ask([lichess({ stored: 400 })])).toBeNull();
  });

  it('nothing for an exhausted account, or one with no dated game', () => {
    expect(ask([lichess({ cursor: cursor({ exhausted: true }) })])).toBeNull();
    expect(ask([lichess({ start: null })])).toBeNull();
  });

  it('the second account once the first has nothing to ask', () => {
    const got = ask([lichess({ cursor: cursor({ exhausted: true }) }), chesscom()]);
    expect(got?.index).toBe(1);
    expect(got?.request.site).toBe('chesscom');
  });

  it('Chess.com: the month of the start first, then the month before the last one read', () => {
    const start = Date.UTC(2026, 10, 3);
    expect(ask([chesscom({ start })])?.request).toEqual({
      site: 'chesscom',
      month: '2026/11',
      notBefore: '2025/12',
      max: 50,
    });
    expect(ask([chesscom({ cursor: cursor({ month: '2026/01' }) })])?.request).toMatchObject({
      month: '2025/12',
    });
  });

  it('Chess.com: nothing before the month of the limit', () => {
    expect(ask([chesscom({ cursor: cursor({ month: '2025/12' }) })])).toBeNull();
  });
});

describe('advanceBackfill', () => {
  const stored = new Set(['a', 'b', 'x']);

  it('Lichess: a full page moves the cursor to its oldest game', () => {
    const next = advanceBackfill(
      cursor(),
      { site: 'lichess', stored: ['a', 'b'], oldest: 1000, full: true },
      stored,
    );
    expect(next).toEqual({ before: 1000, month: null, exhausted: false, added: ['a', 'b'] });
  });

  it('Lichess: a page that is not full, or empty, ends it', () => {
    const notFull = { site: 'lichess' as const, stored: [], oldest: 1000, full: false };
    expect(advanceBackfill(cursor(), notFull, stored).exhausted).toBe(true);
    const empty = { site: 'lichess' as const, stored: [], oldest: null, full: true };
    expect(advanceBackfill(cursor(), empty, stored).exhausted).toBe(true);
  });

  it('Chess.com: the month read is kept; no month, or none older, ends it', () => {
    const read = { site: 'chesscom' as const, stored: [], month: '2026/10', olderLeft: true };
    expect(advanceBackfill(cursor(), read, stored)).toMatchObject({
      month: '2026/10',
      exhausted: false,
    });
    expect(advanceBackfill(cursor(), { ...read, olderLeft: false }, stored).exhausted).toBe(true);
    expect(
      advanceBackfill(cursor({ month: '2026/11' }), { ...read, month: null }, stored),
    ).toMatchObject({ month: '2026/11', exhausted: true });
  });

  it('remembers the games it brought while they are stored', () => {
    const next = advanceBackfill(
      cursor({ added: ['x', 'gone'] }),
      { site: 'lichess', stored: ['a', 'x'], oldest: 1, full: true },
      stored,
    );
    expect(next.added).toEqual(['x', 'a']);
  });
});
