// Import depth (docs/import-depth-plan.md): a friend's account with 607 rapid games showed "Built
// from 15 games" because the first connect read two months. The walk now goes back until the
// account holds 200 games. The fixture is that account's whole archive, anonymised.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { archiveClosed, fetchChessComRecent, type ChessComGame } from './chesscom';

interface Fixture {
  archives: string[];
  months: Record<string, ChessComGame[]>;
}
const fixture = JSON.parse(
  readFileSync(
    fileURLToPath(new URL('./__fixtures__/chesscom-depth.json', import.meta.url)),
    'utf8',
  ),
) as Fixture;
const LIST = 'https://api.chess.com/pub/player/friend/games/archives';
const NOW = Date.UTC(2026, 10, 28); // the day it was recorded
const monthOf = (url: string) => url.slice(-7);
const urlOf = (month: string) => fixture.archives.find((url) => monthOf(url) === month)!;
const idsOf = (games: ChessComGame[]) =>
  games.filter((g) => g.rules === 'chess').map((g) => `chesscom:${g.uuid}`);

type Answer = number | 'throw';
function site(options: { answers?: Record<string, Answer[]>; extra?: Fixture } = {}) {
  const data = options.extra ?? fixture;
  const calls: string[] = [];
  const left = new Map(Object.entries(options.answers ?? {}).map(([k, v]) => [k, [...v]]));
  const fetchStub = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    const status = left.get(url)?.shift();
    if (status === 'throw') throw new TypeError('Failed to fetch');
    if (status !== undefined) return new Response('x', { status });
    if (url === LIST) return new Response(JSON.stringify({ archives: data.archives }));
    const games = data.months[monthOf(url)];
    if (!games) throw new Error(`unexpected request ${url}`);
    return new Response(JSON.stringify({ games }));
  }) as typeof fetch;
  const months = () => calls.filter((url) => url !== LIST).map(monthOf);
  return { fetch: fetchStub, calls, months };
}
const base = { now: NOW, retryDelayMs: 0 };

describe('fetchChessComRecent walking back (import depth)', () => {
  it('first connect: reads back nine months to reach 200 standard games, not two', async () => {
    const s = site();
    const progress: number[] = [];
    const r = await fetchChessComRecent('friend', {
      ...base,
      fetch: s.fetch,
      onProgress: (p) => progress.push(p.games),
    });
    expect(s.months()).toEqual([
      '2026/11',
      '2026/10',
      '2026/06',
      '2026/05',
      '2026/04',
      '2026/03',
      '2026/02',
      '2026/01',
      '2025/12',
    ]);
    expect(r.result.ok && r.result.games.length).toBe(233); // the store keeps the newest 200
    expect(r.report).toEqual({
      monthsRead: 9,
      olderNotRead: true,
      variants: 9,
      unreadable: 0,
      failedMonths: [],
      variantsByMonth: { '2026/11': 2, '2026/10': 2, '2026/05': 2, '2026/02': 2, '2025/12': 1 },
    });
    expect(progress).toEqual([13, 15, 19, 36, 38, 48, 69, 99, 233]);
    expect(r.closed).toEqual(s.calls.slice(2).filter((url) => archiveClosed(url, NOW)));
  });

  it('the account stuck at 15 games fills up on its next update, skipping the stored month', async () => {
    const s = site();
    const known = new Set([
      ...idsOf(fixture.months['2026/11']!),
      ...idsOf(fixture.months['2026/10']!),
    ]);
    expect(known.size).toBe(15);
    const r = await fetchChessComRecent('friend', {
      ...base,
      fetch: s.fetch,
      known,
      done: [urlOf('2026/10')],
    });
    expect(s.months()).toEqual([
      '2026/11',
      '2026/06',
      '2026/05',
      '2026/04',
      '2026/03',
      '2026/02',
      '2026/01',
      '2025/12',
    ]);
    expect(r.result.ok && r.result.games.length).toBe(233 - 15);
  });

  it('a full account reads only the newest month', async () => {
    const s = site();
    const first = await fetchChessComRecent('friend', { ...base, fetch: site().fetch });
    if (!first.result.ok) throw new Error('expected ok');
    const kept = first.result.games.slice(0, 200).map((g) => g.id);
    const r = await fetchChessComRecent('friend', {
      ...base,
      fetch: s.fetch,
      known: new Set(kept),
      done: first.closed,
    });
    expect(s.months()).toEqual(['2026/11']);
    expect(r.result).toEqual({ ok: true, games: [], skipped: 2 }); // its two odds-chess games
    expect(r.report.olderNotRead).toBe(true);
  });

  it('a full account with a new month of new games reads two months', async () => {
    const newMonth = 'https://api.chess.com/pub/player/friend/games/2026/12';
    const template = fixture.months['2026/11']!.find((g) => g.rules === 'chess')!;
    const fresh = [1, 2, 3].map((n) => ({
      ...template,
      uuid: `dec-${n}`,
      end_time: 1796000000 + n,
    }));
    const extra: Fixture = {
      archives: [...fixture.archives, newMonth],
      months: { ...fixture.months, '2026/12': fresh },
    };
    const kept = new Set(
      Object.values(fixture.months)
        .flat()
        .filter((g) => g.rules === 'chess')
        .sort((a, b) => (b.end_time ?? 0) - (a.end_time ?? 0))
        .slice(0, 200)
        .map((g) => `chesscom:${g.uuid}`),
    );
    const s = site({ extra });
    const r = await fetchChessComRecent('friend', {
      ...base,
      fetch: s.fetch,
      known: kept,
      now: Date.UTC(2026, 11, 20),
    });
    expect(s.months()).toEqual(['2026/12', '2026/11']);
    expect(r.result.ok && r.result.games.map((g) => g.id)).toEqual([
      'chesscom:dec-3',
      'chesscom:dec-2',
      'chesscom:dec-1',
    ]);
  });

  it('a busy month of 200+ games is enough on its own', async () => {
    const template = fixture.months['2026/11']!.find((g) => g.rules === 'chess')!;
    const busy = Array.from({ length: 250 }, (_, n) => ({ ...template, uuid: `b-${n}` }));
    const s = site({
      extra: { archives: fixture.archives, months: { ...fixture.months, '2026/11': busy } },
    });
    const r = await fetchChessComRecent('friend', { ...base, fetch: s.fetch });
    expect(s.months()).toEqual(['2026/11']);
    expect(r.result.ok && r.result.games.length).toBe(250);
  });

  it('a month that fails is retried once, then counted; the newer months read are kept', async () => {
    const jan = urlOf('2026/01');
    const s = site({ answers: { [jan]: [500, 'throw'] } });
    const r = await fetchChessComRecent('friend', { ...base, fetch: s.fetch });
    expect(s.months()).toEqual([
      '2026/11',
      '2026/10',
      '2026/06',
      '2026/05',
      '2026/04',
      '2026/03',
      '2026/02',
      '2026/01',
      '2026/01',
    ]);
    expect(r.result.ok && r.result.games.length).toBe(69);
    expect(r.report.failedMonths).toEqual([jan]);
    expect(r.report.olderNotRead).toBe(true);
    expect(r.closed).not.toContain(jan);
    expect(r.closed).toContain(urlOf('2026/02'));
  });

  it('a month that works on the retry is read as usual', async () => {
    const s = site({ answers: { [urlOf('2026/01')]: [503] } });
    const r = await fetchChessComRecent('friend', { ...base, fetch: s.fetch });
    expect(r.report.failedMonths).toEqual([]);
    expect(r.result.ok && r.result.games.length).toBe(233);
  });

  it('a 429 is not retried: the walk stops and the month is counted', async () => {
    const may = urlOf('2026/05');
    const s = site({ answers: { [may]: [429] } });
    const r = await fetchChessComRecent('friend', { ...base, fetch: s.fetch });
    expect(s.months()).toEqual(['2026/11', '2026/10', '2026/06', '2026/05']);
    expect(r.report.failedMonths).toEqual([may]);
    expect(r.result.ok && r.result.games.length).toBe(19);
  });

  it('when the newest month cannot be read at all, the update fails as before', async () => {
    const s = site({ answers: { [urlOf('2026/11')]: [500, 500] } });
    const r = await fetchChessComRecent('friend', { ...base, fetch: s.fetch });
    expect(r.result).toMatchObject({ ok: false, error: { code: 'source-unavailable' } });
    expect(r.closed).toEqual([]);
    expect(r.report.failedMonths).toEqual([urlOf('2026/11')]);
  });

  it('reads every month of a small account and says nothing older is left', async () => {
    const s = site();
    const r = await fetchChessComRecent('friend', { ...base, fetch: s.fetch, target: 10_000 });
    expect(s.months()).toHaveLength(30);
    expect(r.result.ok && r.result.games.length).toBe(843);
    expect(r.report).toMatchObject({ monthsRead: 30, olderNotRead: false, variants: 13 });
  }, 30_000);
});
