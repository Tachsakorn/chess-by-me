import { describe, expect, it } from 'vitest';
import { createWakeLock, type WakeLockApi } from './wakeLock';

function fakeApi(options: { fail?: boolean; slow?: boolean } = {}) {
  const log: string[] = [];
  let finish: () => void = () => {};
  const api: WakeLockApi = {
    request: (type) => {
      log.push(`request ${type}`);
      if (options.fail) return Promise.reject(new Error('NotAllowedError'));
      const sentinel = {
        release: () => {
          log.push('release');
          return Promise.resolve();
        },
      };
      if (!options.slow) return Promise.resolve(sentinel);
      return new Promise((resolve) => (finish = () => resolve(sentinel)));
    },
  };
  return { api, log, finish: () => finish() };
}

// Analyse games (owner, 2026-11-28): the screen stays on during a batch on a phone or a tablet.
describe('the screen wake lock of a batch', () => {
  it('asks for the screen on a phone or tablet and lets go when told', async () => {
    const { api, log } = fakeApi();
    const lock = createWakeLock(api, true);
    await lock.acquire();
    expect(log).toEqual(['request screen']);
    lock.release();
    expect(log).toEqual(['request screen', 'release']);
  });

  it('does nothing on a computer, or where the browser has no wake lock', async () => {
    const { api, log } = fakeApi();
    await createWakeLock(api, false).acquire();
    expect(log).toEqual([]);
    const none = createWakeLock(undefined, true);
    await none.acquire();
    none.release();
  });

  it('a refusal is skipped quietly', async () => {
    const { api } = fakeApi({ fail: true });
    const lock = createWakeLock(api, true);
    await expect(lock.acquire()).resolves.toBeUndefined();
    lock.release();
  });

  it('let go before the browser answered: the lock is released as soon as it comes', async () => {
    const { api, log, finish } = fakeApi({ slow: true });
    const lock = createWakeLock(api, true);
    const asked = lock.acquire();
    lock.release();
    finish();
    await asked;
    expect(log).toEqual(['request screen', 'release']);
  });

  it('asked twice holds one lock', async () => {
    const { api, log } = fakeApi();
    const lock = createWakeLock(api, true);
    await lock.acquire();
    await lock.acquire();
    expect(log).toEqual(['request screen']);
  });
});

describe('after the browser let go of the lock (the page was hidden)', () => {
  it('asks again', async () => {
    const log: string[] = [];
    const sentinels: { released: boolean; release(): Promise<void> }[] = [];
    const api: WakeLockApi = {
      request: () => {
        log.push('request');
        const sentinel = { released: false, release: () => Promise.resolve() };
        sentinels.push(sentinel);
        return Promise.resolve(sentinel);
      },
    };
    const lock = createWakeLock(api, true);
    await lock.acquire();
    sentinels[0]!.released = true;
    await lock.acquire();
    expect(log).toEqual(['request', 'request']);
  });
});
