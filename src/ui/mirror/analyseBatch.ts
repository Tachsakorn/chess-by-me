/**
 * A batch of Analyse games on the Mirror page (owner, 2026-11-28; docs/mirror-analyse-plan.md).
 * Every game of it goes through the app's analysis queue like the Analyze button, so the results
 * are Game Review's own. This module only follows them: done, failed, or taken out by something
 * else, the time it really ran (not while a Mirror game holds the queue), and the time left.
 *
 * The batch lives in memory: after a reload it is gone, but every finished game is saved, so the
 * Mirror page counts them again and offers the next ones.
 */
import { create } from 'zustand';
import type { GameRecord } from '@/contract';
import { useAnalysisQueue } from '@/ui/app/analysisQueue';
import { useApp } from '@/ui/app/appStore';
import { positionsOf } from './analysePlan';

export interface BatchGame {
  id: string;
  positions: number;
}

export interface Batch {
  games: BatchGame[];
  /** Seconds per position the buttons estimated with, until a game of this batch is done. */
  estimateRate: number;
  done: string[];
  failed: string[];
  /** Taken out of the queue by something else (Disconnect, Clear saved data): not counted. */
  dropped: string[];
  /** Time the queue really worked on the batch, not counting a hold. */
  activeMs: number;
  activeSince: number | null;
  status: 'running' | 'finished' | 'cancelled';
}

/** What the batch needs to know of the queue and the saved analyses, at one moment. */
export interface QueueView {
  running: string | null;
  waiting: readonly string[];
  failed: readonly string[];
  analysed: ReadonlySet<string>;
  held: boolean;
  now: number;
}

export function newBatch(games: BatchGame[], estimateRate: number, now: number): Batch {
  return {
    games,
    estimateRate,
    done: [],
    failed: [],
    dropped: [],
    activeMs: 0,
    activeSince: now,
    status: 'running',
  };
}

const settledIds = (batch: Batch) => new Set([...batch.done, ...batch.failed, ...batch.dropped]);

/** The batch after the queue changed: games settled, time counted, finished once all are. */
export function settleBatch(batch: Batch, queue: QueueView): Batch {
  if (batch.status !== 'running') return batch;
  const activeMs =
    batch.activeSince === null ? batch.activeMs : batch.activeMs + (queue.now - batch.activeSince);
  const activeSince = queue.held ? null : queue.now;
  const settled = settledIds(batch);
  const done = [...batch.done];
  const failed = [...batch.failed];
  const dropped = [...batch.dropped];
  for (const { id } of batch.games) {
    if (settled.has(id) || queue.running === id || queue.waiting.includes(id)) continue;
    if (queue.analysed.has(id)) done.push(id);
    else if (queue.failed.includes(id)) failed.push(id);
    else dropped.push(id);
  }
  const all = done.length + failed.length + dropped.length === batch.games.length;
  return {
    ...batch,
    done,
    failed,
    dropped,
    activeMs,
    activeSince,
    status: all ? 'finished' : 'running',
  };
}

export interface BatchProgress {
  total: number;
  /** Done, failed or taken out. */
  settled: number;
  failed: number;
  positionsLeft: number;
  secondsLeft: number;
  status: Batch['status'];
  /** A Mirror game holds the queue. */
  paused: boolean;
}

export function progressOf(batch: Batch): BatchProgress {
  const settled = settledIds(batch);
  const left = batch.games.filter((game) => !settled.has(game.id));
  const positionsLeft = left.reduce((sum, game) => sum + game.positions, 0);
  const donePositions = batch.games
    .filter((game) => batch.done.includes(game.id))
    .reduce((sum, game) => sum + game.positions, 0);
  const rate = donePositions > 0 ? batch.activeMs / 1000 / donePositions : batch.estimateRate;
  return {
    total: batch.games.length,
    settled: settled.size,
    failed: batch.failed.length,
    positionsLeft,
    secondsLeft: positionsLeft * rate,
    status: batch.status,
    paused: batch.status === 'running' && batch.activeSince === null,
  };
}

/**
 * Changes when the Mirror should be built again (plan step 3): after every 10 games done, and once
 * when the batch ends, so "Mistakes learnt from N analysed games" climbs while it runs.
 */
export function rebuildStep(batch: Batch | null): string {
  if (!batch) return 'none';
  if (batch.status !== 'running') return 'end';
  return String(Math.floor(batch.done.length / 10));
}

interface BatchState {
  batch: Batch | null;
  /** Puts the games in the analysis queue, after anything already waiting, and follows them. */
  start(games: readonly GameRecord[], estimateRate: number): void;
  /** Takes the batch's games still waiting out of the queue, and stops the one running. */
  cancel(): void;
}

function view(): QueueView {
  const queue = useAnalysisQueue.getState();
  return {
    running: queue.running,
    waiting: queue.waiting,
    failed: queue.failed,
    analysed: new Set(Object.keys(useApp.getState().summaries)),
    held: queue.held,
    now: Date.now(),
  };
}

export const useAnalyseBatch = create<BatchState>()((set, get) => ({
  batch: null,
  start(games, estimateRate) {
    const queue = useAnalysisQueue.getState();
    for (const game of games) queue.enqueue(game);
    const batch = newBatch(
      games.map((game) => ({ id: game.id, positions: positionsOf([game]) })),
      estimateRate,
      Date.now(),
    );
    set({ batch: settleBatch(batch, view()) });
  },
  cancel() {
    const batch = get().batch;
    if (!batch || batch.status !== 'running') return;
    const settled = settledIds(batch);
    const left = batch.games.map((game) => game.id).filter((id) => !settled.has(id));
    set({ batch: { ...batch, status: 'cancelled' } });
    useAnalysisQueue.getState().dropMany(left);
  },
}));

function follow() {
  const batch = useAnalyseBatch.getState().batch;
  if (batch?.status === 'running') useAnalyseBatch.setState({ batch: settleBatch(batch, view()) });
}
useAnalysisQueue.subscribe(follow);
useApp.subscribe((state, previous) => {
  if (state.summaries !== previous.summaries) follow();
});
