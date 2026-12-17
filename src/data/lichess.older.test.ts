import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createGate } from './http';
import { fetchLichessOlder } from './lichess';

// R4 Task 9: one page of a player's older games for the back-fill.
const lines = readFileSync(
  fileURLToPath(new URL('./__fixtures__/lichess-user.ndjson', import.meta.url)),
  'utf8',
)
  .trim()
  .split('\n');

function stub(status: number, body: string) {
  const calls: string[] = [];
  const fetchStub = (async (input: RequestInfo | URL) => {
    calls.push(String(input));
    return new Response(body, { status });
  }) as typeof fetch;
  return { fetch: fetchStub, calls, gate: createGate() };
}

const range = { until: 1_800_000_000_000, since: 1_700_000_000_000, max: 3 };

describe('fetchLichessOlder', () => {
  it('asks for one page between since and until, standard games only, by username alone', async () => {
    const s = stub(200, lines.slice(0, 2).join('\n'));
    await fetchLichessOlder(' EricRosen ', range, s);
    expect(s.calls).toHaveLength(1);
    const url = new URL(s.calls[0]!);
    expect(url.origin + url.pathname).toBe('https://lichess.org/api/games/user/EricRosen');
    expect(url.searchParams.get('until')).toBe(String(range.until));
    expect(url.searchParams.get('since')).toBe(String(range.since));
    expect(url.searchParams.get('max')).toBe('3');
    expect(url.searchParams.get('perfType')).toContain('blitz');
  });

  it('says the page was full when it holds `max` lines, and gives its oldest start', async () => {
    const page = lines.slice(0, 3);
    const s = stub(200, page.join('\n'));
    const got = await fetchLichessOlder('EricRosen', range, s);
    const starts = page.map((line) => (JSON.parse(line) as { createdAt: number }).createdAt);
    expect(got).toMatchObject({ ok: true, full: true, oldest: Math.min(...starts) });
    if (got.ok) expect(got.games.length).toBeGreaterThan(0);
  });

  it('a shorter page is not full', async () => {
    const got = await fetchLichessOlder('EricRosen', range, stub(200, lines[0]!));
    expect(got).toMatchObject({ ok: true, full: false });
  });

  it('counts a variant line for the oldest start', async () => {
    const variant = JSON.stringify({ id: 'v1', variant: 'chess960', createdAt: 5 });
    const got = await fetchLichessOlder('EricRosen', range, stub(200, `${lines[0]}\n${variant}`));
    expect(got).toMatchObject({ ok: true, oldest: 5 });
    if (got.ok) expect(got.games).toHaveLength(1);
  });

  it('an empty page: no games, not full, no oldest', async () => {
    const got = await fetchLichessOlder('EricRosen', range, stub(200, ''));
    expect(got).toEqual({ ok: true, games: [], full: false, oldest: null });
  });

  it('a 429 is rate-limited', async () => {
    const got = await fetchLichessOlder('EricRosen', range, stub(429, ''));
    expect(got).toMatchObject({
      ok: false,
      result: { ok: false, error: { code: 'rate-limited' } },
    });
  });

  it('sends nothing for a name that is not a username', async () => {
    const s = stub(200, '');
    const got = await fetchLichessOlder('a b', range, s);
    expect(s.calls).toEqual([]);
    expect(got.ok).toBe(false);
  });
});
