/**
 * Saving a finished Mirror game (1.4, plan M5): the game goes into My Games › Others like a
 * pasted PGN, and a small entry in `kv` remembers that it was a Mirror game, in which mode and
 * against which bot, in which time-control bucket and at which M6 step (M6 counts the Serious
 * ones; entries saved before M6 have no bucket and never count).
 */
import { useEffect, useState } from 'react';
import type { Color, GameRecord } from '@/contract';
import type { CountedGame } from '@/analysis/mirror/adjust';
import { TC_BUCKETS, type TcBucket } from '@/analysis/mirror/timeBucket';
import { local } from '@/data/local';
import { saveOpened } from '@/ui/app/viewedGames';
import type { Mode } from './choices';

export interface MirrorGameEntry extends CountedGame {
  gameId: string;
  mode: Mode;
  /** `ownerKey` of the mirrored account; null for a level bot. */
  owner: string | null;
  level: number | null;
  userColor: Color;
  outcome: 'win' | 'loss' | 'draw';
  /** ISO UTC, when the game started. */
  playedAt: string;
  /** M6: the time-control bucket and the step the bot played at; missing before M6. */
  bucket?: TcBucket;
  step?: number;
}

const OUTCOMES = ['win', 'loss', 'draw'];

export function parseMirrorGames(values: readonly unknown[]): MirrorGameEntry[] {
  return values
    .filter(
      (v): v is MirrorGameEntry =>
        !!v &&
        typeof v === 'object' &&
        typeof (v as MirrorGameEntry).gameId === 'string' &&
        ((v as MirrorGameEntry).mode === 'practice' || (v as MirrorGameEntry).mode === 'serious'),
    )
    .map((entry) => {
      // An entry that can't be read for M6 is still a Mirror game (Share), it just never counts.
      const countable =
        TC_BUCKETS.includes(entry.bucket as TcBucket) &&
        Number.isInteger(entry.step) &&
        OUTCOMES.includes(entry.outcome) &&
        typeof entry.playedAt === 'string';
      if (countable) return entry;
      const kept = { ...entry };
      delete kept.bucket;
      delete kept.step;
      return kept;
    });
}

/** Games saved as Mirror games in this session: known at once, before storage answers. */
const savedNow = new Set<string>();

export async function listMirrorGames(): Promise<MirrorGameEntry[]> {
  return parseMirrorGames(await local.listMirrorGames().catch(() => []));
}

/** Saves the game and its entry. A device that cannot save still opens the review (saveOpened). */
export async function saveMirrorGame(record: GameRecord, entry: MirrorGameEntry): Promise<void> {
  savedNow.add(record.id);
  await saveOpened(record);
  await local.addMirrorGame(entry).catch(() => {});
}

/** Whether the game `id` is a Mirror game: the review shows Share only for those (2026-11-27). */
export function useIsMirrorGame(id: string): boolean {
  const [found, setFound] = useState<{ id: string; mirror: boolean } | null>(null);
  useEffect(() => {
    if (savedNow.has(id)) return;
    let live = true;
    void listMirrorGames().then((entries) => {
      if (live) setFound({ id, mirror: entries.some((entry) => entry.gameId === id) });
    });
    return () => {
      live = false;
    };
  }, [id]);
  return savedNow.has(id) || (found?.id === id && found.mirror);
}
