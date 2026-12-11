import { afterEach, describe, expect, it, vi } from 'vitest';
import { onUserEngines, trackUserEngine, userEnginesInUse } from './userEngines';

const opened: { close(): void }[] = [];

function engine() {
  const made = trackUserEngine({ close: vi.fn() });
  opened.push(made);
  return made;
}

afterEach(() => {
  for (const made of opened.splice(0)) made.close();
});

describe('userEngines (R4: the background yields to every engine of the reader)', () => {
  it('counts the engines handed out and not closed yet', () => {
    expect(userEnginesInUse()).toBe(0);
    const a = engine();
    engine();
    expect(userEnginesInUse()).toBe(2);
    a.close();
    expect(userEnginesInUse()).toBe(1);
  });

  it('counts a close once, however many times it is called', () => {
    const a = engine();
    engine();
    a.close();
    a.close();
    expect(userEnginesInUse()).toBe(1);
  });

  it("calls the engine's own close, once", () => {
    const close = vi.fn();
    const made = trackUserEngine({ close });
    made.close();
    made.close();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('returns the same engine, its other methods untouched', () => {
    const raw = { close: vi.fn(), answer: () => 42 };
    const made = trackUserEngine(raw);
    expect(made).toBe(raw);
    expect(made.answer()).toBe(42);
    made.close();
  });

  it('still counts the close when the engine throws while closing', () => {
    const made = trackUserEngine({
      close: () => {
        throw new Error('worker already gone');
      },
    });
    expect(userEnginesInUse()).toBe(1);
    expect(() => made.close()).toThrow('worker already gone');
    expect(userEnginesInUse()).toBe(0);
  });

  it('tells each listener of every change, until it stops listening', () => {
    const counts: number[] = [];
    const stop = onUserEngines((count) => counts.push(count));
    const a = engine();
    const b = engine();
    a.close();
    stop();
    b.close();
    expect(counts).toEqual([1, 2, 1]);
  });

  it('does not tell listeners of a second close', () => {
    const listener = vi.fn();
    const a = engine();
    const stop = onUserEngines(listener);
    a.close();
    a.close();
    stop();
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
