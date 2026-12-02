import { Fragment, useEffect, useId, useRef } from 'react';
import { SHORTCUT_GROUPS } from '@/ui/app/shortcuts';
import { useMessages } from '@/ui/i18n/LanguageContext';
import styles from './ShortcutsHelp.module.css';

/**
 * The list of keyboard shortcuts (U7), opened with ? on the review and the analysis board: the
 * sheet of ConfirmSheet, so focus stays inside and Escape, Close or a click above it closes it.
 */
export function ShortcutsHelp({ open, onClose }: { open: boolean; onClose(): void }) {
  const text = useMessages().shortcuts;
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) {
      element.showModal();
      close.current?.focus();
    }
    if (!open && element.open) element.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className={`${styles.sheet} squircle`}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={styles.body}>
        <h2 id={titleId} className="t-section">
          {text.title}
        </h2>
        <dl className={styles.list}>
          {SHORTCUT_GROUPS.map(({ action, keys }) => (
            <div key={action} className={styles.row}>
              <dt className="t-body">{text.actions[action]}</dt>
              <dd className={styles.keys}>
                {keys.map((key, i) => (
                  <Fragment key={key}>
                    {i > 0 && <span className="t-caption c-2">{text.or}</span>}
                    <kbd className={`${styles.cap} t-caption w-600`} aria-label={text.spoken[key]}>
                      {text.caps[key] ?? key}
                    </kbd>
                  </Fragment>
                ))}
              </dd>
            </div>
          ))}
        </dl>
        <button
          ref={close}
          type="button"
          className={`${styles.close} btn-secondary`}
          onClick={onClose}
        >
          {text.close}
        </button>
      </div>
    </dialog>
  );
}
