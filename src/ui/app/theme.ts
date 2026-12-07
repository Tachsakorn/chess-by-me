/**
 * Light or dark (2026-12-05). Light unless the user picks otherwise in Settings › Appearance:
 * Light, Dark, or Match device (dark while the phone or computer is set to dark). Kept in
 * localStorage under `cbm.theme`. The page's <html> carries the result as data-theme="dark" or
 * "light", which tokens-dark.css reads; public/theme.js sets it before the first paint so a dark
 * choice never flashes light, and this module keeps it up to date afterwards.
 */
export const THEME_CHOICES = ['light', 'dark', 'device'] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];
export const DEFAULT_THEME: ThemeChoice = 'light';
export const THEME_KEY = 'cbm.theme';

/** The choice a stored value stands for: one of the three, written exactly, or Light. */
export function parseTheme(raw: string | null): ThemeChoice {
  return THEME_CHOICES.find((choice) => choice === raw) ?? DEFAULT_THEME;
}

/** Whether a choice draws dark, given whether the device is set to dark. */
export function isDark(choice: ThemeChoice, deviceDark: boolean): boolean {
  return choice === 'dark' || (choice === 'device' && deviceDark);
}

/** The choice made while storage is blocked: it lasts until the page closes. */
let unsaved: ThemeChoice | null = null;

export function readTheme(): ThemeChoice {
  try {
    return parseTheme(localStorage.getItem(THEME_KEY));
  } catch {
    return unsaved ?? DEFAULT_THEME;
  }
}

const deviceQuery = () =>
  typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;

/** Writes the current choice on <html> and in the browser's bar colour. */
export function applyTheme(choice: ThemeChoice = readTheme()): void {
  const dark = isDark(choice, deviceQuery()?.matches ?? false);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', dark ? '#0b0b0d' : '#f2f2f7');
}

export function saveTheme(choice: ThemeChoice): void {
  unsaved = choice;
  try {
    localStorage.setItem(THEME_KEY, choice);
  } catch {
    // storage blocked: `unsaved` keeps the choice for this visit
  }
  // A soft crossfade from the old colours to the new (base.css, data-vt="theme"), where the
  // browser has View Transitions; elsewhere the colours change at once.
  const root = document.documentElement;
  if (typeof document.startViewTransition !== 'function') {
    applyTheme(choice);
    return;
  }
  root.dataset.vt = 'theme';
  const transition = document.startViewTransition(() => applyTheme(choice));
  void transition.finished.finally(() => {
    delete root.dataset.vt;
  });
}

/** Follows the device while Match device is chosen (main.tsx calls this once). */
export function watchDeviceTheme(): void {
  deviceQuery()?.addEventListener('change', () => {
    if (readTheme() === 'device') applyTheme('device');
  });
}
