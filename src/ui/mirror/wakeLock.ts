/**
 * Keeps the screen on while a batch of Analyse games runs on a phone or a tablet (owner,
 * 2026-11-28), with the browser's Screen Wake Lock. Where the browser has none, or refuses, nothing
 * happens: the batch then pauses when the phone sleeps and goes on when it wakes.
 */
export interface WakeLockSentinelLike {
  /** True once the browser let go of it (the page was hidden). */
  released?: boolean;
  release(): Promise<void>;
}

export interface WakeLockApi {
  request(type: 'screen'): Promise<WakeLockSentinelLike>;
}

export interface WakeLock {
  acquire(): Promise<void>;
  release(): void;
}

export function createWakeLock(api: WakeLockApi | undefined, phoneOrTablet: boolean): WakeLock {
  let held: WakeLockSentinelLike | null = null;
  let asking = false;
  let wanted = false;
  return {
    async acquire() {
      if (!api || !phoneOrTablet) return;
      wanted = true;
      if (asking || (held && !held.released)) return;
      asking = true;
      try {
        const sentinel = await api.request('screen');
        if (wanted) held = sentinel;
        else void sentinel.release().catch(() => {});
      } catch {
        // Not allowed (battery saver, a hidden page) or not there: skipped quietly.
      } finally {
        asking = false;
      }
    },
    release() {
      wanted = false;
      const sentinel = held;
      held = null;
      if (sentinel && !sentinel.released) void sentinel.release().catch(() => {});
    },
  };
}
