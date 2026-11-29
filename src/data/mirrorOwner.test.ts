import { describe, expect, it } from 'vitest';
import { mirrorEntriesOf } from './mirrorOwner';

const entry = (gameId: string, owner: string | null) => ({ gameId, owner, mode: 'serious' });

// Security audit 2026-11-29, S-01: disconnecting an account must also delete the Mirror games
// played against its mirror (their PGN names the account) and their entries in `mirrorGames`.
describe('mirrorEntriesOf', () => {
  it('names the games of the account and keeps every other entry as it was', () => {
    const mine = entry('g1', 'chesscom:erik');
    const other = entry('g2', 'lichess:anna');
    const level = entry('g3', null);
    const { gameIds, kept } = mirrorEntriesOf([mine, other, level], 'chesscom:erik');
    expect(gameIds).toEqual(['g1']);
    expect(kept).toEqual([other, level]);
  });

  it('never names a game of a level bot or of another account', () => {
    const entries = [entry('a', null), entry('b', 'lichess:erik'), entry('c', 'chesscom:erik2')];
    expect(mirrorEntriesOf(entries, 'chesscom:erik').gameIds).toEqual([]);
  });

  it('keeps entries it cannot read, and drops an unreadable one of the account', () => {
    const odd = [null, 'x', 42, { owner: 'chesscom:erik' }, { gameId: 7, owner: 'chesscom:erik' }];
    const { gameIds, kept } = mirrorEntriesOf(odd, 'chesscom:erik');
    expect(gameIds).toEqual([]);
    expect(kept).toEqual([null, 'x', 42]);
  });

  it('names a game once even when it has two entries', () => {
    const { gameIds, kept } = mirrorEntriesOf(
      [entry('g1', 'chesscom:erik'), entry('g1', 'chesscom:erik')],
      'chesscom:erik',
    );
    expect(gameIds).toEqual(['g1']);
    expect(kept).toEqual([]);
  });
});
