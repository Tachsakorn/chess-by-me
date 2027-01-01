import { useId, useState, type FormEvent, type Ref } from 'react';
import { useMessages } from '@/ui/i18n/LanguageContext';
import styles from './MoveField.module.css';
import { readTypedMove } from './typedMove';

/**
 * The move field of a Study puzzle (R3, owner 2026-12-08) and of Mirror play: a move typed in the usual notation or
 * from square to square, and Enter plays it as if it were dragged on the board (`onMove`, with
 * the position it was typed on). A move that cannot be played moves nothing: a line under the
 * field says why, until the text or the position changes.
 *
 * Shown where there is a mouse or a trackpad (`any-pointer: fine`, the CSS) and, on a touch-only
 * device, once a key has been pressed on the puzzle screen (`revealed`); otherwise it takes no
 * room, and the phone's screen is as it was. While the board takes no move (the engine checking
 * or replying, the puzzle over) the field stays where it is, read-only and greyed, so focus is
 * not lost.
 */
export function MoveField({
  fen,
  active,
  onMove,
  help,
  revealed,
  className,
  inputRef,
}: {
  /** The position on the board. */
  fen: string;
  /** True while the board takes the reader's move. */
  active: boolean;
  onMove(uci: string, fen: string): void;
  /** The line under the field that tells Enter and ? (wide screens). */
  help: boolean;
  revealed: boolean;
  className?: string;
  inputRef?: Ref<HTMLInputElement>;
}) {
  const text = useMessages().study.puzzle;
  const lineId = useId();
  const [value, setValue] = useState('');
  // Kept with the position it was given for: gone once the board shows another.
  const [error, setError] = useState<{ text: string; fen: string } | null>(null);
  const shownError = error?.fen === fen ? error.text : null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!active) return;
    const typed = value.trim();
    const read = readTypedMove(fen, value);
    switch (read.kind) {
      case 'none':
        return;
      case 'move':
        setValue('');
        setError(null);
        onMove(read.uci, fen);
        return;
      case 'illegal':
        setError({ text: text.moveIllegal(typed), fen });
        return;
      case 'unknown':
        setError({ text: text.moveUnknown(typed), fen });
        return;
      case 'ambiguous':
        setError({ text: text.moveAmbiguous(typed, read.options), fen });
        return;
    }
  };

  return (
    <form
      className={`${styles.form} ${className ?? ''}`}
      data-move-field=""
      data-revealed={revealed ? '' : undefined}
      onSubmit={submit}
    >
      <div
        className={styles.field}
        data-invalid={shownError ? '' : undefined}
        data-idle={active ? undefined : ''}
      >
        <input
          ref={inputRef}
          aria-label={text.moveField}
          className={styles.input}
          value={value}
          readOnly={!active}
          aria-disabled={active ? undefined : true}
          aria-invalid={shownError ? true : undefined}
          aria-describedby={shownError || help ? lineId : undefined}
          placeholder={text.movePlaceholder}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          onChange={(event) => {
            setValue(event.target.value);
            setError(null);
          }}
          onKeyDown={(event) => {
            // Escape empties the field first; from an empty field it is the screen's Try again.
            if (event.key !== 'Escape' || (value === '' && !shownError)) return;
            event.preventDefault();
            setValue('');
            setError(null);
          }}
        />
      </div>
      {shownError ? (
        <p id={lineId} role="alert" className={`${styles.line} ${styles.error} t-caption`}>
          {shownError}
        </p>
      ) : help ? (
        <p id={lineId} className={`${styles.line} t-caption c-3`}>
          {text.moveHelp}
        </p>
      ) : null}
    </form>
  );
}

const KEYS_PRESSED = 'cbm.studyKeys';

/** True once a key has been pressed on a puzzle in this browser session. */
export function keysPressed(): boolean {
  try {
    return sessionStorage.getItem(KEYS_PRESSED) === '1';
  } catch {
    return false;
  }
}

/** Notes that a key was pressed on a puzzle: the field shows from now on, in this session. */
export function noteKeysPressed(): void {
  try {
    sessionStorage.setItem(KEYS_PRESSED, '1');
  } catch {
    // Storage refused (private mode): the field still shows until the page is left.
  }
}
