/**
 * The background analysis switch (R4). Kept in localStorage under `cbm.background` ('on' / 'off');
 * 'off' means off, and anything else, or nothing, means on (R4 Task 7, owner 2026-12-09: on by
 * default). Storage that is blocked keeps the choice for the visit.
 *
 * The switch is in Settings › Analysis, in every build (owner, 2026-12-15: live on every device,
 * the iPad battery gate's run B skipped). Only the preview build and the dev server also take it
 * from the address, `?bg=on` / `?bg=off` (`backgroundFlagAllowed`).
 */

export const BACKGROUND_KEY = 'cbm.background';

const listeners = new Set<(on: boolean) => void>();
/** The choice made while storage is blocked: it lasts until the page closes. */
let unsaved: boolean | null = null;

export function readBackground(): boolean {
  try {
    return localStorage.getItem(BACKGROUND_KEY) !== 'off';
  } catch {
    return unsaved ?? true;
  }
}

export function saveBackground(on: boolean): void {
  unsaved = on;
  try {
    localStorage.setItem(BACKGROUND_KEY, on ? 'on' : 'off');
  } catch {
    // storage blocked: `unsaved` keeps the choice for this visit
  }
  for (const listener of listeners) listener(on);
}

export function onBackgroundSetting(listener: (on: boolean) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Whether this build takes the switch from the address (`?bg=on` / `?bg=off`) and shows the debug
 * hook `window.__cbmBackground`: the preview build (`vite build --mode preview`,
 * `npm run build:preview`) and the dev server. A production build (`npm run build`, mode
 * `production`) does not; the background itself runs in every build.
 */
export function backgroundFlagAllowed(
  mode: string = import.meta.env.MODE,
  dev: boolean = import.meta.env.DEV,
): boolean {
  return dev || mode === 'preview';
}

/**
 * Reads `?bg=on` / `?bg=off` from the address and saves it where allowed. Returns the value set,
 * or null when nothing was set.
 */
export function applyBackgroundFlag(search: string, allowed: boolean): boolean | null {
  if (!allowed) return null;
  const flag = new URLSearchParams(search).get('bg');
  if (flag !== 'on' && flag !== 'off') return null;
  saveBackground(flag === 'on');
  return flag === 'on';
}
