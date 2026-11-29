import type { EngineVariant } from '@/contract';
import { EngineError } from './engine';

/** What the pool needs from an engine; `AnalysisEngine` (and `UciEngine`) fit. */
export interface PoolEngine {
  start(options: { multiPv: number; hashMb?: number }): Promise<void>;
  close(): void;
}

/**
 * The engines of one analyser (speed round 1.4.1, A2 and A3): at most `size` of them, each
 * started when a search first needs it and kept, started, for the next search. A game of a batch
 * no longer starts its own engines: the next game uses the same ones, and an engine with nothing
 * left in one game can already search the next game's positions.
 *
 * Every search starts with `ucinewgame` (the caller's job), so which engine searches a position,
 * and what it searched before, never changes the result.
 */
export class EnginePool<E extends PoolEngine> {
  private readonly alive = new Set<E>();
  private readonly idle: E[] = [];
  /** Engines made and still starting: counted against the size, closed by `closeAll`. */
  private readonly starting = new Set<E>();
  private readonly waiting: Array<{
    resolve: (engine: E) => void;
    reject: (error: unknown) => void;
  }> = [];
  private variant: EngineVariant | null = null;
  /** Counts `closeAll` calls: an engine still starting when they close all is closed too. */
  private generation = 0;

  constructor(
    private readonly create: (variant: EngineVariant) => E,
    private readonly startOptions: { multiPv: number; hashMb: number },
  ) {}

  /** Engines started and not closed, busy or not. */
  get size(): number {
    return this.alive.size;
  }

  /** True when an engine is started and has nothing to do. */
  get hasIdle(): boolean {
    return this.idle.length > 0;
  }

  /**
   * An engine of `variant` for one search: an idle one, else a new one while there are fewer
   * than `max`, else the next one given back. Engines of another variant are closed first.
   */
  acquire(variant: EngineVariant, max: number): Promise<E> {
    if (this.variant !== variant) {
      this.closeAll();
      this.variant = variant;
    }
    const free = this.idle.pop();
    if (free) return Promise.resolve(free);
    if (this.alive.size + this.starting.size < max) return this.startOne(variant);
    return new Promise((resolve, reject) => this.waiting.push({ resolve, reject }));
  }

  /** An idle engine for a search nobody waits for yet (looking ahead), or null. */
  takeIdle(): E | null {
    return this.idle.pop() ?? null;
  }

  /** A search is over: the engine goes to the oldest waiting search, else it waits idle. */
  giveBack(engine: E): void {
    if (!this.alive.has(engine)) return;
    const next = this.waiting.shift();
    if (next) next.resolve(engine);
    else this.idle.push(engine);
  }

  /** An engine that stopped answering: closed, and its place freed for a new one. */
  discard(engine: E): void {
    this.alive.delete(engine);
    const at = this.idle.indexOf(engine);
    if (at >= 0) this.idle.splice(at, 1);
    engine.close();
  }

  /** Closes every engine, busy ones included; searches waiting for one fail as cancelled. */
  closeAll(): void {
    this.generation += 1;
    for (const engine of [...this.alive, ...this.starting]) engine.close();
    this.alive.clear();
    this.starting.clear();
    this.idle.length = 0;
    for (const waiter of this.waiting.splice(0)) waiter.reject(new EngineError('cancelled'));
  }

  private async startOne(variant: EngineVariant): Promise<E> {
    const generation = this.generation;
    const engine = this.create(variant);
    this.starting.add(engine);
    try {
      await engine.start(this.startOptions);
    } catch (error) {
      if (generation === this.generation) {
        this.starting.delete(engine);
        engine.close();
      }
      throw error;
    }
    // Closed by `closeAll` while it was starting.
    if (generation !== this.generation) throw new EngineError('cancelled');
    this.starting.delete(engine);
    this.alive.add(engine);
    return engine;
  }
}
