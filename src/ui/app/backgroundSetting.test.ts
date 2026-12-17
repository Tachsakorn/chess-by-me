import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyBackgroundFlag,
  BACKGROUND_KEY,
  backgroundFlagAllowed,
  onBackgroundSetting,
  readBackground,
  saveBackground,
} from './backgroundSetting';

/** A localStorage of our own: the tests run in Node, which has none. */
function fakeStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, String(value)),
  };
}

const blocked = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
};

// R4 Task 7: the background analysis switch in Settings, on by default.
describe('the background switch', () => {
  beforeEach(() => vi.stubGlobal('localStorage', fakeStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it('is on when nothing is stored', () => {
    expect(readBackground()).toBe(true);
  });

  it("reads 'off' as off and 'on' (or anything else) as on", () => {
    localStorage.setItem(BACKGROUND_KEY, 'on');
    expect(readBackground()).toBe(true);
    localStorage.setItem(BACKGROUND_KEY, 'off');
    expect(readBackground()).toBe(false);
    localStorage.setItem(BACKGROUND_KEY, 'yes');
    expect(readBackground()).toBe(true);
  });

  it('saves the choice and tells the listeners', () => {
    const heard: boolean[] = [];
    const stop = onBackgroundSetting((on) => heard.push(on));
    saveBackground(true);
    expect(localStorage.getItem(BACKGROUND_KEY)).toBe('on');
    expect(readBackground()).toBe(true);
    saveBackground(false);
    stop();
    saveBackground(true);
    expect(heard).toEqual([true, false]);
  });

  it('is on while storage is blocked and nothing was chosen', async () => {
    vi.resetModules();
    vi.stubGlobal('localStorage', blocked);
    const fresh = await import('./backgroundSetting');
    expect(fresh.readBackground()).toBe(true);
  });

  it('keeps the choice in memory while storage is blocked', () => {
    vi.stubGlobal('localStorage', blocked);
    saveBackground(true);
    expect(readBackground()).toBe(true);
    saveBackground(false);
    expect(readBackground()).toBe(false);
  });
});

describe('the address flag (preview builds and the dev server only)', () => {
  beforeEach(() => vi.stubGlobal('localStorage', fakeStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it('is allowed in the preview build and the dev server, never in production', () => {
    expect(backgroundFlagAllowed('preview', false)).toBe(true);
    expect(backgroundFlagAllowed('development', true)).toBe(true);
    expect(backgroundFlagAllowed('production', false)).toBe(false);
  });

  it('?bg=on turns it on and ?bg=off turns it off', () => {
    expect(applyBackgroundFlag('?bg=on', true)).toBe(true);
    expect(readBackground()).toBe(true);
    expect(applyBackgroundFlag('?x=1&bg=off', true)).toBe(false);
    expect(readBackground()).toBe(false);
  });

  it('does nothing without the flag, with another value, or where it is not allowed', () => {
    expect(applyBackgroundFlag('', true)).toBeNull();
    expect(applyBackgroundFlag('?bg=maybe', true)).toBeNull();
    expect(applyBackgroundFlag('?bg=on', false)).toBeNull();
    expect(localStorage.getItem(BACKGROUND_KEY)).toBeNull(); // nothing saved
  });
});
