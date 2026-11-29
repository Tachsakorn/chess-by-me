/**
 * Holds the screen wake lock while a batch of Analyse games runs (owner, 2026-11-28): taken when a
 * batch starts, given back when it finishes, is cancelled, or the page goes away (`pagehide`), and
 * asked for again when the page is shown while the batch still runs (the browser lets go of it
 * when the page is hidden).
 */
import { useAnalyseBatch } from './analyseBatch';
import { deviceIsPhoneOrTablet } from './device';
import { createWakeLock, type WakeLock, type WakeLockApi } from './wakeLock';

interface PageEvents {
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

/** Follows the batch with `lock`; returns how to stop. */
export function followBatch(
  lock: WakeLock,
  page: PageEvents | null,
  visible: () => boolean,
): () => void {
  const running = () => useAnalyseBatch.getState().batch?.status === 'running';
  const sync = () => {
    if (running() && visible()) void lock.acquire();
    else if (!running()) lock.release();
  };
  const stopFollowing = useAnalyseBatch.subscribe((state, previous) => {
    if (state.batch?.status !== previous.batch?.status || state.batch !== previous.batch) sync();
  });
  const onHide = () => lock.release();
  page?.addEventListener('pagehide', onHide);
  page?.addEventListener('visibilitychange', sync);
  sync();
  return () => {
    stopFollowing();
    page?.removeEventListener('pagehide', onHide);
    page?.removeEventListener('visibilitychange', sync);
    lock.release();
  };
}

let bound = false;
/** Once per page: the browser's wake lock on a phone or a tablet, nothing elsewhere. */
export function bindWakeLock(): void {
  if (bound || typeof window === 'undefined') return;
  bound = true;
  const api = (navigator as Navigator & { wakeLock?: WakeLockApi }).wakeLock;
  followBatch(
    createWakeLock(api, deviceIsPhoneOrTablet()),
    window,
    () => document.visibilityState === 'visible',
  );
}
