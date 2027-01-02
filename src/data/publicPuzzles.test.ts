import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  loadPublicPuzzles,
  parsePublicSet,
  PUBLIC_FETCH_TIMEOUT_MS,
  PUBLIC_PER_TOPIC,
  PUBLIC_SET_VERSION,
  type PublicDeps,
} from './publicPuzzles';

const FEN = 'Q1b2r1k/p2np2p/5bp1/q7/5P2/4B3/PPP3PP/2KR1B1R w - - 1 17';

/** A whole file of one topic; `first` names its first puzzle, to tell two files apart. */
function file(topic = 'opening', version = PUBLIC_SET_VERSION, first = 'p0'): unknown {
  const puzzles = Array.from({ length: PUBLIC_PER_TOPIC }, (_, i) => [
    i === 0 ? first : `p${i}`,
    FEN,
    'd1d7 a5e1 d7d1 e1e3',
    600 + i,
  ]);
  return { version, topic, puzzles };
}

function deps(over: Partial<PublicDeps> = {}) {
  return {
    read: vi.fn<PublicDeps['read']>(over.read ?? (async () => undefined)),
    keep: vi.fn<PublicDeps['keep']>(over.keep ?? (async () => {})),
    fetchFile: vi.fn<PublicDeps['fetchFile']>(over.fetchFile ?? (async () => file())),
  };
}

describe('parsePublicSet', () => {
  it('reads the rows as puzzles, the moves apart', () => {
    const puzzles = parsePublicSet(file(), 'opening');
    expect(puzzles).toHaveLength(PUBLIC_PER_TOPIC);
    expect(puzzles![0]).toEqual({
      id: 'p0',
      topic: 'opening',
      fen: FEN,
      moves: ['d1d7', 'a5e1', 'd7d1', 'e1e3'],
      rating: 600,
    });
  });

  const withRow = (row: unknown) => {
    const whole = file() as { puzzles: unknown[] };
    whole.puzzles[7] = row;
    return whole;
  };
  it.each([
    ['nothing', undefined],
    ['null', null],
    ['an empty object', {}],
    ['another topic', file('endgame')],
    ['no version', { ...(file() as object), version: undefined }],
    ['no puzzles', { ...(file() as object), puzzles: [] }],
    ['a file cut short', { ...(file() as object), puzzles: [['p0', FEN, 'd1d7 a5e1', 900]] }],
    ['a row without moves', withRow(['p7', FEN])],
    ['a row with only the move of the opponent', withRow(['p7', FEN, 'd1d7', 900])],
    ['a row that is no row', withRow(null)],
    ['a rating that is no number', withRow(['p7', FEN, 'd1d7 a5e1', '900'])],
  ])('refuses %s', (_name, value) => {
    expect(parsePublicSet(value, 'opening')).toBeNull();
  });
});

describe('loadPublicPuzzles', () => {
  it('fetches the topic once when nothing is kept, and keeps it', async () => {
    const d = deps();
    const got = await loadPublicPuzzles('opening', d);
    expect(got.ok && got.puzzles).toHaveLength(PUBLIC_PER_TOPIC);
    expect(d.fetchFile.mock.calls).toEqual([['opening']]);
    expect(d.keep.mock.calls).toEqual([['opening', file()]]);
  });

  it('fetches nothing when a good copy is kept', async () => {
    const d = deps({ read: async () => file('opening', PUBLIC_SET_VERSION, 'kept') });
    const got = await loadPublicPuzzles('opening', d);
    expect(got.ok && got.puzzles[0]!.id).toBe('kept');
    expect(d.fetchFile).not.toHaveBeenCalled();
    expect(d.keep).not.toHaveBeenCalled();
  });

  it.each([
    ['{}', {}],
    [
      'a row without moves',
      { version: PUBLIC_SET_VERSION, topic: 'opening', puzzles: [['x', FEN]] },
    ],
    ['another topic', file('endgame')],
  ])('fetches again and replaces a damaged copy: %s', async (_name, damaged) => {
    const d = deps({ read: async () => damaged });
    const got = await loadPublicPuzzles('opening', d);
    expect(got.ok).toBe(true);
    expect(d.keep.mock.calls).toEqual([['opening', file()]]);
  });

  it('replaces a copy of an older version', async () => {
    const d = deps({ read: async () => file('opening', PUBLIC_SET_VERSION - 1, 'old') });
    const got = await loadPublicPuzzles('opening', d);
    expect(got.ok && got.puzzles[0]!.id).toBe('p0');
    expect(d.keep).toHaveBeenCalledOnce();
  });

  it('uses the older copy when the new one cannot be fetched', async () => {
    const d = deps({
      read: async () => file('opening', PUBLIC_SET_VERSION - 1, 'old'),
      fetchFile: async () => Promise.reject(new TypeError('offline')),
    });
    const got = await loadPublicPuzzles('opening', d);
    expect(got.ok && got.puzzles[0]!.id).toBe('old');
    expect(d.keep).not.toHaveBeenCalled();
  });

  it('says so when nothing is kept and the fetch fails, and fetches again the next time', async () => {
    const d = deps();
    d.fetchFile.mockRejectedValueOnce(new TypeError('offline'));
    expect(await loadPublicPuzzles('opening', d)).toEqual({ ok: false });
    expect((await loadPublicPuzzles('opening', d)).ok).toBe(true);
    expect(d.fetchFile).toHaveBeenCalledTimes(2);
  });

  it('does not keep or give a fetched file that is damaged', async () => {
    const d = deps({ fetchFile: async () => ({}) });
    expect(await loadPublicPuzzles('opening', d)).toEqual({ ok: false });
    expect(d.keep).not.toHaveBeenCalled();
  });

  it('still gives the puzzles when the device is too full to keep them', async () => {
    const d = deps({ keep: async () => Promise.reject(new Error('QuotaExceededError')) });
    expect((await loadPublicPuzzles('opening', d)).ok).toBe(true);
  });

  it('still gives the puzzles when the storage cannot be read', async () => {
    const d = deps({ read: async () => Promise.reject(new Error('blocked')) });
    expect((await loadPublicPuzzles('opening', d)).ok).toBe(true);
  });

  it('two askers at the same moment share one fetch; a later one may fetch again', async () => {
    let answer: (value: unknown) => void = () => {};
    const d = deps({ fetchFile: () => new Promise((resolve) => (answer = resolve)) });
    const both = Promise.all([loadPublicPuzzles('opening', d), loadPublicPuzzles('opening', d)]);
    await vi.waitFor(() => expect(d.fetchFile).toHaveBeenCalled());
    answer({});
    expect(await both).toEqual([{ ok: false }, { ok: false }]);
    expect(d.fetchFile).toHaveBeenCalledTimes(1);
    const later = loadPublicPuzzles('opening', d);
    await vi.waitFor(() => expect(d.fetchFile).toHaveBeenCalledTimes(2));
    answer(file());
    expect((await later).ok).toBe(true);
  });
});

describe('the file from the app’s own site', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
  // Node has no IndexedDB, so nothing is kept here: every call fetches.
  const answer = (response: () => Response) => {
    const fetched = vi.fn<(url: string) => Promise<Response>>(async () => response());
    vi.stubGlobal('fetch', fetched);
    return fetched;
  };

  it('asks for the file of that topic only', async () => {
    const fetched = answer(() => Response.json(file('endgame')));
    expect((await loadPublicPuzzles('endgame')).ok).toBe(true);
    expect(fetched).toHaveBeenCalledOnce();
    expect(fetched.mock.calls[0]![0]).toMatch(/^\/.*endgame.*\.json/);
  });
  it('takes an error answer or a page as not fetched', async () => {
    answer(() => Response.json(file(), { status: 404 }));
    expect(await loadPublicPuzzles('opening')).toEqual({ ok: false });
    answer(() => new Response('<!doctype html>'));
    expect(await loadPublicPuzzles('opening')).toEqual({ ok: false });
  });

  it('gives up on a connection that never answers', async () => {
    vi.useFakeTimers();
    // As fetch does: it settles only when its signal is aborted.
    const hanging = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    vi.stubGlobal('fetch', hanging);
    const settled = vi.fn();
    void loadPublicPuzzles('opening').then(settled);
    await vi.advanceTimersByTimeAsync(PUBLIC_FETCH_TIMEOUT_MS - 1);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(settled).toHaveBeenCalledExactlyOnceWith({ ok: false });
  });
});
