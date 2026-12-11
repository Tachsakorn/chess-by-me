import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameRecord } from '@/contract';

// The device storage: what the test sets up, and a save that can be made to fail.
const saved = {
  accounts: { lichess: 'someone', chesscom: null, primary: 'lichess' as const },
  putGames: vi.fn<(games: readonly GameRecord[], owner: string | null) => Promise<void>>(),
};

vi.mock('@/data/local', () => ({
  ownerKey: (source: string, username: string) => `${source}:${username}`,
  onWriteFailure: () => () => {},
  local: {
    getAccounts: async () => saved.accounts,
    listGames: async () => [],
    listOtherGames: async () => [],
    listSummaries: async () => [],
    getProgress: async () => ({}),
    getRatings: async () => null,
    setRatings: async () => {},
    getImportSummary: async () => null,
    setImportSummary: async () => {},
    keptCount: async () => 0,
    knownGameIds: async () => [],
    putGames: (games: readonly GameRecord[], owner: string | null) => saved.putGames(games, owner),
    trimOwner: async () => {},
    addChessComMonths: async () => {},
    getChessComMonths: async () => [],
    repairDates: async () => {},
    setAccounts: async () => {},
  },
}));

const fetchLichessAccount = vi.fn();
vi.mock('@/data/lichess', () => ({
  fetchLichessAccount: (...args: unknown[]) => fetchLichessAccount(...args),
}));
vi.mock('@/data/chesscom', () => ({ fetchChessComRecent: vi.fn() }));
vi.mock('@/data/importSummary', () => ({
  mergeLichess: () => ({ olderNotRead: true }),
  mergeChessCom: () => ({ olderNotRead: true }),
}));
vi.mock('@/data/ratings', () => ({
  checkAccount: vi.fn(),
  fetchRatings: async () => ({ ok: false, error: { code: 'network' } }),
}));
vi.mock('./queuedGames', () => ({ queuedGames: () => [] }));

const { useApp } = await import('./appStore');

const game = { id: 'lichess:abc', playedAt: '2026-12-01T10:00:00Z' } as unknown as GameRecord;

describe('refreshFromSite when saving fails (code review 2026-12-09, #1)', () => {
  beforeEach(() => {
    fetchLichessAccount.mockReset();
    fetchLichessAccount.mockResolvedValue({ result: { ok: true, games: [game] }, report: {} });
    saved.putGames.mockReset();
    useApp.getState().stopUpdates();
    useApp.setState({ accounts: saved.accounts });
  });

  it('ends as failed instead of staying on loading, and a later update runs again', async () => {
    saved.putGames.mockRejectedValue(
      Object.assign(new Error('full'), { name: 'QuotaExceededError' }),
    );

    await expect(useApp.getState().refreshFromSite()).resolves.toBeUndefined();
    expect(useApp.getState().refresh).toBe('failed');
    expect(useApp.getState().failed).toEqual(['lichess']);
    expect(useApp.getState().importProgress).toEqual({});

    // Retry: the update reaches the site again rather than being refused as still running.
    saved.putGames.mockResolvedValue(undefined);
    await useApp.getState().refreshFromSite();
    expect(fetchLichessAccount).toHaveBeenCalledTimes(2);
  });

  it('ends as failed when the site request itself throws', async () => {
    fetchLichessAccount.mockRejectedValue(new TypeError('Failed to fetch'));

    await useApp.getState().refreshFromSite();
    expect(useApp.getState().refresh).toBe('failed');
    expect(useApp.getState().failed).toEqual(['lichess']);
  });
});
