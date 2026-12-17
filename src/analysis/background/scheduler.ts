/**
 * When the background analysis may run (R4, spec
 * docs/superpowers/specs/2026-12-09-r4-background-analysis-design.md section 3). Pure: the app
 * gathers the signals, this decides. One light engine; it pauses while the page is hidden and
 * yields at once to any engine of the reader.
 */

export type BackgroundState =
  'off' | 'waiting' | 'running' | 'resting' | 'paused' | 'yielded' | 'blocked' | 'done';

/** After the app opens, the first start waits this long (est., to be tuned with dev/bg-spike). */
export const START_DELAY_MS = 15_000;
/** After the last engine of the reader closes, or the page shows again (est.). */
export const RESUME_QUIET_MS = 10_000;
/**
 * Share of the time the background engine works (owner, 2026-12-10). The iPad measured -7 % in
 * 10 min at full speed against -2 % with the page open and no engine: about 30 points per hour
 * more, three times the 10 the owner allows (question 13, option 2). So after each game it rests
 * three times as long as the game took. Change this to retune; 1 is full speed.
 */
export const DUTY_CYCLE = 0.25;
/** A game that failed this many times is skipped until the app version changes. */
export const MAX_TRIES = 2;

/** The power rule's verdict (owner, question 5, first option). */
export type Power = 'ok' | 'low' | 'save-data';

export interface BackgroundSignals {
  /** The Settings switch. */
  enabled: boolean;
  /** The app has read its games from the device. */
  loaded: boolean;
  /** At least one Chess.com or Lichess account is connected. */
  hasAccounts: boolean;
  /** An account update is fetching games. */
  syncing: boolean;
  /** The page is visible (`document.visibilityState`). */
  visible: boolean;
  /** The review queue is analysing, has games waiting, or is held. */
  queueBusy: boolean;
  /** Engines handed to the reader that are still open (try, Analysis board, Mirror). */
  userEngines: number;
  /** This tab holds the background lock (one tab only). */
  holdsLock: boolean;
  /** The engine file is already on the device (the background never downloads it, question 6). */
  engineFileReady: boolean;
  power: Power;
  /** Some game is left to do (`nextJob` is not null). */
  hasWork: boolean;
  /** When the app opened (ms). */
  openedAt: number;
  /**
   * Since when the page has been visible with the queue idle and no engine of the reader open
   * (ms): the caller moves it to `now` each time one of those stops holding.
   */
  clearSince: number;
  /** Resting after the last game until this time (ms, `restAfter`); 0 when not resting. */
  restUntil: number;
  now: number;
  /** START_DELAY_MS unless given (the dev server's fast mode for the e2e tests). */
  startDelayMs?: number;
  /** RESUME_QUIET_MS unless given (the same). */
  resumeQuietMs?: number;
}

/**
 * What the background should be now. 'running' only when every condition holds and both quiet
 * periods have passed. When several fail: off > paused > yielded > blocked > done > resting >
 * waiting.
 */
export function backgroundState(s: BackgroundSignals): BackgroundState {
  if (!s.enabled || !s.hasAccounts) return 'off';
  if (!s.visible) return 'paused';
  if (s.queueBusy || s.userEngines > 0) return 'yielded';
  if (s.power !== 'ok') return 'blocked';
  if (!s.hasWork) return 'done';
  if (s.now < s.restUntil) return 'resting';
  if (
    !s.loaded ||
    s.syncing ||
    !s.holdsLock ||
    !s.engineFileReady ||
    s.now - s.openedAt < (s.startDelayMs ?? START_DELAY_MS) ||
    s.now - s.clearSince < (s.resumeQuietMs ?? RESUME_QUIET_MS)
  ) {
    return 'waiting';
  }
  return 'running';
}

/** Never below this battery level, even while charging. */
const FLOOR = 0.2;
/** Not charging: runs from this level up. */
const ON_BATTERY = 0.5;

/**
 * The power rule (owner, question 5, first option), where the browser tells it (Chromium's
 * `navigator.getBattery`; `navigator.connection.saveData`). Safari and Firefox tell neither:
 * `battery` null → 'ok', and the iPad battery gate before release stands in for it.
 */
export function powerVerdict(
  battery: { level: number; charging: boolean } | null,
  saveData: boolean,
): Power {
  if (saveData) return 'save-data';
  if (battery === null) return 'ok';
  if (battery.level < FLOOR) return 'low';
  if (battery.charging || battery.level >= ON_BATTERY) return 'ok';
  return 'low';
}

/**
 * How long to rest after a game that kept the engine busy for `workMs`, so that the engine works
 * `dutyCycle` of the time: 0.25 rests three times the game, 1 does not rest.
 */
export function restAfter(workMs: number, dutyCycle: number = DUTY_CYCLE): number {
  if (!(dutyCycle > 0 && dutyCycle <= 1)) {
    throw new RangeError(`duty cycle must be above 0 and at most 1, got ${dutyCycle}`);
  }
  if (!(workMs > 0)) return 0;
  return Math.round((workMs * (1 - dutyCycle)) / dutyCycle);
}
