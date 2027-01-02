import { useEffect, useRef, useState } from 'react';
import { dialogOpen, studyShortcutFor, typingInto } from '@/ui/app/shortcuts';
import { keysPressed, noteKeysPressed } from './MoveField';
import type { Tool } from './PuzzleToolbar';

/**
 * The keys of a puzzle screen (R3, owner 2026-12-08). Escape: back to the position, where Try again
 * is offered (as Escape leaves a line on review); h, s and n press Hint, Skip and Next puzzle
 * while those buttons show; ? lists the keys. None while a move is typed into the field (but
 * Escape from an empty one, and all of them while it takes no move), nor while a sheet is open.
 * Any key also shows the move field on a touch-only device, for the rest of the session.
 */
export function usePuzzleKeys(
  /** The buttons of the moment. */
  tools: readonly Tool[],
  onEscape: () => void,
): { revealed: boolean; help: boolean; closeHelp(): void } {
  const [revealed, setRevealed] = useState(keysPressed);
  const [help, setHelp] = useState(false);
  const now = useRef({ tools, onEscape });
  useEffect(() => {
    now.current = { tools, onEscape };
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Unidentified' && !event.isComposing) {
        noteKeysPressed();
        setRevealed(true);
      }
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (dialogOpen()) return;
      const target = event.target;
      const field =
        target instanceof HTMLInputElement && target.closest('[data-move-field]') !== null;
      if (typingInto(target) && !(field && (target.readOnly || event.key === 'Escape'))) return;
      const action = studyShortcutFor(event.key);
      if (action === 'tryAgain') {
        now.current.onEscape();
      } else if (action === 'help') {
        event.preventDefault();
        setHelp(true);
      } else if (action) {
        const tool = now.current.tools.find((each) => each.key === action);
        if (!tool) return;
        event.preventDefault();
        tool.run();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return { revealed, help, closeHelp: () => setHelp(false) };
}
