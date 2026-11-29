/**
 * Mirror M6 on the device (docs/mirror-m6-plan.md): the adjustment of the connected account's
 * Mirror, read when the Mirror is loaded, moved on after each Serious game, and changed by Reset
 * and the Auto-adjust switch. The rules are in src/analysis/mirror/adjust.ts; this file reads and
 * writes them. Storage that fails only means the adjustment is not kept: the Mirror still plays.
 */
import { create } from 'zustand';
import {
  baseOf,
  emptyAdjustment,
  nextAdjustment,
  parseAdjustment,
  resetBucket,
  setEnabled,
  type BaseSnapshot,
  type CountedGame,
  type MirrorAdjustment,
} from '@/analysis/mirror/adjust';
import { modelFromProfile } from '@/analysis/mirror/levels';
import type { PriorFile } from '@/analysis/mirror/prior';
import prior from '@/analysis/mirror/prior.json';
import type { MirrorProfile } from '@/analysis/mirror/profile';
import { TC_BUCKETS, type TcBucket } from '@/analysis/mirror/timeBucket';
import { local } from '@/data/local';
import { listMirrorGames } from './mirrorGames';

interface AdjustState {
  byOwner: Record<string, MirrorAdjustment>;
  put(adjust: MirrorAdjustment): void;
}

export const useMirrorAdjust = create<AdjustState>((set) => ({
  byOwner: {},
  put: (adjust) => set((s) => ({ byOwner: { ...s.byOwner, [adjust.owner]: adjust } })),
}));

/** The account's adjustment as last read or written here; a fresh one before that. */
export function adjustmentOf(owner: string): MirrorAdjustment {
  return useMirrorAdjust.getState().byOwner[owner] ?? emptyAdjustment(owner);
}

/** The Mirror as built, before any step: what a rebuild is compared with. */
export function baseFor(profile: MirrorProfile): BaseSnapshot {
  return baseOf(modelFromProfile(profile, prior as PriorFile, null), profile.confidence.tier);
}

/** Every bucket looked at again (a rebuild may have made the Mirror another bot). Pure. */
export function settleAll(
  adjust: MirrorAdjustment,
  games: readonly CountedGame[],
  base: BaseSnapshot,
  nowIso: string,
): MirrorAdjustment {
  return TC_BUCKETS.filter((bucket) => adjust.byBucket[bucket]).reduce(
    (current, bucket) => nextAdjustment(current, games, bucket, base, nowIso),
    adjust,
  );
}

/** The stored adjustment (another tab may have moved it); the one shown when storage fails. */
async function current(owner: string): Promise<MirrorAdjustment> {
  const stored = await local.getMirrorAdjust(owner).catch(() => undefined);
  return stored === undefined ? adjustmentOf(owner) : parseAdjustment(stored, owner);
}

async function keep(adjust: MirrorAdjustment): Promise<void> {
  useMirrorAdjust.getState().put(adjust);
  await local.setMirrorAdjust(adjust.owner, adjust).catch(() => {});
}

/** Reads the adjustment of `owner` when its Mirror is loaded or built again. */
export async function loadAdjustment(owner: string, profile: MirrorProfile): Promise<void> {
  const adjust = await current(owner);
  const settled = settleAll(
    adjust,
    await listMirrorGames(),
    baseFor(profile),
    new Date().toISOString(),
  );
  if (settled !== adjust) await keep(settled);
  else useMirrorAdjust.getState().put(adjust);
}

/** After a Serious game against the user's own Mirror has been saved. */
export async function afterSeriousGame(
  owner: string,
  bucket: TcBucket,
  base: BaseSnapshot,
): Promise<void> {
  const adjust = await current(owner);
  const next = nextAdjustment(
    adjust,
    await listMirrorGames(),
    bucket,
    base,
    new Date().toISOString(),
  );
  await keep(next);
}

export async function resetAdjustment(owner: string, bucket: TcBucket): Promise<void> {
  await keep(resetBucket(await current(owner), bucket, new Date().toISOString()));
}

export async function switchAdjustment(owner: string, enabled: boolean): Promise<void> {
  await keep(setEnabled(await current(owner), enabled, new Date().toISOString()));
}
