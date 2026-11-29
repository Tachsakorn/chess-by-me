import { describe, expect, it } from 'vitest';
import type { EngineVariant } from '@/contract';
import { EnginePool, type PoolEngine } from './enginePool';

interface Fake extends PoolEngine {
  id: number;
  variant: EngineVariant;
  closed: number;
  release(): void;
}

function setup(opts: { slowStart?: boolean } = {}) {
  const made: Fake[] = [];
  const pool = new EnginePool<Fake>(
    (variant) => {
      let release = () => {};
      const started = new Promise<void>((resolve) => (release = resolve));
      const engine: Fake = {
        id: made.length,
        variant,
        closed: 0,
        release,
        start: () => (opts.slowStart ? started : Promise.resolve()),
        close: () => {
          engine.closed += 1;
        },
      };
      made.push(engine);
      return engine;
    },
    { multiPv: 2, hashMb: 16 },
  );
  return { pool, made };
}

describe('EnginePool (speed round 1.4.1)', () => {
  it('starts an engine only when one is asked for, and no more than the limit', async () => {
    const { pool, made } = setup();
    expect(made).toHaveLength(0);
    const a = await pool.acquire('lite', 2);
    const b = await pool.acquire('lite', 2);
    expect(made).toHaveLength(2);
    let third: Fake | null = null;
    void pool.acquire('lite', 2).then((engine) => (third = engine));
    await Promise.resolve();
    expect(third).toBeNull();
    expect(made).toHaveLength(2);
    pool.giveBack(a);
    await Promise.resolve();
    expect(third).toBe(a);
    pool.giveBack(b);
    expect(pool.hasIdle).toBe(true);
    expect(await pool.acquire('lite', 2)).toBe(b);
  });

  it('keeps engines given back for the next search instead of starting new ones', async () => {
    const { pool, made } = setup();
    const a = await pool.acquire('lite', 4);
    pool.giveBack(a);
    expect(await pool.acquire('lite', 4)).toBe(a);
    expect(made).toHaveLength(1);
  });

  it('an idle engine can be taken for a search nobody waits for yet', async () => {
    const { pool } = setup();
    expect(pool.takeIdle()).toBeNull();
    const a = await pool.acquire('lite', 1);
    pool.giveBack(a);
    expect(pool.takeIdle()).toBe(a);
    expect(pool.takeIdle()).toBeNull();
  });

  it('closes every engine, busy, idle or starting, and fails the searches waiting', async () => {
    const { pool, made } = setup();
    const busy = await pool.acquire('lite', 2);
    const idle = await pool.acquire('lite', 2);
    pool.giveBack(idle);
    await pool.acquire('lite', 2); // takes `idle` again
    const waiting = pool.acquire('lite', 2);
    pool.closeAll();
    await expect(waiting).rejects.toMatchObject({ code: 'cancelled' });
    expect(made.map((e) => e.closed)).toEqual([1, 1]);
    expect(pool.size).toBe(0);
    pool.giveBack(busy); // a search ending after closeAll does not bring its engine back
    expect(pool.hasIdle).toBe(false);
  });

  it('an engine still starting when all are closed is closed once and not handed out', async () => {
    const { pool, made } = setup({ slowStart: true });
    const starting = pool.acquire('lite', 1);
    pool.closeAll();
    made[0]!.release();
    await expect(starting).rejects.toMatchObject({ code: 'cancelled' });
    expect(made[0]!.closed).toBe(1);
    expect(pool.size).toBe(0);
  });

  it('a dead engine is closed and its place goes to a new one', async () => {
    const { pool, made } = setup();
    const a = await pool.acquire('lite', 1);
    pool.discard(a);
    expect(a.closed).toBe(1);
    const b = await pool.acquire('lite', 1);
    expect(b).not.toBe(a);
    expect(made).toHaveLength(2);
  });

  it('closes the engines of another variant before starting one of the variant asked for', async () => {
    const { pool, made } = setup();
    const lite = await pool.acquire('lite', 2);
    pool.giveBack(lite);
    const full = await pool.acquire('full', 2);
    expect(lite.closed).toBe(1);
    expect(full.variant).toBe('full');
    expect(made).toHaveLength(2);
  });
});
