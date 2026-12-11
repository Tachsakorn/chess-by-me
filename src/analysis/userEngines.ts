/**
 * The engines handed to the reader that are still open: the "try your own move" evaluator, the
 * Analysis board's two evaluators and the Mirror bot (R4, plan Task 2). The background analysis
 * yields while this is above zero. Pure: no browser API, so it is tested in Node.
 */

let inUse = 0;
const listeners = new Set<(count: number) => void>();

function changed(): void {
  for (const listener of listeners) listener(inUse);
}

/**
 * Counts `engine` until its `close` is called; a second `close` counts nothing and does not reach
 * the engine again. Returns the same object.
 */
export function trackUserEngine<T extends { close(): void }>(engine: T): T {
  const close = engine.close.bind(engine);
  let closed = false;
  inUse += 1;
  changed();
  engine.close = () => {
    if (closed) return;
    closed = true;
    try {
      close();
    } finally {
      inUse -= 1;
      changed();
    }
  };
  return engine;
}

export function userEnginesInUse(): number {
  return inUse;
}

/** Calls `listener` with the new count on every change; returns how to stop. */
export function onUserEngines(listener: (count: number) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
