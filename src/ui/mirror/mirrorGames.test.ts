import { describe, expect, it } from 'vitest';
import { parseMirrorGames } from './mirrorGames';

const before = {
  gameId: 'pgn:a',
  mode: 'serious',
  owner: 'chesscom:someone',
  level: null,
  userColor: 'white',
  outcome: 'loss',
  playedAt: '2026-11-28T09:47:18.000Z',
};

describe('parseMirrorGames', () => {
  it('keeps an entry saved before M6, without a bucket or a step', () => {
    expect(parseMirrorGames([before])).toEqual([before]);
  });

  it('keeps the bucket and the step of an M6 entry', () => {
    const entry = { ...before, bucket: 'blitz', step: -1 };
    expect(parseMirrorGames([entry])).toEqual([entry]);
  });

  it('drops a bucket or step it cannot read, so the game never counts, and keeps the game', () => {
    expect(parseMirrorGames([{ ...before, bucket: 'blitzz', step: 0 }])).toEqual([before]);
    expect(parseMirrorGames([{ ...before, bucket: 'blitz', step: 0.5 }])).toEqual([before]);
  });

  it('drops what is not a Mirror game', () => {
    expect(parseMirrorGames([null, 3, { ...before, mode: 'casual' }, { mode: 'serious' }])).toEqual(
      [],
    );
  });
});
