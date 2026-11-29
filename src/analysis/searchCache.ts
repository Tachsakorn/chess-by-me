import type { EngineVariant } from '@/contract';
import { ENGINE_VERSION, type RawEval } from './engine';

/**
 * Engine results kept for the session (perf round, 2026-11-28): a position searched once is not
 * searched again, in this game or another, as long as the engine, its version and the depth are
 * the same. Every search starts from a cleared engine with the same MultiPV and hash, so a kept
 * result is exactly what a new search would give (docs/perf-analysis.md).
 */

/**
 * The key of one search. The FEN without its last field, the move number: the engine answer does
 * not depend on it, but it does depend on every other field, the half-move clock included
 * (measured on 85 positions, docs/perf-analysis.md). MultiPV and hash are the same for every
 * search of the game analysis, so they are not in the key.
 */
export function searchKey(variant: EngineVariant, depth: number, fen: string): string {
  const position = fen.trim().split(/\s+/).slice(0, 5).join(' ');
  return `${variant}|${ENGINE_VERSION}|${depth}|${position}`;
}

/** About 1 KB a result: the bound keeps the cache to a few MB. */
export const MAX_KEPT_SEARCHES = 4000;

/** A map that forgets the least recently used entry once it holds `max` of them. */
export class SearchCache {
  private readonly entries = new Map<string, RawEval>();

  constructor(private readonly max: number = MAX_KEPT_SEARCHES) {}

  get(key: string): RawEval | undefined {
    const found = this.entries.get(key);
    if (found === undefined) return undefined;
    this.entries.delete(key);
    this.entries.set(key, found);
    return found;
  }

  /** Whether `key` is kept, without counting as a use. */
  has(key: string): boolean {
    return this.entries.has(key);
  }

  set(key: string, value: RawEval): void {
    this.entries.delete(key);
    this.entries.set(key, value);
    while (this.entries.size > this.max) {
      const oldest = this.entries.keys().next();
      if (oldest.done) break;
      this.entries.delete(oldest.value);
    }
  }
}
