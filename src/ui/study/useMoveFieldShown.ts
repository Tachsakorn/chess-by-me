import { useEffect, useState, useSyncExternalStore } from 'react';
import { keysPressed, noteKeysPressed } from './MoveField';

/** As the CSS of the move field (MoveField.module.css): a mouse or a trackpad is there. */
const POINTER = '(any-pointer: fine)';

function subscribe(onChange: () => void) {
  const list = window.matchMedia(POINTER);
  list.addEventListener('change', onChange);
  return () => list.removeEventListener('change', onChange);
}

/**
 * When the move field shows beside a board, for a screen without keys of its own (Mirror play):
 * `revealed` once a key has been pressed in this session (a touch-only device), `shown` also
 * where there is a mouse or a trackpad.
 */
export function useMoveFieldShown(): { revealed: boolean; shown: boolean } {
  const [revealed, setRevealed] = useState(
    () => keysPressed() || document.documentElement.dataset.input === 'keyboard',
  );
  useEffect(() => {
    if (revealed) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Unidentified' || event.isComposing) return;
      noteKeysPressed();
      setRevealed(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [revealed]);
  const pointer = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(POINTER).matches,
    () => false,
  );
  return { revealed, shown: revealed || pointer };
}
