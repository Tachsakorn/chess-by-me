// Import depth for Lichess (docs/import-depth-plan.md 4.3): a new account asked for 50 games and a
// stored one only for games after the newest, so an account never reached 200. The fixture is 12
// recorded games of a public account; the stub serves them as Lichess does (since, until, max).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { fetchLichessAccount } from './lichess';

const recorded = readFileSync(
  fileURLToPath(new URL('./__fixtures__/lichess-depth.ndjson', import.meta.url)),
  'utf8',
)
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line) as { id: string; createdAt: number });
const at = (i: number) => recorded[i]!.createdAt; // 0 is the newest
const id = (i: number) => `lichess:${recorded[i]!.id}`;

function site(fail: number[] = []) {
  const calls: URLSearchParams[] = [];
  const fetchStub = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    calls.push(url.searchParams);
    if (fail.includes(calls.length)) return new Response('', { status: 500 });
    const since = Number(url.searchParams.get('since') ?? 0);
    const until = Number(url.searchParams.get('until') ?? Infinity);
    const max = Number(url.searchParams.get('max'));
    const body = recorded
      .filter((g) => g.createdAt >= since && g.createdAt <= until)
      .slice(0, max)
      .map((g) => JSON.stringify(g))
      .join('\n');
    return new Response(body, { status: 200 });
  }) as typeof fetch;
  return { fetch: fetchStub, calls };
}

describe('fetchLichessAccount (import depth)', () => {
  it('a new account asks for the target in one request, standard games only', async () => {
    const s = site();
    const r = await fetchLichessAccount('EricRosen', { fetch: s.fetch, target: 8 });
    expect(s.calls).toHaveLength(1);
    expect(s.calls[0]!.get('max')).toBe('8');
    expect(s.calls[0]!.get('perfType')).toBe(
      'ultraBullet,bullet,blitz,rapid,classical,correspondence',
    );
    expect(r.result.ok && r.result.games.map((g) => g.id)).toEqual(
      Array.from({ length: 8 }, (_, i) => id(i)),
    );
    expect(r.report).toEqual({ olderNotRead: true, variants: 0, unreadable: 0, failed: 0 });
  });

  it('asks for 200 by default and says when nothing older is left', async () => {
    const s = site();
    const r = await fetchLichessAccount('EricRosen', { fetch: s.fetch });
    expect(s.calls[0]!.get('max')).toBe('200');
    expect(r.result.ok && r.result.games).toHaveLength(12);
    expect(r.report.olderNotRead).toBe(false);
  });

  it('an account short of the target catches up, then fills back before its oldest game', async () => {
    // Stored: games 4 to 7. Lichess also sends game 4 again (since is its start time).
    const s = site();
    const r = await fetchLichessAccount('EricRosen', {
      fetch: s.fetch,
      since: at(4),
      oldest: at(7),
      stored: 4,
      known: new Set([4, 5, 6, 7].map(id)),
      target: 10,
    });
    expect(s.calls).toHaveLength(2);
    expect(s.calls[0]!.get('since')).toBe(String(at(4)));
    expect(s.calls[1]!.get('until')).toBe(String(at(7) - 1));
    expect(s.calls[1]!.get('max')).toBe('2'); // 10 - 4 stored - 4 new
    expect(s.calls[1]!.get('perfType')).not.toBeNull();
    expect(r.result.ok && r.result.games.map((g) => g.id)).toEqual([0, 1, 2, 3, 4, 8, 9].map(id));
    expect(r.report.olderNotRead).toBe(true);
  });

  it('a full account asks only for the games since its newest one', async () => {
    const s = site();
    const r = await fetchLichessAccount('EricRosen', {
      fetch: s.fetch,
      since: at(2),
      oldest: at(11),
      stored: 10,
      known: new Set(Array.from({ length: 10 }, (_, i) => id(i + 2))),
      target: 10,
    });
    expect(s.calls).toHaveLength(1);
    expect(r.result.ok && r.result.games.map((g) => g.id)).toEqual([0, 1, 2].map(id));
  });

  it('a failed back-fill keeps the new games and is counted', async () => {
    const s = site([2]);
    const r = await fetchLichessAccount('EricRosen', {
      fetch: s.fetch,
      since: at(4),
      oldest: at(7),
      stored: 4,
      known: new Set([4, 5, 6, 7].map(id)),
      target: 10,
    });
    expect(r.result.ok && r.result.games.map((g) => g.id)).toEqual([0, 1, 2, 3, 4].map(id));
    expect(r.report).toMatchObject({ failed: 1, olderNotRead: true });
  });

  it('a failed catch-up fails the update, so no gap is stored', async () => {
    const s = site([1]);
    const r = await fetchLichessAccount('EricRosen', {
      fetch: s.fetch,
      since: at(4),
      oldest: at(7),
      stored: 4,
      target: 10,
    });
    expect(r.result).toMatchObject({ ok: false, error: { code: 'source-unavailable' } });
    expect(s.calls).toHaveLength(1);
  });
});
