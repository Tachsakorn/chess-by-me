/**
 * The keyboard shortcuts of the screens with a board (U7): the review and the analysis board.
 * Lichess and Chess.com both step with the arrows; j/k is Lichess's, n/p reads as next/previous,
 * and up/down jump to the ends as on Lichess. Home and End are kept from before.
 */
export type Shortcut = 'previous' | 'next' | 'first' | 'last' | 'flip' | 'exit' | 'help';

/** In the order the help lists them; `keys` are `KeyboardEvent.key` values. */
export const SHORTCUT_GROUPS: readonly { action: Shortcut; keys: readonly string[] }[] = [
  { action: 'next', keys: ['ArrowRight', 'j', 'n'] },
  { action: 'previous', keys: ['ArrowLeft', 'k', 'p'] },
  { action: 'first', keys: ['Home', 'ArrowUp'] },
  { action: 'last', keys: ['End', 'ArrowDown'] },
  { action: 'flip', keys: ['f'] },
  { action: 'exit', keys: ['Escape'] },
  { action: 'help', keys: ['?'] },
];

const BY_KEY = new Map<string, Shortcut>(
  SHORTCUT_GROUPS.flatMap(({ action, keys }) => keys.map((key) => [key, action] as const)),
);

/** The shortcut of a key, letters in either case (Caps Lock on). */
export function shortcutFor(key: string): Shortcut | null {
  return BY_KEY.get(key) ?? (key.length === 1 ? (BY_KEY.get(key.toLowerCase()) ?? null) : null);
}

/**
 * The keys of a Study puzzle (R3, owner 2026-12-08). Enter is the move field's own; the letters,
 * Escape and ? act only while their button is on the screen (Escape: Try again; ?: this list).
 */
export type StudyShortcut = 'play' | 'hint' | 'skip' | 'nextPuzzle' | 'tryAgain' | 'help';

/** In the order the help lists them; `keys` are `KeyboardEvent.key` values. */
export const STUDY_SHORTCUT_GROUPS: readonly { action: StudyShortcut; keys: readonly string[] }[] =
  [
    { action: 'play', keys: ['Enter'] },
    { action: 'hint', keys: ['h'] },
    { action: 'skip', keys: ['s'] },
    { action: 'nextPuzzle', keys: ['n'] },
    { action: 'tryAgain', keys: ['Escape'] },
    { action: 'help', keys: ['?'] },
  ];

const STUDY_BY_KEY = new Map<string, StudyShortcut>(
  STUDY_SHORTCUT_GROUPS.flatMap(({ action, keys }) => keys.map((key) => [key, action] as const)),
);

/** The Study puzzle shortcut of a key, letters in either case (Caps Lock on). */
export function studyShortcutFor(key: string): StudyShortcut | null {
  return (
    STUDY_BY_KEY.get(key) ??
    (key.length === 1 ? (STUDY_BY_KEY.get(key.toLowerCase()) ?? null) : null)
  );
}

/** True while the reader types into a field: no shortcut then. */
export function typingInto(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

/** True while a dialog (a sheet, the help) is open: its own keys only. */
export function dialogOpen(): boolean {
  return document.querySelector('dialog[open]') !== null;
}
