import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { isUnsupportedPgn, previewPgn } from '@/data';
import { saveOpened } from '@/ui/app/viewedGames';
import { reviewPath } from '@/ui/app/paths';
import { useMessages } from '@/ui/i18n/LanguageContext';
import styles from './SearchScreen.module.css';

/** How long typing must pause before the text is read for the note (S-02). */
const SETTLE_MS = 250;

/**
 * The sheet that takes a pasted PGN (BRIEF-UI 6.5): a native modal dialog, so focus stays inside
 * and Escape or a tap above it closes it.
 */
export function PgnSheet({ open, onClose }: { open: boolean; onClose(): void }) {
  const messages = useMessages();
  const text = messages.search;
  const navigate = useNavigate();
  const dialog = useRef<HTMLDialogElement>(null);
  const [pgn, setPgn] = useState('');
  /** The text the note is about: `pgn` once typing has paused (security audit 2026-11-29, S-02). */
  const [settled, setSettled] = useState('');
  /** Why the text cannot be reviewed, once Review was tapped: unreadable, or a variant. */
  const [invalid, setInvalid] = useState<'unreadable' | 'unsupported' | 'tooLong' | null>(null);
  const titleId = useId();
  const errorId = useId();
  const noteId = useId();
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(pgn), SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [pgn]);
  // Only the first game of a PGN opens: say so before the user taps (Fable review A6-06). Read
  // no further than the note needs (S-02).
  const preview = useMemo(() => (settled.trim() === '' ? null : previewPgn(settled)), [settled]);
  const first = preview?.first ?? undefined;
  const many = first && preview && preview.count > 1 ? preview.count : 0;
  const shown = invalid ?? (preview?.tooLong ? 'tooLong' : null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  const review = async () => {
    // The text as it is now, not as it was when typing last paused.
    const now = settled === pgn && preview ? preview : previewPgn(pgn);
    const game = now.first;
    if (!game) {
      if (now.tooLong) setInvalid('tooLong');
      else setInvalid(isUnsupportedPgn(pgn) ? 'unsupported' : 'unreadable');
      return;
    }
    await saveOpened(game);
    onClose();
    void navigate(reviewPath(game.id));
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className={`${styles.sheet} squircle`}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose(); // the space above the sheet
      }}
    >
      <form
        method="dialog"
        className={styles.sheetBody}
        onSubmit={(event) => {
          event.preventDefault();
          void review();
        }}
      >
        <h2 id={titleId} className="t-section">
          {text.pastePgn}
        </h2>
        <label className="visually-hidden" htmlFor={`${titleId}-pgn`}>
          {text.pgnLabel}
        </label>
        <textarea
          id={`${titleId}-pgn`}
          value={pgn}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          aria-invalid={shown !== null}
          aria-describedby={shown ? errorId : many ? noteId : undefined}
          className={`${styles.pgn} t-body squircle`}
          onChange={(event) => {
            setPgn(event.target.value);
            setInvalid(null);
          }}
        />
        {shown ? (
          <p id={errorId} role="alert" className={`${styles.error} t-caption`}>
            {shown === 'unsupported'
              ? text.pgnUnsupported
              : shown === 'tooLong'
                ? text.pgnTooLong
                : text.pgnInvalid}
          </p>
        ) : (
          many > 0 &&
          first && (
            <p id={noteId} role="status" className={`${styles.note} t-caption c-2`}>
              {text.pgnMany(
                many,
                messages.game.players(first.white.name, first.black.name),
                preview?.more,
              )}
            </p>
          )
        )}
        <button
          type="submit"
          disabled={pgn.trim() === ''}
          className={`${styles.primary} t-nav-title pressable`}
        >
          {text.review}
        </button>
      </form>
    </dialog>
  );
}
