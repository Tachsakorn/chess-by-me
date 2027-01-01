import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { createGate } from './http';

// Reading a PGN is what costs time here (about 20 ms a game), so the tests use few games and count
// the PGNs read: 60 games took over a second alone, and passed the 5 s limit on a busy machine.
const parse = vi.hoisted(() => ({ calls: 0 }));
vi.mock('./pgn', async (original) => {
  const actual = await original<typeof import('./pgn')>();
  return {
    ...actual,
    gameFromPgn: (...args: Parameters<typeof actual.gameFromPgn>) => {
      parse.calls += 1;
      return actual.gameFromPgn(...args);
    },
  };
});
const { fetchChessComMonth } = await import('./chesscom');

// R4 Task 9: one archive month of a player's older games for the back-fill.
type Raw = Record<string, unknown> & { uuid: string; end_time: number };
const fixture = JSON.parse(
  readFileSync(
    fileURLToPath(new URL('./__fixtures__/chesscom-month.json', import.meta.url)),
    'utf8',
  ),
) as { games: Raw[] };

const BASE = 'https://api.chess.com/pub/player/hikaru/games';
const LIST = `${BASE}/archives`;
const at = (month: string) => `${BASE}/${month}`;
const ARCHIVES = ['2025/10', '2025/11', '2026/01'].map(at);

/** `count` standard games made from the fixture's, each with its own id and end time. */
function games(count: number): Raw[] {
  return Array.from({ length: count }, (_, i) => ({
    ...fixture.games[i % fixture.games.length]!,
    uuid: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    end_time: 1_760_000_000 + i * 60,
  }));
}

function stub(routes: Record<string, unknown>) {
  const calls: string[] = [];
  const fetchStub = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    const route = routes[url];
    if (route === undefined) throw new Error(`unexpected request ${url}`);
    if (typeof route === 'number') return new Response('x', { status: route });
    return new Response(JSON.stringify(route), { status: 200 });
  }) as typeof fetch;
  return { fetch: fetchStub, calls, gate: createGate() };
}

const want = { month: '2025/12', notBefore: '2025/10', max: 50, known: new Set<string>() };

describe('fetchChessComMonth', () => {
  it('reads the newest archive month at or before the one asked for', async () => {
    const s = stub({ [LIST]: { archives: ARCHIVES }, [at('2025/11')]: { games: games(3) } });
    const got = await fetchChessComMonth('Hikaru', want, s);
    expect(s.calls).toEqual([LIST, at('2025/11')]);
    expect(got).toMatchObject({ ok: true, month: '2025/11', olderLeft: true, archives: ARCHIVES });
    if (got.ok) expect(got.games).toHaveLength(3);
  });

  it('no older month left when the one before is before notBefore', async () => {
    const s = stub({ [LIST]: { archives: ARCHIVES }, [at('2025/11')]: { games: games(1) } });
    const got = await fetchChessComMonth('hikaru', { ...want, notBefore: '2025/11' }, s);
    expect(got).toMatchObject({ ok: true, month: '2025/11', olderLeft: false });
  });

  it('no month in range: nothing read, nothing left', async () => {
    const s = stub({ [LIST]: { archives: ARCHIVES } });
    const got = await fetchChessComMonth(
      'hikaru',
      { ...want, month: '2025/09', notBefore: '2025/09' },
      s,
    );
    expect(s.calls).toEqual([LIST]);
    expect(got).toEqual({ ok: true, games: [], month: null, olderLeft: false, archives: ARCHIVES });
  });

  it('leaves out games stored already and variants, newest first, at most max', async () => {
    const month = [...games(6), { ...games(7)[6]!, rules: 'chess960' }];
    const known = new Set([`chesscom:${month[5]!.uuid}`]);
    const s = stub({ [LIST]: { archives: ARCHIVES }, [at('2025/11')]: { games: month } });
    parse.calls = 0;
    const got = await fetchChessComMonth('hikaru', { ...want, known, max: 3 }, s);
    if (!got.ok) throw new Error('failed');
    expect(got.games.map((game) => game.id)).toEqual(
      [4, 3, 2].map((i) => `chesscom:${month[i]!.uuid}`),
    );
    // The month's other games are not read: a busy month holds hundreds.
    expect(parse.calls).toBe(3);
  });

  it('uses the archive list it is given instead of reading it again', async () => {
    const s = stub({ [at('2025/11')]: { games: [] } });
    const got = await fetchChessComMonth('hikaru', { ...want, archives: ARCHIVES }, s);
    expect(s.calls).toEqual([at('2025/11')]);
    expect(got).toMatchObject({ ok: true, month: '2025/11', games: [] });
  });

  it('a 429 on the month is rate-limited, with no retry', async () => {
    const s = stub({ [LIST]: { archives: ARCHIVES }, [at('2025/11')]: 429 });
    const got = await fetchChessComMonth('hikaru', want, s);
    expect(s.calls).toEqual([LIST, at('2025/11')]);
    expect(got).toMatchObject({
      ok: false,
      result: { ok: false, error: { code: 'rate-limited' } },
    });
  });
});
