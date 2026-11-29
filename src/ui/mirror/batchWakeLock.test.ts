import { describe, expect, it } from 'vitest';
import type { GameRecord } from '@/contract';
import { useAnalyseBatch } from './analyseBatch';
import { followBatch } from './batchWakeLock';
import type { WakeLock } from './wakeLock';

const game = (id: string) => ({ id, moves: [] }) as unknown as GameRecord;

function fakes() {
  const log: string[] = [];
  const lock: WakeLock = {
    acquire: () => {
      log.push('acquire');
      return Promise.resolve();
    },
    release: () => log.push('release'),
  };
  const listeners = new Map<string, () => void>();
  const page = {
    addEventListener: (type: string, listener: () => void) => listeners.set(type, listener),
    removeEventListener: (type: string) => listeners.delete(type),
  };
  return { log, lock, page, fire: (type: string) => listeners.get(type)?.() };
}

describe('the wake lock follows the batch (owner, 2026-11-28)', () => {
  it('taken when a batch starts, given back on Cancel', () => {
    const { log, lock, page } = fakes();
    const stop = followBatch(lock, page, () => true);
    log.length = 0;
    useAnalyseBatch.getState().start([game('a'), game('b')], 0.2);
    expect(log).toContain('acquire');
    useAnalyseBatch.getState().cancel();
    expect(log.at(-1)).toBe('release');
    stop();
  });

  it('given back on pagehide, asked again when the page is shown while the batch runs', () => {
    const { log, lock, page, fire } = fakes();
    let visible = true;
    const stop = followBatch(lock, page, () => visible);
    useAnalyseBatch.getState().start([game('c')], 0.2);
    log.length = 0;
    fire('pagehide');
    expect(log).toEqual(['release']);
    visible = false;
    fire('visibilitychange');
    expect(log).toEqual(['release']);
    visible = true;
    fire('visibilitychange');
    expect(log).toEqual(['release', 'acquire']);
    useAnalyseBatch.getState().cancel();
    stop();
  });
});
