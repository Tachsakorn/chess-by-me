import { describe, expect, it } from 'vitest';
import { fetchChessComRecent } from './chesscom';
import { fetchChessComGame } from './chesscomGame';
import { fetchLichessAccount, fetchLichessGames } from './lichess';
import { parseGameLink } from './lookup';
import { checkAccount, fetchRatings } from './ratings';

// Security audit 2026-11-29, S-05: a name that is not a username never reaches an address.
const BAD = ['..', '.', 'a.b', 'a b'];

function spyFetch() {
  const calls: string[] = [];
  const doFetch = ((input: string) => {
    calls.push(String(input));
    return Promise.resolve(new Response('{}', { status: 200 }));
  }) as unknown as typeof fetch;
  return { calls, doFetch };
}

describe('a bad username sends nothing', () => {
  it.each(BAD)('Lichess games and account: %j', async (name) => {
    const { calls, doFetch } = spyFetch();
    const games = await fetchLichessGames(name, { fetch: doFetch });
    expect(games.ok === false && games.error.code).toBe('user-not-found');
    const account = await fetchLichessAccount(name, { fetch: doFetch });
    expect(account.result.ok === false && account.result.error.code).toBe('user-not-found');
    expect(calls).toEqual([]);
  });

  it.each(BAD)('Chess.com recent games: %j', async (name) => {
    const { calls, doFetch } = spyFetch();
    const recent = await fetchChessComRecent(name, { fetch: doFetch });
    expect(recent.result.ok === false && recent.result.error.code).toBe('user-not-found');
    expect(calls).toEqual([]);
  });

  it.each(BAD)('a Chess.com game looked up through %j', async (name) => {
    const { calls, doFetch } = spyFetch();
    const result = await fetchChessComGame({ kind: 'live', id: '1' }, [name], { fetch: doFetch });
    expect(result.ok === false && result.error.code).toBe('user-not-found');
    expect(calls).toEqual([]);
  });

  it.each(BAD)('ratings and the account check: %j', async (name) => {
    const { calls, doFetch } = spyFetch();
    for (const source of ['lichess', 'chesscom'] as const) {
      const ratings = await fetchRatings(source, name, { fetch: doFetch });
      expect(ratings.ok === false && ratings.error.code).toBe('user-not-found');
      const account = await checkAccount(source, name, { fetch: doFetch });
      expect(account.ok === false && account.error.code).toBe('user-not-found');
    }
    expect(calls).toEqual([]);
  });

  it('a good name in the same list is still searched', async () => {
    const { calls, doFetch } = spyFetch();
    await fetchChessComGame({ kind: 'live', id: '1' }, ['..', 'erik'], { fetch: doFetch });
    expect(calls).toEqual(['https://api.chess.com/pub/player/erik/games/archives']);
  });
});

describe('a game link with a bad ?username=', () => {
  it('keeps the game and drops the name', () => {
    expect(parseGameLink('https://www.chess.com/game/live/123?username=..')).toEqual({
      source: 'chesscom',
      id: '123',
      kind: 'live',
      username: null,
    });
    expect(parseGameLink('https://www.chess.com/game/live/123?username=erik')).toMatchObject({
      username: 'erik',
    });
  });
});
