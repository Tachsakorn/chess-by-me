import { describe, expect, it } from 'vitest';
import {
  backgroundState,
  DUTY_CYCLE,
  powerVerdict,
  restAfter,
  RESUME_QUIET_MS,
  START_DELAY_MS,
  type BackgroundSignals,
} from './scheduler';

const NOW = 1_000_000;

/** Every condition holds and both quiet periods have long passed. */
function clear(overrides: Partial<BackgroundSignals> = {}): BackgroundSignals {
  return {
    enabled: true,
    loaded: true,
    hasAccounts: true,
    syncing: false,
    visible: true,
    queueBusy: false,
    userEngines: 0,
    holdsLock: true,
    engineFileReady: true,
    power: 'ok',
    hasWork: true,
    openedAt: NOW - 60_000,
    clearSince: NOW - 60_000,
    restUntil: 0,
    now: NOW,
    ...overrides,
  };
}

describe('backgroundState', () => {
  it('runs when every condition holds and both quiet periods have passed', () => {
    expect(backgroundState(clear())).toBe('running');
  });

  it('is off when the switch is off or no account is connected', () => {
    expect(backgroundState(clear({ enabled: false }))).toBe('off');
    expect(backgroundState(clear({ hasAccounts: false }))).toBe('off');
  });

  it('pauses while the page is hidden, even when the queue is busy too', () => {
    expect(backgroundState(clear({ visible: false }))).toBe('paused');
    expect(backgroundState(clear({ visible: false, queueBusy: true }))).toBe('paused');
  });

  it('yields to the review queue and to every engine of the reader', () => {
    expect(backgroundState(clear({ queueBusy: true }))).toBe('yielded');
    expect(backgroundState(clear({ userEngines: 1 }))).toBe('yielded');
    expect(backgroundState(clear({ userEngines: 3, power: 'low' }))).toBe('yielded');
  });

  it('waits a quiet period after the last engine of the reader closed', () => {
    expect(backgroundState(clear({ clearSince: NOW - (RESUME_QUIET_MS - 1_000) }))).toBe('waiting');
    expect(backgroundState(clear({ clearSince: NOW - RESUME_QUIET_MS }))).toBe('running');
  });

  it('waits after the app opens before its first start', () => {
    expect(START_DELAY_MS).toBe(15_000);
    expect(backgroundState(clear({ openedAt: NOW - 14_000 }))).toBe('waiting');
    expect(backgroundState(clear({ openedAt: NOW - 15_000 }))).toBe('running');
  });

  it('is blocked by the power rule', () => {
    expect(backgroundState(clear({ power: 'low' }))).toBe('blocked');
    expect(backgroundState(clear({ power: 'save-data' }))).toBe('blocked');
  });

  it('is done when no game is left', () => {
    expect(backgroundState(clear({ hasWork: false }))).toBe('done');
    expect(backgroundState(clear({ hasWork: false, power: 'low' }))).toBe('blocked');
  });

  it('waits while the app loads or syncs, without the tab lock, or without the engine file', () => {
    expect(backgroundState(clear({ loaded: false }))).toBe('waiting');
    expect(backgroundState(clear({ syncing: true }))).toBe('waiting');
    expect(backgroundState(clear({ holdsLock: false }))).toBe('waiting');
    expect(backgroundState(clear({ engineFileReady: false }))).toBe('waiting');
  });

  it('rests after a game until restUntil (duty cycle)', () => {
    expect(backgroundState(clear({ restUntil: NOW + 1 }))).toBe('resting');
    expect(backgroundState(clear({ restUntil: NOW }))).toBe('running');
  });

  it('puts every other stop before resting, and resting before waiting', () => {
    const resting = { restUntil: NOW + 30_000 };
    expect(backgroundState(clear({ ...resting, visible: false }))).toBe('paused');
    expect(backgroundState(clear({ ...resting, userEngines: 1 }))).toBe('yielded');
    expect(backgroundState(clear({ ...resting, power: 'low' }))).toBe('blocked');
    expect(backgroundState(clear({ ...resting, hasWork: false }))).toBe('done');
    expect(backgroundState(clear({ ...resting, syncing: true }))).toBe('resting');
  });

  it("takes shorter quiet periods when given (the dev server's fast mode, R4 Task 6)", () => {
    const fast = { startDelayMs: 1_000, resumeQuietMs: 500 };
    expect(backgroundState(clear({ ...fast, openedAt: NOW - 1_500 }))).toBe('running');
    expect(backgroundState(clear({ ...fast, openedAt: NOW - 900 }))).toBe('waiting');
    expect(backgroundState(clear({ ...fast, clearSince: NOW - 600 }))).toBe('running');
    expect(backgroundState(clear({ ...fast, clearSince: NOW - 400 }))).toBe('waiting');
    // Without them, the app's own.
    expect(backgroundState(clear({ openedAt: NOW - 1_500 }))).toBe('waiting');
  });

  it('puts off before paused, paused before yielded', () => {
    expect(backgroundState(clear({ enabled: false, visible: false, queueBusy: true }))).toBe('off');
    expect(backgroundState(clear({ visible: false, userEngines: 1, hasWork: false }))).toBe(
      'paused',
    );
  });
});

describe('powerVerdict (owner, question 5: Chromium only)', () => {
  it('is ok where the browser does not tell the battery (Safari, Firefox)', () => {
    expect(powerVerdict(null, false)).toBe('ok');
  });

  it('runs while charging or at 50 % and above', () => {
    expect(powerVerdict({ level: 0.3, charging: true }, false)).toBe('ok');
    expect(powerVerdict({ level: 0.5, charging: false }, false)).toBe('ok');
    expect(powerVerdict({ level: 0.49, charging: false }, false)).toBe('low');
  });

  it('never runs under 20 %, even while charging', () => {
    expect(powerVerdict({ level: 0.19, charging: true }, false)).toBe('low');
    expect(powerVerdict({ level: 0.1, charging: true }, false)).toBe('low');
    expect(powerVerdict({ level: 0.2, charging: true }, false)).toBe('ok');
  });

  it('never runs with Save-Data on', () => {
    expect(powerVerdict(null, true)).toBe('save-data');
    expect(powerVerdict({ level: 1, charging: true }, true)).toBe('save-data');
  });
});

describe('restAfter (duty cycle, owner 2026-12-10)', () => {
  it('works a quarter of the time by default: rests three times the game', () => {
    expect(DUTY_CYCLE).toBe(0.25);
    expect(restAfter(19_200)).toBe(57_600);
  });

  it('follows the duty cycle it is given', () => {
    expect(restAfter(10_000, 0.5)).toBe(10_000);
    expect(restAfter(10_000, 0.2)).toBe(40_000);
  });

  it('does not rest at full speed, or after a game that took no time', () => {
    expect(restAfter(19_200, 1)).toBe(0);
    expect(restAfter(0)).toBe(0);
    expect(restAfter(-5)).toBe(0);
  });

  it('refuses a duty cycle that is not above 0 and at most 1', () => {
    expect(() => restAfter(1_000, 0)).toThrow(RangeError);
    expect(() => restAfter(1_000, 1.5)).toThrow(RangeError);
    expect(() => restAfter(1_000, Number.NaN)).toThrow(RangeError);
  });
});
